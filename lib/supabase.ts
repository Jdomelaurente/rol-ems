/**
 * Supabase Client Integration & Configuration for ROL-EMS Pickleball Backend
 * 
 * Securely manages connections to Supabase PostgreSQL and Supabase REST API.
 * Never exposes the service role key to frontend/client code.
 */

export interface SupabaseConfig {
  url: string | null
  hasAnonKey: boolean
  hasServiceRoleKey: boolean
  isDatabaseConfigured: boolean
}

export function getSupabaseConfig(): SupabaseConfig {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || null
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || null
  const serviceKey = typeof window === 'undefined' ? (process.env.SUPABASE_SERVICE_ROLE_KEY || null) : null
  const dbUrl = process.env.DATABASE_URL || null

  return {
    url,
    hasAnonKey: !!anonKey,
    hasServiceRoleKey: !!serviceKey,
    isDatabaseConfigured: !!dbUrl,
  }
}

/**
 * Server-only helper to obtain Supabase REST headers for backend requests.
 * Throws or returns null if not running in Node.js server context.
 */
export function getSupabaseServerHeaders() {
  if (typeof window !== 'undefined') {
    throw new Error('Supabase server headers must NEVER be invoked on the client browser.')
  }

  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!key) return null

  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  }
}

/**
 * Test connectivity to Supabase or report status
 */
export async function testSupabaseConnection(): Promise<{ ok: boolean; message: string }> {
  const config = getSupabaseConfig()

  if (config.isDatabaseConfigured) {
    return { ok: true, message: 'Supabase PostgreSQL connection string (DATABASE_URL) is configured.' }
  }

  if (config.url && config.hasAnonKey) {
    return { ok: true, message: 'Supabase REST credentials configured.' }
  }

  return {
    ok: false,
    message: 'Supabase credentials not configured in environment. Running with local Prisma fallback.',
  }
}

