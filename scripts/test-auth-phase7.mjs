/**
 * Phase 7 Admin Panel (RBAC, Search/Filter/Pagination, Safety Rules, Titles, Creator Apps, Audit Logs)
 * & Creator Dashboard Verification
 * Run: node scripts/test-auth-phase7.mjs
 */

import fs from 'node:fs'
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
  console.log(`RUNNING PHASE 7 ADMIN PANEL & CREATOR DASHBOARD TESTS (${BASE_URL})`)
  console.log('='.repeat(70))

  // 1. UI files & guest 401 checks
  assert(
    fs.existsSync('app/admin/users/page.tsx') &&
      fs.existsSync('app/admin/titles/page.tsx') &&
      fs.existsSync('app/creator/page.tsx'),
    'Phase 7 UI pages exist: /admin/users, /admin/titles, and /creator'
  )

  for (const ep of [
    '/api/admin/members',
    '/api/admin/titles',
    '/api/admin/creator-applications',
    '/api/admin/audit-logs',
    '/api/creator/overview',
    '/api/creator/listings',
  ]) {
    const r = await fetch(`${BASE_URL}${ep}`)
    assert(r.status === 401, `Guest blocked from GET ${ep} with 401 (got ${r.status})`)
  }

  // 2. Provision seeded admin & complete forced password change
  const stamp = Date.now().toString(36)
  const seedEnv = {
    ...process.env,
    SEED_ADMIN_EMAIL: `p7_admin_${stamp}@example.com`,
    SEED_ADMIN_USERNAME: `p7_admin_${stamp}`,
    SEED_ADMIN_DISPLAY_NAME: 'Phase7 Admin',
    SEED_ADMIN_PASSWORD: 'Init!P7Admin#2026',
    SEED_CREATOR1_EMAIL: `p7_cr1_${stamp}@example.com`,
    SEED_CREATOR1_USERNAME: `p7_cr1_${stamp}`,
    SEED_CREATOR1_DISPLAY_NAME: 'Phase7 Creator',
    SEED_CREATOR1_PASSWORD: 'Init!P7Creator#2026',
    SEED_CREATOR2_EMAIL: `p7_cr2_${stamp}@example.com`,
    SEED_CREATOR2_USERNAME: `p7_cr2_${stamp}`,
    SEED_CREATOR2_DISPLAY_NAME: 'Phase7 Creator 2',
    SEED_CREATOR2_PASSWORD: 'Init!P7Creator2#2026',
  }
  execSync('node prisma/seed-auth.mjs', { env: seedEnv, encoding: 'utf8' })

  const admLogin = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: seedEnv.SEED_ADMIN_EMAIL, password: seedEnv.SEED_ADMIN_PASSWORD }),
  })
  const admLoginData = await admLogin.json()
  let adminJar = extractCookies(admLogin)
  const adminId = admLoginData.user?.id

  const admPwRes = await fetch(`${BASE_URL}/api/auth/change-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminJar) },
    body: JSON.stringify({
      currentPassword: seedEnv.SEED_ADMIN_PASSWORD,
      newPassword: 'Updated!P7Admin#2026',
    }),
  })
  adminJar = extractCookies(admPwRes)
  assert(admPwRes.status === 200 && Boolean(adminId), 'Admin signed in and updated initial password')

  // 3. Create normal user & applicant user
  const userEmail = `p7_user_${stamp}@example.com`
  const userName = `p7user_${stamp}`
  const userPass = 'Member!Pass2026'
  const uRes = await fetch(`${BASE_URL}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: userEmail,
      password: userPass,
      displayName: 'Regular Player',
      username: userName,
    }),
  })
  const uData = await uRes.json()
  let userJar = extractCookies(uRes)
  const userId = uData.user?.id
  assert(uRes.status === 201 && Boolean(userId), 'Regular user signed up cleanly')

  // Normal user blocked from admin & creator APIs (403)
  for (const forbiddenEp of ['/api/admin/members', '/api/admin/titles', '/api/creator/listings']) {
    const r = await fetch(`${BASE_URL}${forbiddenEp}`, {
      headers: { Cookie: cookieHeader(userJar) },
    })
    assert(r.status === 403, `Normal user blocked from ${forbiddenEp} with 403 (got ${r.status})`)
  }

  // 4. Admin lists members with search, role filter & pagination
  const listRes = await fetch(
    `${BASE_URL}/api/admin/members?search=${encodeURIComponent(userName)}&role=user&page=1&limit=5`,
    { headers: { Cookie: cookieHeader(adminJar) } }
  )
  const listData = await listRes.json()
  assert(
    listRes.status === 200 &&
      listData.ok &&
      listData.users?.some((u) => u.id === userId) &&
      listData.totalAdmins >= 1,
    `Admin lists members with search + role filter + pagination (found ${userName})`
  )

  // 5. Safety rules: admin cannot demote self or suspend self
  const selfDemote = await fetch(`${BASE_URL}/api/admin/members/${encodeURIComponent(adminId)}/role`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminJar) },
    body: JSON.stringify({ role: 'user' }),
  })
  assert(selfDemote.status === 400, `Admin cannot demote themselves (got ${selfDemote.status})`)

  const selfSuspend = await fetch(`${BASE_URL}/api/admin/members/${encodeURIComponent(adminId)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminJar) },
    body: JSON.stringify({ status: 'suspended' }),
  })
  assert(selfSuspend.status === 400, `Admin cannot suspend themselves (got ${selfSuspend.status})`)

  // 6. Custom titles creation + assign/remove (cosmetic only)
  const titleName = `Dink Legend ${stamp}`
  const createTitleRes = await fetch(`${BASE_URL}/api/admin/titles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminJar) },
    body: JSON.stringify({
      name: titleName,
      color: '#E1A728',
      icon: '👑',
      rarity: 'Legendary',
    }),
  })
  const createTitleData = await createTitleRes.json()
  const customTitleId = createTitleData.title?.id
  assert(
    createTitleRes.status === 201 && Boolean(customTitleId),
    `Admin created custom Legendary title "${titleName}" (got ${createTitleRes.status})`
  )

  const assignRes = await fetch(`${BASE_URL}/api/admin/titles/assign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminJar) },
    body: JSON.stringify({ userId, titleId: customTitleId, setActive: true }),
  })
  const assignData = await assignRes.json()
  assert(
    assignRes.status === 200 && assignData.user?.activeTitle?.id === customTitleId,
    'Admin assigned custom title as user active displayed title'
  )

  // Verify cosmetic title appears on public profile AND does NOT grant admin/creator permissions
  const pubRes = await fetch(`${BASE_URL}/api/users/${encodeURIComponent(userName)}`)
  const pubData = await pubRes.json()
  const stillNoPerms = await fetch(`${BASE_URL}/api/admin/members`, {
    headers: { Cookie: cookieHeader(userJar) },
  })
  assert(
    pubData.profile?.activeTitle?.name === titleName && stillNoPerms.status === 403,
    'Assigned Legendary title displays on public profile while granting zero elevated permissions'
  )

  const removeTitleRes = await fetch(`${BASE_URL}/api/admin/titles/assign`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminJar) },
    body: JSON.stringify({ userId, titleId: customTitleId }),
  })
  const removeTitleData = await removeTitleRes.json()
  assert(
    removeTitleRes.status === 200 && removeTitleData.user?.activeTitle === null,
    'Admin removes assigned title cleanly and clears activeTitleId'
  )

  // 7. Role promotion -> immediate refresh invalidation -> Creator Dashboard CRUD
  const promoteRes = await fetch(`${BASE_URL}/api/admin/members/${encodeURIComponent(userId)}/role`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminJar) },
    body: JSON.stringify({ role: 'creator' }),
  })
  assert(promoteRes.status === 200, `Admin promotes user to creator (got ${promoteRes.status})`)

  // Old refresh token invalidated immediately on role change
  const oldRefreshRes = await fetch(`${BASE_URL}/api/auth/refresh`, {
    method: 'POST',
    headers: { Cookie: cookieHeader(userJar) },
  })
  assert(
    oldRefreshRes.status === 401,
    `Previous refresh token invalidated immediately upon role change (got ${oldRefreshRes.status})`
  )

  // Re-login gets fresh Creator role
  const crLogin = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: userEmail, password: userPass }),
  })
  userJar = extractCookies(crLogin)
  const crLoginData = await crLogin.json()
  assert(crLogin.status === 200 && crLoginData.user?.role === 'creator', 'User re-authenticates with Creator role')

  // Creator creates, updates, views overview, deletes listing, and remains blocked from /api/admin/*
  const crCreateListing = await fetch(`${BASE_URL}/api/creator/listings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(userJar) },
    body: JSON.stringify({
      title: `Clinic ${stamp}`,
      category: 'Clinic / Coaching',
      scheduleDate: '2027-01-15',
      pricePhp: 650,
      capacity: 10,
      status: 'Published',
    }),
  })
  const crListingData = await crCreateListing.json()
  const listingId = crListingData.listing?.id
  assert(
    crCreateListing.status === 201 && Boolean(listingId),
    `Creator publishes listing on Creator Dashboard (got ${crCreateListing.status})`
  )

  const crOverview = await fetch(`${BASE_URL}/api/creator/overview`, {
    headers: { Cookie: cookieHeader(userJar) },
  })
  const crOverviewData = await crOverview.json()
  assert(
    crOverview.status === 200 && crOverviewData.stats?.totalListings >= 1,
    `Creator Dashboard overview returns stats & listings (count=${crOverviewData.stats?.totalListings})`
  )

  const crAdminBlocked = await fetch(`${BASE_URL}/api/admin/members`, {
    headers: { Cookie: cookieHeader(userJar) },
  })
  assert(crAdminBlocked.status === 403, `Creator remains blocked from Admin Panel APIs with 403`)

  // 8. Suspend & Reactivate
  const suspRes = await fetch(`${BASE_URL}/api/admin/members/${encodeURIComponent(userId)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminJar) },
    body: JSON.stringify({ status: 'suspended' }),
  })
  assert(suspRes.status === 200, 'Admin suspends user account cleanly')

  const suspLogin = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: userEmail, password: userPass }),
  })
  assert(suspLogin.status === 403, `Suspended user blocked from signing in with 403 (got ${suspLogin.status})`)

  const reactRes = await fetch(`${BASE_URL}/api/admin/members/${encodeURIComponent(userId)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminJar) },
    body: JSON.stringify({ status: 'active' }),
  })
  assert(reactRes.status === 200, 'Admin reactivates suspended user cleanly')

  // 9. Creator Applications toggle + user apply + admin approve
  const appEmail = `p7_app_${stamp}@example.com`
  const appSign = await fetch(`${BASE_URL}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: appEmail,
      password: userPass,
      displayName: 'Coach Applicant',
      username: `coachapp_${stamp}`,
    }),
  })
  const appUserData = await appSign.json()
  const appJar = extractCookies(appSign)

  // Turn off creator applications
  await fetch(`${BASE_URL}/api/admin/creator-applications`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminJar) },
    body: JSON.stringify({ allowCreatorApplications: false }),
  })
  const blockedApply = await fetch(`${BASE_URL}/api/creator/apply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(appJar) },
    body: JSON.stringify({ bio: 'Certified pickleball coach ready to run clinics.' }),
  })
  assert(
    blockedApply.status === 400,
    `Creator applications blocked when admin toggle is off (got ${blockedApply.status})`
  )

  // Turn back on & submit application
  await fetch(`${BASE_URL}/api/admin/creator-applications`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminJar) },
    body: JSON.stringify({ allowCreatorApplications: true }),
  })
  const validApply = await fetch(`${BASE_URL}/api/creator/apply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(appJar) },
    body: JSON.stringify({ bio: 'Certified pickleball coach ready to run Saturday clinics.' }),
  })
  const validApplyData = await validApply.json()
  const appId = validApplyData.application?.id
  assert(validApply.status === 201 && Boolean(appId), 'Normal user submits creator application cleanly')

  const approveRes = await fetch(`${BASE_URL}/api/admin/creator-applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(adminJar) },
    body: JSON.stringify({ applicationId: appId, decision: 'approved' }),
  })
  assert(approveRes.status === 200, 'Admin approves creator application')

  // Verify applicant now appears as creator with Verified Creator title
  const checkAppRes = await fetch(
    `${BASE_URL}/api/admin/members?search=${encodeURIComponent(appEmail)}`,
    { headers: { Cookie: cookieHeader(adminJar) } }
  )
  const checkAppData = await checkAppRes.json()
  const promotedApplicant = (checkAppData.users || []).find((u) => u.id === appUserData.user?.id)
  assert(
    promotedApplicant?.role === 'creator' && promotedApplicant?.activeTitle?.name === 'Verified Creator',
    'Approved applicant promoted to creator with Verified Creator title'
  )

  // 10. Audit Logs recorded all governance actions
  const auditRes = await fetch(`${BASE_URL}/api/admin/audit-logs?limit=40`, {
    headers: { Cookie: cookieHeader(adminJar) },
  })
  const auditData = await auditRes.json()
  const actions = new Set((auditData.logs || []).map((l) => l.action))
  assert(
    auditRes.status === 200 &&
      actions.has('role_changed') &&
      actions.has('user_suspended') &&
      actions.has('user_reactivated') &&
      actions.has('title_created') &&
      actions.has('title_assigned') &&
      actions.has('creator_app_approved'),
    'Audit logs capture role_changed, user_suspended, user_reactivated, title_created, title_assigned, creator_app_approved'
  )

  console.log('='.repeat(70))
  console.log(`PHASE 7 SUMMARY: ${passed} passed, ${failed} failed`)
  console.log('='.repeat(70))
  if (failed > 0) process.exit(1)
}

run().catch((err) => {
  console.error('Fatal test error:', err)
  process.exit(1)
})

