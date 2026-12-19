/**
 * Phase 2 Live Server & RBAC Verification Suite
 * Tests:
 * - Guest browsing (200) vs protected pages (307) & APIs (401)
 * - Booking, Reserve, Checkout & Open-Play APIs block guests (401)
 * - Idempotent seed script creates 1 Admin (Founder) + 2 Creators (Verified Creator)
 * - Forced must_change_password on first login of seeded accounts
 * - Role permissions: user (403 on admin & creator), creator (200 creator, 403 admin), admin (200 all)
 *
 * Run against a running local Next.js server:
 *   node scripts/test-auth-phase2.mjs
 */

import { execSync } from 'node:child_process'

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000'
let passed = 0
let failed = 0

function assert(cond, name, details = '') {
  if (cond) {
    console.log(`\x1b[32m✔ PASS\x1b[0m: ${name}`)
    passed++
  } else {
    console.error(`\x1b[31m✘ FAIL\x1b[0m: ${name}`)
    if (details) console.error(`   Details: ${details}`)
    failed++
  }
}

function extractCookies(res) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : []
  const map = {}
  for (const entry of raw) {
    const first = entry.split(';')[0]
    const eq = first.indexOf('=')
    if (eq > 0) map[first.slice(0, eq).trim()] = first.slice(eq + 1).trim()
  }
  return map
}

function cookieHeader(jar) {
  return Object.entries(jar)
    .filter(([, v]) => Boolean(v))
    .map(([k, v]) => `${k}=${v}`)
    .join('; ')
}

