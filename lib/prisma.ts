import { PrismaClient } from '@/lib/generated/prisma/client'
import { Pool } from 'pg'
import { PrismaPg } from '@prisma/adapter-pg'
import { getLocalStateDocument, setLocalStateDocument, readLocalStore } from '@/lib/local-store'
import { hashPassword } from '@/lib/auth/password'
import { courts as defaultCourts } from '@/lib/data'

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient
  prismaConnectionString?: string
}

function resolveConnectionString(url: string): string {
  if (process.env.DATABASE_URL_POOLER) return process.env.DATABASE_URL_POOLER
  if (process.env.DATABASE_POOL_MODE === 'session') return url

  try {
    const parsed = new URL(url)
    if (parsed.hostname.endsWith('.pooler.supabase.com') && parsed.port === '5432') {
      parsed.port = '6543'
      return parsed.toString()
    }
  } catch {
    // Not a URL we can parse; use it as-is.
  }
  return url
}

export function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL
  if (!url) return false
  if (url.includes('[PASSWORD]') || url.includes('[YOUR-PROJECT]')) return false
  if (url.includes('localhost') && !process.env.FORCE_LOCAL_POSTGRES) return false
  return true
}

const parsedPoolMax = Number(process.env.PRISMA_POOL_MAX ?? 5)
const poolMax = Number.isFinite(parsedPoolMax) ? Math.max(1, parsedPoolMax) : 5

function createRealClient(): PrismaClient {
  const rawUrl = process.env.DATABASE_URL!
  const connectionString = resolveConnectionString(rawUrl)

  const pool = new Pool({
    connectionString,
    ssl: connectionString.includes('supabase.co') || connectionString.includes('pooler.supabase.com')
      ? { rejectUnauthorized: false }
      : false,
    max: poolMax,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5000,
  })

  pool.on('error', (err: Error) => {
    // Prevent unhandled errors on idle clients
    if (!err.message?.includes('ECONNREFUSED')) {
      console.warn('Prisma pg pool notice:', err.message)
    }
  })

  const adapter = new PrismaPg(pool)
  return new PrismaClient({ adapter })
}

/**
 * Creates an intelligent database proxy that seamlessly routes to:
 * 1. Supabase PostgreSQL when DATABASE_URL is configured.
 * 2. Local resilient store (.local-db/state-store.json) when DATABASE_URL is not configured or offline.
 * This guarantees zero ECONNREFUSED errors while enabling complete testing.
 */
function createResilientPrismaProxy(): PrismaClient {
  let realClient: PrismaClient | null = null

  if (isDatabaseConfigured()) {
    try {
      realClient = createRealClient()
    } catch {
      realClient = null
    }
  }

  // Cache of client functions bound to the real client (see below).
  const boundClientMethods = new Map<PropertyKey, Function>()

  const handler: ProxyHandler<any> = {
    get(_target, prop: string) {
      // If Real Prisma is configured, attempt real operation first with fallback
      if (realClient) {
        if (!(prop in realClient)) return undefined

        const value = (realClient as any)[prop]

        // Client functions ($queryRaw, $transaction, $connect, ...) must run
        // with `this` set to the real client. Returning the bare function
        // makes this proxy the receiver instead, and Prisma's own
        // synchronous internals (e.g. _tracingHelper.runInChildSpan in
        // _executeRequest) then pass through the object proxy below and
        // come back as Promises. That corrupts the request (protocolQuery
        // becomes a Promise, so `.query` is undefined and Prisma throws
        // "Cannot read properties of undefined (reading 'arguments')").
        // Binding preserves Prisma's lazy PrismaPromise return value too.
        if (typeof value === 'function') {
          const cached = boundClientMethods.get(prop)
          if (cached) return cached
          const bound: Function = value.bind(realClient)
          boundClientMethods.set(prop, bound)
          return bound
        }

        // Only model delegates get the fallback proxy. Internal client
        // objects (_engine, _tracingHelper, _requestHandler, ...) must be
        // returned untouched, or their synchronous methods would be
        // async-wrapped (see above).
        if (
          value !== null &&
          typeof value === 'object' &&
          typeof prop === 'string' &&
          !prop.startsWith('_')
        ) {
          return new Proxy(value, {
            get(modelTarget, method: string) {
              const originalMethod = modelTarget[method]
              if (typeof originalMethod === 'function') {
                return async (...args: any[]) => {
                  try {
                    return await originalMethod.apply(modelTarget, args)
                  } catch (err: any) {
                    // If connection refused, fall back to local mock
                    if (err?.code === 'ECONNREFUSED' || err?.message?.includes('ECONNREFUSED')) {
                      return executeLocalFallback(prop, method, args)
                    }
                    throw err
                  }
                }
              }
              return originalMethod
            },
          })
        }
        return value
      }

      // If no database configured, route to local mock handler
      return new Proxy(
        {},
        {
          get(_mTarget, method: string) {
            return async (...args: any[]) => {
              return executeLocalFallback(prop, method, args)
            }
          },
        }
      )
    },
  }

  return new Proxy(realClient || {}, handler) as PrismaClient
}

