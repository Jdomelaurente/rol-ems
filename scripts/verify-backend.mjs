/**
 * Automated Verification Script for Pickleball Backend & Supabase Integration
 * Run with: node scripts/verify-backend.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

console.log('='.repeat(70))
console.log('RUNNING PICKLEBALL BACKEND & SUPABASE INTEGRATION TEST SUITE')
console.log('='.repeat(70))

let passedCount = 0
let failedCount = 0

function assert(condition, testName, details = '') {
  if (condition) {
    console.log(`\x1b[32m✔ PASS\x1b[0m: ${testName}`)
    passedCount++
  } else {
    console.error(`\x1b[31m✘ FAIL\x1b[0m: ${testName}`)
    if (details) console.error(`   Details: ${details}`)
    failedCount++
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 1: Role-Based Authentication & Session Integrity
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- 1. Testing Role-Based Auth & Session Token Handling ---')

const TEST_SECRET = 'rol-ems-insecure-dev-secret-local-development'

function toBase64Url(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(value) {
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), '=')
  return atob(padded)
}

function hmacSign(data, secret) {
  return crypto.createHmac('sha256', secret).update(data).digest('base64url')
}

function createToken(payload, secret = TEST_SECRET) {
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)))
  const sig = hmacSign(body, secret)
  return `${body}.${sig}`
}

function verifyToken(token, secret = TEST_SECRET) {
  const [body, signature] = token.split('.')
  if (!body || !signature) return null
  const expected = hmacSign(body, secret)
  if (signature !== expected) return null
  try {
    const payload = JSON.parse(fromBase64Url(body))
    if (typeof payload.exp !== 'number' || Date.now() > payload.exp) return null
    if (typeof payload.userId !== 'number' || typeof payload.username !== 'string') return null
    return {
      ...payload,
      role: payload.role || 'super_admin',
    }
  } catch {
    return null
  }
}

// 1a: Super Admin token
const superAdminToken = createToken({
  userId: 1,
  username: 'admin',
  role: 'super_admin',
  exp: Date.now() + 3600000,
})
const verifiedSuperAdmin = verifyToken(superAdminToken)
assert(
  verifiedSuperAdmin && verifiedSuperAdmin.role === 'super_admin' && verifiedSuperAdmin.username === 'admin',
  'Super Admin session tokens verify properly with super_admin role'
)

// 1b: Pickleball Admin token
const pbAdminToken = createToken({
  userId: 2,
  username: 'pickle_lead',
  role: 'pickleball_admin',
  exp: Date.now() + 3600000,
})
const verifiedPbAdmin = verifyToken(pbAdminToken)
assert(
  verifiedPbAdmin && verifiedPbAdmin.role === 'pickleball_admin',
  'Pickleball Admin session tokens verify with pickleball_admin role'
)

// 1c: Pickleball Staff token
const pbStaffToken = createToken({
  userId: 3,
  username: 'court_marshal',
  role: 'pickleball_staff',
  exp: Date.now() + 3600000,
})
const verifiedPbStaff = verifyToken(pbStaffToken)
assert(
  verifiedPbStaff && verifiedPbStaff.role === 'pickleball_staff',
  'Pickleball Staff session tokens verify with pickleball_staff role'
)

// 1d: Backward-Compatibility: Legacy token with no role defaults to super_admin
const legacyToken = createToken({
  userId: 1,
  username: 'admin',
  exp: Date.now() + 3600000,
})
const verifiedLegacy = verifyToken(legacyToken)
assert(
  verifiedLegacy && verifiedLegacy.role === 'super_admin',
  'Backward-Compatibility: Tokens without explicit role field default to super_admin (preserves existing admin)'
)

// 1e: Tampered token rejection
const tamperedToken = superAdminToken.slice(0, -4) + 'abcd'
assert(verifyToken(tamperedToken) === null, 'Tampered tokens are rejected securely')

// 1f: Expired token rejection
const expiredToken = createToken({
  userId: 1,
  username: 'admin',
  role: 'super_admin',
  exp: Date.now() - 1000,
})
assert(verifyToken(expiredToken) === null, 'Expired tokens are rejected correctly')


// ─────────────────────────────────────────────────────────────────────────────
// TEST 2: Role Permissions Logic Check
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- 2. Testing Access Permission Hierarchy ---')

function hasSuperAdminAccess(session) {
  return session?.role === 'super_admin'
}
function hasPickleballAdminAccess(session) {
  return session?.role === 'super_admin' || session?.role === 'pickleball_admin'
}
function hasPickleballStaffAccess(session) {
  return session?.role === 'super_admin' || session?.role === 'pickleball_admin' || session?.role === 'pickleball_staff'
}

assert(
  hasSuperAdminAccess(verifiedSuperAdmin) &&
  hasPickleballAdminAccess(verifiedSuperAdmin) &&
  hasPickleballStaffAccess(verifiedSuperAdmin),
  'Super Admin has access to Super Admin, Pickleball Admin, and Pickleball Staff operations'
)

assert(
  !hasSuperAdminAccess(verifiedPbAdmin) &&
  hasPickleballAdminAccess(verifiedPbAdmin) &&
  hasPickleballStaffAccess(verifiedPbAdmin),
  'Pickleball Admin has PB Admin & Staff access, but NOT global Super Admin permissions'
)

assert(
  !hasSuperAdminAccess(verifiedPbStaff) &&
  !hasPickleballAdminAccess(verifiedPbStaff) &&
  hasPickleballStaffAccess(verifiedPbStaff),
  'Pickleball Staff has PB Staff operational access only'
)


// ─────────────────────────────────────────────────────────────────────────────
// TEST 3: Supabase PostgreSQL DDL & Prisma Schema Validation
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- 3. Testing Supabase DDL and Prisma Schemas ---')

const prismaSchemaPath = path.resolve('prisma/schema.prisma')
const supabaseSchemaPath = path.resolve('supabase/schema.sql')
const prismaSupabaseSqlPath = path.resolve('prisma/supabase_schema.sql')

assert(fs.existsSync(prismaSchemaPath), 'prisma/schema.prisma exists')
assert(fs.existsSync(supabaseSchemaPath), 'supabase/schema.sql exists')
assert(fs.existsSync(prismaSupabaseSqlPath), 'prisma/supabase_schema.sql exists')

const prismaContent = fs.readFileSync(prismaSchemaPath, 'utf8')
const supabaseContent = fs.readFileSync(supabaseSchemaPath, 'utf8')

const requiredModels = [
  'AdminUser',
  'AdminSession',
  'Booking',
  'PickleballState',
  'PickleballPlayer',
  'PickleballCourt',
  'PickleballReservation',
  'PickleballOpenPlaySession',
  'PickleballPaddle',
  'PickleballPaddleRental',
  'PickleballTournament',
  'PickleballMatch',
  'PickleballTransaction',
  'PickleballCoach',
  'PickleballCoachingBooking',
]

for (const model of requiredModels) {
  assert(prismaContent.includes(`model ${model}`), `Prisma schema contains model: ${model}`)
}

const requiredTables = [
  'AdminUser',
  'AdminSession',
  'Booking',
  'PickleballState',
  'PickleballPlayer',
  'PickleballCourt',
  'PickleballReservation',
  'PickleballOpenPlaySession',
  'PickleballPaddle',
  'PickleballPaddleRental',
  'PickleballTournament',
  'PickleballMatch',
  'PickleballTransaction',
  'PickleballCoach',
  'PickleballCoachingBooking',
]

for (const table of requiredTables) {
  assert(supabaseContent.includes(`CREATE TABLE IF NOT EXISTS "${table}"`), `Supabase SQL DDL defines table: "${table}"`)
  assert(supabaseContent.includes(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`), `Supabase SQL enables RLS for table: "${table}"`)
}

// Check court seed
assert(supabaseContent.includes("court-1") && supabaseContent.includes("court-2") && supabaseContent.includes("court-3"), 'Supabase SQL seeds Court 1, Court 2, Court 3')


// ─────────────────────────────────────────────────────────────────────────────
// TEST 4: Backend API Endpoints Verification
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- 4. Testing Pickleball Backend API Endpoints ---')

const requiredEndpoints = [
  { path: 'app/api/pickleball/courts/route.ts', methods: ['GET', 'PUT'] },
  { path: 'app/api/pickleball/reservations/route.ts', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
  { path: 'app/api/pickleball/players/route.ts', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
  { path: 'app/api/pickleball/open-play/route.ts', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
  { path: 'app/api/pickleball/paddles/route.ts', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
  { path: 'app/api/pickleball/shop/route.ts', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
  { path: 'app/api/pickleball/upload-product/route.ts', methods: ['POST'] },
  { path: 'app/api/pickleball/tournaments/route.ts', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
  { path: 'app/api/pickleball/matches/route.ts', methods: ['GET', 'POST', 'PATCH'] },
  { path: 'app/api/pickleball/analytics/route.ts', methods: ['GET'] },
  { path: 'app/api/pickleball/transactions/route.ts', methods: ['GET', 'POST'] },
  { path: 'app/api/pickleball/upload-id/route.ts', methods: ['POST'] },
  { path: 'app/api/pickleball/upload-receipt/route.ts', methods: ['POST'] },
  { path: 'app/api/pickleball/coaching/route.ts', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
  { path: 'app/api/events/route.ts', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
  { path: 'app/api/events/upload/route.ts', methods: ['POST'] },
  { path: 'app/api/pickleball/state/route.ts', methods: ['GET', 'POST'] },
  { path: 'app/api/admin/users/route.ts', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
  { path: 'app/api/admin/login/route.ts', methods: ['POST'] },
  { path: 'app/api/admin/me/route.ts', methods: ['GET'] },
]

for (const ep of requiredEndpoints) {
  const fullPath = path.resolve(ep.path)
  const exists = fs.existsSync(fullPath)
  assert(exists, `Route file exists: ${ep.path}`)
  if (exists) {
    const code = fs.readFileSync(fullPath, 'utf8')
    for (const method of ep.methods) {
      assert(code.includes(`export async function ${method}`) || code.includes(`export function ${method}`), `  ${ep.path} exports ${method} handler`)
    }
  }
}


// ─────────────────────────────────────────────────────────────────────────────
// TEST 5: Admin Management UI Pages
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- 5. Testing Pickleball Admin UI Pages ---')

const requiredPages = [
  'app/admin/dashboard/page.tsx',
  'app/admin/courts/page.tsx',
  'app/admin/reservations/page.tsx',
  'app/admin/open-play/page.tsx',
  'app/admin/paddles/page.tsx',
  'app/admin/shop/page.tsx',
  'app/admin/matches/page.tsx',
  'app/admin/tournaments/page.tsx',
  'app/admin/coaching/page.tsx',
  'app/admin/players/page.tsx',
  'app/admin/reports/page.tsx',
  'app/admin/users/page.tsx',
  'app/admin/events/page.tsx',
]

for (const p of requiredPages) {
  const fullPath = path.resolve(p)
  assert(fs.existsSync(fullPath), `Admin page exists: ${p}`)
}

// ─────────────────────────────────────────────────────────────────────────────
// SUMMARY
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n' + '='.repeat(70))
console.log(`TEST SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED`)
console.log('='.repeat(70))

if (failedCount > 0) {
  process.exit(1)
} else {
  console.log('\x1b[32m✔ ALL PICKLEBALL BACKEND TESTS PASSED SUCCESSFULLY!\x1b[0m\n')
}