async function run() {
  console.log('='.repeat(70))
  console.log(`RUNNING PHASE 2 RBAC, SEED & BOOKING-GUARD TESTS (${BASE_URL})`)
  console.log('='.repeat(70))

  // 1. Guest browsing stays public
  for (const pubPath of ['/home', '/cottage', '/events', '/pickleball/booking', '/pickleball/shop']) {
    const r = await fetch(`${BASE_URL}${pubPath}`)
    assert(r.status === 200, `Guest browsing ${pubPath} returns 200 (got ${r.status})`)
  }

  // 2. Guest blocked on protected pages (307 redirect) & private APIs (401)
  for (const privPage of ['/admin/users', '/creator', '/profile/settings', '/my-bookings']) {
    const r = await fetch(`${BASE_URL}${privPage}`, { redirect: 'manual' })
    assert(r.status === 307 || r.status === 302, `Guest access to ${privPage} redirects (got ${r.status})`)
  }

  for (const privApi of ['/api/admin/users', '/api/creator/overview', '/api/bookings/my']) {
    const r = await fetch(`${BASE_URL}${privApi}`)
    assert(r.status === 401, `Guest access to ${privApi} blocked with 401 (got ${r.status})`)
  }

  // 3. Guest blocked on ALL booking/checkout/reserve/register APIs (401)
  const bookingEndpoints = [
    { url: '/api/bookings', body: { facility: 'cottage', itemName: 'Cottage 1', date: '2026-12-20', time: '09:00' } },
    { url: '/api/checkout', body: { amount: 500, name: 'Guest' } },
    { url: '/api/pickleball/reservations', body: { court: 'Before', customerName: 'Guest', date: '2026-12-20', time: '09:00', paymentReceiptUrl: '/uploads/x.jpg' } },
    { url: '/api/pickleball/paddles', body: { action: 'rent_paddle', paddleId: 'pad-1', renterName: 'Guest' } },
    { url: '/api/pickleball/shop', body: { action: 'place_order', customerName: 'Guest', customerPhone: '0917', items: [{ productId: 'shp-004', quantity: 1 }] } },
    { url: '/api/pickleball/coaching', body: { action: 'book_session', coachId: 'c1', coachName: 'Coach', playerName: 'Guest', date: '2026-12-20', time: '09:00' } },
    { url: '/api/pickleball/open-play', body: { action: 'join_session', sessionId: 'ops-1', playerData: { name: 'Guest', validIdUrl: '/uploads/id.jpg' } } },
  ]
  for (const ep of bookingEndpoints) {
    const r = await fetch(`${BASE_URL}${ep.url}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ep.body),
    })
    assert(r.status === 401, `Guest blocked from ${ep.url} with 401 (got ${r.status})`)
  }

  // 4. Run idempotent seed script TWICE with test env vars (never written to git)
  const stamp = Date.now().toString(36)
  const seedEnv = {
    ...process.env,
    SEED_ADMIN_EMAIL: `seed_admin_${stamp}@example.com`,
    SEED_ADMIN_USERNAME: `seed_admin_${stamp}`,
    SEED_ADMIN_DISPLAY_NAME: 'Seeded Founder',
    SEED_ADMIN_PASSWORD: 'Init!SeedAdmin#2026',
    SEED_CREATOR1_EMAIL: `seed_cr1_${stamp}@example.com`,
    SEED_CREATOR1_USERNAME: `seed_cr1_${stamp}`,
    SEED_CREATOR1_DISPLAY_NAME: 'Seeded Creator One',
    SEED_CREATOR1_PASSWORD: 'Init!SeedCreator1#2026',
    SEED_CREATOR2_EMAIL: `seed_cr2_${stamp}@example.com`,
    SEED_CREATOR2_USERNAME: `seed_cr2_${stamp}`,
    SEED_CREATOR2_DISPLAY_NAME: 'Seeded Creator Two',
    SEED_CREATOR2_PASSWORD: 'Init!SeedCreator2#2026',
  }

  const out1 = execSync('node prisma/seed-auth.mjs', { env: seedEnv, encoding: 'utf8' })
  const out2 = execSync('node prisma/seed-auth.mjs', { env: seedEnv, encoding: 'utf8' })
  assert(
    out1.includes('Seeded') && out2.includes('Verified existing starter'),
    'Seed script runs idempotently across multiple executions with zero duplicates'
  )

  // 5. Test Seeded Admin first login -> forced password change -> Admin + Creator endpoints
  const adminLogin = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: seedEnv.SEED_ADMIN_EMAIL, password: seedEnv.SEED_ADMIN_PASSWORD }),
  })
  const adminLoginJson = await adminLogin.json()
  let adminJar = extractCookies(adminLogin)
  assert(
    adminLogin.status === 200 &&
      adminLoginJson.mustChangePassword === true &&
      adminLoginJson.user?.role === 'admin' &&
      adminLoginJson.user?.activeTitle?.name === 'Founder',
    'Seeded Admin has role="admin", Founder title, and mustChangePassword=true on first login'
  )

  // Before changing password, middleware blocks /api/admin/users with 403 MUST_CHANGE_PASSWORD
  const preChangeAdmin = await fetch(`${BASE_URL}/api/admin/users`, {
    headers: { Cookie: cookieHeader(adminJar) },
  })
  assert(preChangeAdmin.status === 403, `Seeded Admin blocked from /api/admin/users until password changed (got ${preChangeAdmin.status})`)

  const adminChangeRes = await fetch(`${BASE_URL}/api/auth/change-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminJar) },
    body: JSON.stringify({
      currentPassword: seedEnv.SEED_ADMIN_PASSWORD,
      newPassword: 'Updated!Founder#2026',
    }),
  })
  adminJar = extractCookies(adminChangeRes)
  assert(adminChangeRes.status === 200, 'Seeded Admin completes forced password change cleanly')

  const postChangeAdmin = await fetch(`${BASE_URL}/api/admin/users`, {
    headers: { Cookie: cookieHeader(adminJar) },
  })
  assert(postChangeAdmin.status === 200, `Admin accesses /api/admin/users (200) after password update (got ${postChangeAdmin.status})`)

  const adminCreatorRoute = await fetch(`${BASE_URL}/api/creator/overview`, {
    headers: { Cookie: cookieHeader(adminJar) },
  })
  assert(adminCreatorRoute.status === 200, `Admin accesses /api/creator/overview (200) (got ${adminCreatorRoute.status})`)

  // 6. Test Seeded Creator role isolation
  const crLogin = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: seedEnv.SEED_CREATOR1_EMAIL, password: seedEnv.SEED_CREATOR1_PASSWORD }),
  })
  const crJson = await crLogin.json()
  let crJar = extractCookies(crLogin)
  assert(
    crLogin.status === 200 &&
      crJson.user?.role === 'creator' &&
      crJson.user?.activeTitle?.name === 'Verified Creator' &&
      crJson.mustChangePassword === true,
    'Seeded Creator has role="creator", Verified Creator title, and mustChangePassword=true'
  )

  const crChange = await fetch(`${BASE_URL}/api/auth/change-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(crJar) },
    body: JSON.stringify({
      currentPassword: seedEnv.SEED_CREATOR1_PASSWORD,
      newPassword: 'Updated!Creator1#2026',
    }),
  })
  crJar = extractCookies(crChange)

  const crOverview = await fetch(`${BASE_URL}/api/creator/overview`, {
    headers: { Cookie: cookieHeader(crJar) },
  })
  const crAdminBlocked = await fetch(`${BASE_URL}/api/admin/users`, {
    headers: { Cookie: cookieHeader(crJar) },
  })
  assert(crOverview.status === 200, `Creator accesses /api/creator/overview (200) (got ${crOverview.status})`)
  assert(crAdminBlocked.status === 403, `Creator blocked from /api/admin/users with 403 (got ${crAdminBlocked.status})`)

  // 7. Regular User RBAC check
  const userEmail = `rbac_user_${stamp}@example.com`
  const userSignup = await fetch(`${BASE_URL}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: userEmail,
      username: `rbac_user_${stamp}`,
      password: 'User!StrongPass2026',
      displayName: 'Normal User',
    }),
  })
  const userJar = extractCookies(userSignup)

  const userBookings = await fetch(`${BASE_URL}/api/bookings/my`, {
    headers: { Cookie: cookieHeader(userJar) },
  })
  const userCreatorBlocked = await fetch(`${BASE_URL}/api/creator/overview`, {
    headers: { Cookie: cookieHeader(userJar) },
  })
  const userAdminBlocked = await fetch(`${BASE_URL}/api/admin/users`, {
    headers: { Cookie: cookieHeader(userJar) },
  })
  const userAllowedPastBookingGate = await fetch(`${BASE_URL}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(userJar) },
    body: JSON.stringify({}), // Empty payload -> should return 400 validation, NOT 401!
  })

  assert(userBookings.status === 200, `Normal user accesses /api/bookings/my (200)`)
  assert(userCreatorBlocked.status === 403, `Normal user blocked from /api/creator/overview with 403 (got ${userCreatorBlocked.status})`)
  assert(userAdminBlocked.status === 403, `Normal user blocked from /api/admin/users with 403 (got ${userAdminBlocked.status})`)
  assert(
    userAllowedPastBookingGate.status === 400,
    `Authenticated user passes 401 auth gate on POST /api/bookings cleanly (validation 400)`
  )

  console.log('='.repeat(70))
  console.log(`PHASE 2 SUMMARY: ${passed} passed, ${failed} failed`)
  console.log('='.repeat(70))
  if (failed > 0) process.exit(1)
}

run().catch((err) => {
  console.error('Fatal test error:', err)
  process.exit(1)
})