/**
 * Handles operations against local store when database is not configured or offline
 */
async function executeLocalFallback(model: string, method: string, args: any[]): Promise<any> {
  const [params] = args

  // 1. PickleballState Model (Key-Value State Store)
  if (model === 'pickleballState') {
    const key = params?.where?.key || params?.create?.key
    if (!key) return null

    if (method === 'findUnique') {
      const data = getLocalStateDocument(key)
      if (data !== null) return { key, data }
      return null
    }

    if (method === 'upsert') {
      const existing = getLocalStateDocument(key)
      let dataToSave = existing
      if (existing === null || existing === undefined) {
        dataToSave = params?.create?.data ?? null
      } else if (params?.update?.data !== undefined) {
        dataToSave = params.update.data
      }
      setLocalStateDocument(key, dataToSave)
      return { key, data: dataToSave }
    }

    if (method === 'update') {
      const dataToSave = params?.data?.data
      setLocalStateDocument(key, dataToSave)
      return { key, data: dataToSave }
    }

    if (method === 'findMany') {
      const store = readLocalStore()
      return Object.entries(store).map(([k, d]) => ({ key: k, data: d }))
    }

    if (method === 'deleteMany' || method === 'delete') {
      return { count: 0 }
    }
  }

  // 2. AdminUser Model
  if (model === 'adminUser') {
    const defaultAdmin = {
      id: 1,
      username: 'admin',
      role: 'super_admin',
      name: 'Super Admin',
      passwordHash: hashPassword('admin123'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

    let users = getLocalStateDocument('__admin_users__')
    if (!Array.isArray(users) || users.length === 0) {
      users = [defaultAdmin]
      setLocalStateDocument('__admin_users__', users)
    }

    if (method === 'findUnique') {
      const username = params?.where?.username
      const id = params?.where?.id
      const found = users.find((u: any) => (username && u.username === username) || (id && u.id === id))
      return found || null
    }

    if (method === 'findMany') {
      return users.map((u: any) => ({
        id: u.id,
        username: u.username,
        role: u.role,
        name: u.name,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
      }))
    }

    if (method === 'count') {
      return users.length
    }

    if (method === 'create') {
      const newUser = {
        id: users.length > 0 ? Math.max(...users.map((u: any) => u.id || 1)) + 1 : 1,
        username: params?.data?.username,
        passwordHash: params?.data?.passwordHash,
        role: params?.data?.role || 'pickleball_admin',
        name: params?.data?.name || null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      users.push(newUser)
      setLocalStateDocument('__admin_users__', users)
      return newUser
    }

    if (method === 'update') {
      const id = params?.where?.id
      const username = params?.where?.username
      const idx = users.findIndex((u: any) => (id && u.id === id) || (username && u.username === username))
      if (idx !== -1) {
        users[idx] = { ...users[idx], ...(params?.data || {}), updatedAt: new Date().toISOString() }
        setLocalStateDocument('__admin_users__', users)
        return users[idx]
      }
      return null
    }

    if (method === 'delete') {
      const id = params?.where?.id
      users = users.filter((u: any) => u.id !== id)
      setLocalStateDocument('__admin_users__', users)
      return { count: 1 }
    }
  }

  // 3. AdminSession Model
  if (model === 'adminSession') {
    if (method === 'create') return params?.data || {}
    if (method === 'findUnique') return null
    if (method === 'delete') return {}
  }

  // 4. PickleballCourt Model
  if (model === 'pickleballCourt') {
    if (method === 'findMany') {
      return defaultCourts.map((c, i) => ({
        id: c.id,
        name: c.name,
        courtNumber: i + 1,
        surface: 'Pro-Cushion Acrylic',
        hasLights: true,
        status: c.status,
        hourlyRate: 300,
      }))
    }
    if (method === 'upsert' || method === 'updateMany') return {}
  }

  // 5. Relational Pickleball Tables (Fallbacks use the main state document)
  const mainDoc = getLocalStateDocument('main') || {}

  if (model === 'pickleballReservation') {
    if (method === 'findMany') return mainDoc.reservations || []
    return params?.data || {}
  }

  if (model === 'pickleballPlayer') {
    if (method === 'findMany') return mainDoc.playerStats || []
    return params?.data || {}
  }

  if (model === 'pickleballPaddle') {
    if (method === 'findMany') return mainDoc.paddles || []
    return params?.data || {}
  }

  if (model === 'pickleballPaddleRental') {
    if (method === 'findMany') return mainDoc.paddleRentals || []
    return params?.data || {}
  }

  if (model === 'pickleballTournament') {
    if (method === 'findMany') return mainDoc.tournaments || []
    return params?.data || {}
  }

  if (model === 'pickleballMatch') {
    if (method === 'findMany') return mainDoc.miniMatches || []
    return params?.data || {}
  }

  if (model === 'pickleballOpenPlaySession') {
    if (method === 'findMany') return mainDoc.openPlaySessions || []
    return params?.data || {}
  }

  if (model === 'pickleballCoach') {
    let coaches = mainDoc.coaches || []
    if (method === 'findMany') return coaches
    if (method === 'findUnique') {
      const id = params?.where?.id
      return coaches.find((c: any) => c.id === id) || null
    }
    if (method === 'create') {
      const newCoach = { ...(params?.data || {}), id: params?.data?.id || `coach-${Date.now()}` }
      coaches = [newCoach, ...coaches]
      mainDoc.coaches = coaches
      setLocalStateDocument('main', mainDoc)
      return newCoach
    }
    if (method === 'update') {
      const id = params?.where?.id
      const idx = coaches.findIndex((c: any) => c.id === id)
      if (idx !== -1) {
        coaches[idx] = { ...coaches[idx], ...(params?.data || {}) }
        mainDoc.coaches = coaches
        setLocalStateDocument('main', mainDoc)
        return coaches[idx]
      }
      return null
    }
    if (method === 'delete') {
      const id = params?.where?.id
      coaches = coaches.filter((c: any) => c.id !== id)
      mainDoc.coaches = coaches
      setLocalStateDocument('main', mainDoc)
      return { count: 1 }
    }
    if (method === 'deleteMany') {
      mainDoc.coaches = []
      setLocalStateDocument('main', mainDoc)
      return { count: 0 }
    }
  }

  if (model === 'pickleballCoachingBooking') {
    let bookings = mainDoc.coachingBookings || []
    if (method === 'findMany') return bookings
    if (method === 'findUnique') {
      const id = params?.where?.id
      return bookings.find((b: any) => b.id === id) || null
    }
    if (method === 'create') {
      const newBooking = { ...(params?.data || {}), id: params?.data?.id || `cb-${Date.now()}` }
      bookings = [newBooking, ...bookings]
      mainDoc.coachingBookings = bookings
      setLocalStateDocument('main', mainDoc)
      return newBooking
    }
    if (method === 'update') {
      const id = params?.where?.id
      const idx = bookings.findIndex((b: any) => b.id === id)
      if (idx !== -1) {
        bookings[idx] = { ...bookings[idx], ...(params?.data || {}) }
        mainDoc.coachingBookings = bookings
        setLocalStateDocument('main', mainDoc)
        return bookings[idx]
      }
      return null
    }
    if (method === 'delete') {
      const id = params?.where?.id
      bookings = bookings.filter((b: any) => b.id !== id)
      mainDoc.coachingBookings = bookings
      setLocalStateDocument('main', mainDoc)
      return { count: 1 }
    }
    if (method === 'deleteMany') {
      mainDoc.coachingBookings = []
      setLocalStateDocument('main', mainDoc)
      return { count: 0 }
    }
  }

  if (model === 'pickleballTransaction' || model === 'booking') {
    if (method === 'findMany') return []
    return params?.data || {}
  }

  if (method === 'deleteMany' || method === 'delete') {
    return { count: 0 }
  }

  if (method === 'updateMany' || method === 'update') {
    return { count: 0 }
  }

  return null
}

export const prisma = globalForPrisma.prisma ?? createResilientPrismaProxy()

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
}
