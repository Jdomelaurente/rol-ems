/**
 * Idempotent Auth Starter Seed Script (1 Admin + 2 Creators)
 * Run with: npm run seed:auth  (or: node prisma/seed-auth.mjs)
 *
 * Reads all credentials exclusively from environment variables (.env / .env.local).
 * Never hard-codes passwords in source control.
 */

import fs from 'node:fs'
import path from 'node:path'
import { createHmac, randomBytes } from 'node:crypto'
import argon2 from 'argon2'

function loadEnvFile(filename) {
  const fullPath = path.resolve(process.cwd(), filename)
  if (!fs.existsSync(fullPath)) return
  const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIdx = trimmed.indexOf('=')
    if (eqIdx === -1) continue
    const key = trimmed.slice(0, eqIdx).trim()
    let val = trimmed.slice(eqIdx + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    if (!(key in process.env)) {
      process.env[key] = val
    }
  }
}

loadEnvFile('.env')
loadEnvFile('.env.local')

const BUILT_IN_TITLES = [
  { id: 'title-founder', slug: 'founder', name: 'Founder', color: '#E1A728', icon: '👑', rarity: 'Legendary', builtIn: true },
  { id: 'title-guardian', slug: 'guardian', name: 'Guardian', color: '#1E5336', icon: '🛡️', rarity: 'Epic', builtIn: true },
  { id: 'title-creator', slug: 'creator', name: 'Creator', color: '#0F766E', icon: '✨', rarity: 'Rare', builtIn: true },
  { id: 'title-verified-creator', slug: 'verified-creator', name: 'Verified Creator', color: '#0284C7', icon: '✅', rarity: 'Epic', builtIn: true },
  { id: 'title-member', slug: 'member', name: 'Member', color: '#6B756B', icon: '🌿', rarity: 'Common', builtIn: true },
]

function readRequiredSeedAccounts() {
  const defs = [
    {
      prefix: 'SEED_ADMIN',
      role: 'admin',
      titleSlug: 'founder',
      defaultBio: 'Platform owner and resort administrator.',
    },
    {
      prefix: 'SEED_CREATOR1',
      role: 'creator',
      titleSlug: 'verified-creator',
      defaultBio: 'Official ROL-EMS court & tournament creator.',
    },
    {
      prefix: 'SEED_CREATOR2',
      role: 'creator',
      titleSlug: 'verified-creator',
      defaultBio: 'Official ROL-EMS events & clinic coordinator.',
    },
  ]

  const missing = []
  const accounts = defs.map((d) => {
    const email = (process.env[`${d.prefix}_EMAIL`] || '').trim().toLowerCase()
    const username = (process.env[`${d.prefix}_USERNAME`] || '').trim().toLowerCase()
    const displayName = (process.env[`${d.prefix}_DISPLAY_NAME`] || username || d.role).trim()
    const password = process.env[`${d.prefix}_PASSWORD`] || ''

    if (!email) missing.push(`${d.prefix}_EMAIL`)
    if (!username) missing.push(`${d.prefix}_USERNAME`)
    if (!password) missing.push(`${d.prefix}_PASSWORD`)

    return {
      ...d,
      email,
      username,
      displayName,
      password,
    }
  })

  if (missing.length > 0) {
    console.error(
      `Missing required seed environment variables: ${missing.join(', ')}.\n` +
        'Set them in .env or .env.local (see .env.example) before running seed:auth.'
    )
    process.exit(1)
  }

  return accounts
}

async function hashArgon2idWithPepper(plainPassword) {
  const pepper = process.env.PASSWORD_PEPPER || process.env.SESSION_SECRET || 'rol-ems-local-dev-pepper-key'
  const peppered = createHmac('sha256', pepper).update(plainPassword, 'utf8').digest('base64')
  const salt = randomBytes(16)
  return argon2.hash(peppered, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
    salt,
  })
}

function genId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

