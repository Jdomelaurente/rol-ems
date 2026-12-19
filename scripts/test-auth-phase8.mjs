/**
 * Phase 8 Security Hardening, Secret Hygiene, Docs & Full Route-Protection Audit
 * Run: node scripts/test-auth-phase8.mjs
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

async function run() {
  console.log('='.repeat(70))
  console.log(`RUNNING PHASE 8 HARDENING, HEADERS & DELIVERABLES TESTS (${BASE_URL})`)
  console.log('='.repeat(70))

  // 1. Deliverables & documentation checks
  assert(
    fs.existsSync('docs/AUTH_SETUP_AND_API.md') &&
      fs.existsSync('.env.example') &&
      fs.existsSync('prisma/seed-auth.mjs'),
    'Deliverables exist: docs/AUTH_SETUP_AND_API.md, .env.example, prisma/seed-auth.mjs'
  )

  // 2. Git secret hygiene: verify no .env file is tracked by git
  let trackedEnv = ''
  try {
    trackedEnv = execSync('git ls-files .env .env.local .env.production', { encoding: 'utf8' }).trim()
  } catch {
    trackedEnv = ''
  }
  assert(trackedEnv === '', 'No .env secret files are tracked in git index')

  // 3. Middleware security headers & Cache-Control: no-store on private APIs
  const guestAdminRes = await fetch(`${BASE_URL}/api/admin/members`)
  const nosniff = guestAdminRes.headers.get('x-content-type-options')
  const frameOpt = guestAdminRes.headers.get('x-frame-options')
  const referrer = guestAdminRes.headers.get('referrer-policy')
  const cacheControl = guestAdminRes.headers.get('cache-control') || ''
  assert(
    guestAdminRes.status === 401 &&
      nosniff === 'nosniff' &&
      frameOpt === 'SAMEORIGIN' &&
      Boolean(referrer) &&
      cacheControl.includes('no-store'),
    `Security headers + Cache-Control: no-store present on protected API (${guestAdminRes.status})`
  )

  // 4. Protected /api/account/providers blocked by middleware with 401 + no-store
  const acctRes = await fetch(`${BASE_URL}/api/account/providers`)
  assert(
    acctRes.status === 401 && (acctRes.headers.get('cache-control') || '').includes('no-store'),
    `Middleware protects /api/account/providers with 401 + no-store (got ${acctRes.status})`
  )

  // 5. Cross-origin CSRF protection blocks forged Origin header on mutating routes
  for (const route of ['/api/auth/login', '/api/bookings', '/api/checkout']) {
    const csrfRes = await fetch(`${BASE_URL}${route}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil-attacker.example',
      },
      body: JSON.stringify({}),
    })
    assert(
      csrfRes.status === 403,
      `CSRF check blocks cross-origin POST ${route} with 403 (got ${csrfRes.status})`
    )
  }

  // 6. Verify key UI routes return 200 for guests (public) or 307 redirect (protected)
  const publicUrls = ['/home', '/login', '/signup', '/forgot-password', '/otp-verify']
  for (const p of publicUrls) {
    const r = await fetch(`${BASE_URL}${p}`, { redirect: 'manual' })
    assert(r.status === 200, `Public route ${p} renders HTTP 200 (got ${r.status})`)
  }

  const protectedPages = ['/profile/settings', '/creator', '/admin/users', '/admin/titles', '/my-bookings']
  for (const p of protectedPages) {
    const r = await fetch(`${BASE_URL}${p}`, { redirect: 'manual' })
    assert(r.status === 307, `Protected page ${p} redirects unauthenticated guests cleanly (got ${r.status})`)
  }

  // 7. Verify unauthenticated guests CANNOT join open play or upload booking/ID proofs (401)
  const guestJoinRes = await fetch(`${BASE_URL}/api/pickleball/open-play`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'join_session',
      sessionId: 'ops-test',
      playerData: { name: 'Guest Intruder', validIdUrl: '/fake.png' },
    }),
  })
  assert(
    guestJoinRes.status === 401,
    `Guest blocked from joining Open Play session with 401 (got ${guestJoinRes.status})`
  )

  const guestIdUpload = await fetch(`${BASE_URL}/api/pickleball/upload-id`, {
    method: 'POST',
  })
  assert(
    guestIdUpload.status === 401,
    `Guest blocked from POST /api/pickleball/upload-id with 401 (got ${guestIdUpload.status})`
  )

  const guestReceiptUpload = await fetch(`${BASE_URL}/api/pickleball/upload-receipt`, {
    method: 'POST',
  })
  assert(
    guestReceiptUpload.status === 401,
    `Guest blocked from POST /api/pickleball/upload-receipt with 401 (got ${guestReceiptUpload.status})`
  )

  console.log('='.repeat(70))
  console.log(`PHASE 8 SUMMARY: ${passed} passed, ${failed} failed`)
  console.log('='.repeat(70))
  if (failed > 0) process.exit(1)
}

run().catch((err) => {
  console.error('Fatal test error:', err)
  process.exit(1)
})