async function tryDatabaseClient() {
  const url = process.env.DATABASE_URL
  if (!url || url.includes('[PASSWORD]') || url.includes('[YOUR-PROJECT]')) return null
  if (url.includes('localhost') && !process.env.FORCE_LOCAL_POSTGRES) return null

  try {
    const pgMod = await import('pg')
    const adapterMod = await import('@prisma/adapter-pg')
    const prismaMod = await import('../lib/generated/prisma/client.ts').catch(() =>
      import('../lib/generated/prisma/client.js')
    )
    const pool = new pgMod.default.Pool({
      connectionString: url,
      ssl: url.includes('supabase.co') || url.includes('pooler.supabase.com') ? { rejectUnauthorized: false } : false,
      connectionTimeoutMillis: 5000,
    })
    const adapter = new adapterMod.PrismaPg(pool)
    const client = new prismaMod.PrismaClient({ adapter })
    await client.user.findMany({ take: 1 })
    return { client, pool }
  } catch {
    return null
  }
}

async function seedRelational(client, accounts) {
  for (const t of BUILT_IN_TITLES) {
    await client.title.upsert({
      where: { slug: t.slug },
      update: {},
      create: t,
    })
  }

  for (const acc of accounts) {
    const titleRow = await client.title.findUnique({ where: { slug: acc.titleSlug } })
    const existingByEmail = await client.user.findUnique({
      where: { email: acc.email },
      include: { profile: true },
    })

    if (existingByEmail) {
      await client.user.update({
        where: { id: existingByEmail.id },
        data: { role: acc.role, status: 'active' },
      })
      if (!existingByEmail.profile) {
        await client.userProfile.create({
          data: {
            userId: existingByEmail.id,
            username: acc.username,
            displayName: acc.displayName,
            bio: acc.defaultBio,
            activeTitleId: titleRow?.id || null,
            settings: {
              language: 'en',
              timezone: 'Asia/Manila',
              theme: 'light',
              notifyEmail: true,
              notifySms: false,
              profileVisibility: 'public',
              showEmail: false,
              showPhone: false,
            },
          },
        })
      }
      if (titleRow) {
        await client.userTitle.upsert({
          where: { userId_titleId: { userId: existingByEmail.id, titleId: titleRow.id } },
          update: {},
          create: {
            id: genId('utl'),
            userId: existingByEmail.id,
            titleId: titleRow.id,
            assignedBy: 'seed',
          },
        })
      }
      console.log(`✔ Verified existing starter ${acc.role}: ${acc.email} (${acc.username})`)
      continue
    }

    const passwordHash = await hashArgon2idWithPepper(acc.password)
    const userId = genId('usr')
    await client.user.create({
      data: {
        id: userId,
        email: acc.email,
        emailVerifiedAt: new Date(),
        passwordHash,
        role: acc.role,
        status: 'active',
        mustChangePassword: true,
        tokenVersion: 1,
        profile: {
          create: {
            username: acc.username,
            displayName: acc.displayName,
            bio: acc.defaultBio,
            activeTitleId: titleRow?.id || null,
            settings: {
              language: 'en',
              timezone: 'Asia/Manila',
              theme: 'light',
              notifyEmail: true,
              notifySms: false,
              profileVisibility: 'public',
              showEmail: false,
              showPhone: false,
            },
          },
        },
        providers: {
          create: {
            id: genId('prv'),
            provider: 'email',
            providerUserId: acc.email,
            email: acc.email,
          },
        },
        ...(titleRow
          ? {
              titles: {
                create: {
                  id: genId('utl'),
                  titleId: titleRow.id,
                  assignedBy: 'seed',
                },
              },
            }
          : {}),
      },
    })
    console.log(`✔ Seeded new starter ${acc.role}: ${acc.email} (${acc.username}) [mustChangePassword=true]`)
  }
}

async function seedLocalFallback(accounts) {
  const storePath = path.resolve(process.cwd(), '.local-db', 'state-store.json')
  const dir = path.dirname(storePath)
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })

  let root = {}
  if (fs.existsSync(storePath)) {
    try {
      root = JSON.parse(fs.readFileSync(storePath, 'utf8'))
    } catch {
      root = {}
    }
  }

  const key = '__auth_system_store__'
  const store = root[key] && Array.isArray(root[key].users)
    ? root[key]
    : {
        users: [],
        profiles: [],
        providers: [],
        titles: [],
        userTitles: [],
        refreshTokens: [],
        resetTokens: [],
        otpCodes: [],
        loginAttempts: [],
        auditLogs: [],
        creatorApplications: [],
        systemSettings: { allow_creator_applications: true },
      }

  for (const t of BUILT_IN_TITLES) {
    if (!store.titles.some((x) => x.slug === t.slug)) {
      store.titles.push({ ...t, createdAt: new Date().toISOString() })
    }
  }

  for (const acc of accounts) {
    const titleRow = store.titles.find((t) => t.slug === acc.titleSlug)
    const existing = store.users.find((u) => (u.email || '').toLowerCase() === acc.email)

    if (existing) {
      existing.role = acc.role
      existing.status = 'active'
      if (!store.profiles.some((p) => p.userId === existing.id)) {
        store.profiles.push({
          userId: existing.id,
          username: acc.username,
          displayName: acc.displayName,
          avatarUrl: null,
          coverBannerUrl: null,
          bio: acc.defaultBio,
          activeTitleId: titleRow?.id || null,
          settings: {
            language: 'en',
            timezone: 'Asia/Manila',
            theme: 'light',
            notifyEmail: true,
            notifySms: false,
            profileVisibility: 'public',
            showEmail: false,
            showPhone: false,
          },
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })
      }
      if (titleRow && !store.userTitles.some((ut) => ut.userId === existing.id && ut.titleId === titleRow.id)) {
        store.userTitles.push({
          id: genId('utl'),
          userId: existing.id,
          titleId: titleRow.id,
          assignedBy: 'seed',
          assignedAt: new Date().toISOString(),
        })
      }
      console.log(`✔ Verified existing starter ${acc.role} (local store): ${acc.email}`)
      continue
    }

    const userId = genId('usr')
    const now = new Date().toISOString()
    const passwordHash = await hashArgon2idWithPepper(acc.password)

    store.users.push({
      id: userId,
      email: acc.email,
      emailVerifiedAt: now,
      phone: null,
      phoneVerifiedAt: null,
      passwordHash,
      role: acc.role,
      status: 'active',
      mustChangePassword: true,
      tokenVersion: 1,
      twoFactorEnabled: false,
      twoFactorMethod: null,
      twoFactorSecret: null,
      deletedAt: null,
      purgeAfter: null,
      createdAt: now,
      updatedAt: now,
    })

    store.profiles.push({
      userId,
      username: acc.username,
      displayName: acc.displayName,
      avatarUrl: null,
      coverBannerUrl: null,
      bio: acc.defaultBio,
      activeTitleId: titleRow?.id || null,
      settings: {
        language: 'en',
        timezone: 'Asia/Manila',
        theme: 'light',
        notifyEmail: true,
        notifySms: false,
        profileVisibility: 'public',
        showEmail: false,
        showPhone: false,
      },
      createdAt: now,
      updatedAt: now,
    })

    store.providers.push({
      id: genId('prv'),
      userId,
      provider: 'email',
      providerUserId: acc.email,
      email: acc.email,
      createdAt: now,
    })

    if (titleRow) {
      store.userTitles.push({
        id: genId('utl'),
        userId,
        titleId: titleRow.id,
        assignedBy: 'seed',
        assignedAt: now,
      })
    }
    console.log(`✔ Seeded starter ${acc.role} (local store): ${acc.email} [mustChangePassword=true]`)
  }

  root[key] = store
  fs.writeFileSync(storePath, JSON.stringify(root, null, 2), 'utf8')
}

async function main() {
  const accounts = readRequiredSeedAccounts()
  const db = await tryDatabaseClient()
  if (db) {
    try {
      await seedRelational(db.client, accounts)
    } finally {
      await db.client.$disconnect().catch(() => {})
      await db.pool.end().catch(() => {})
    }
  } else {
    console.warn('Database offline or auth tables unmigrated; seeding into .local-db/state-store.json fallback.')
    await seedLocalFallback(accounts)
  }
}

main().catch((err) => {
  console.error('Seed failed:', err)
  process.exit(1)
})
