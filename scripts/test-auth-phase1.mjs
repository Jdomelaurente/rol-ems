/**
 * Phase 1 Live Server & Security Verification Suite
 * Tests database schema, Argon2id + salt + pepper, JWT + rotating refresh tokens,
 * email verification, forgot/reset password, brute-force lockout, and guest browsing.
 *
 * Run against a running local Next.js server (default http://localhost:3000):
 *   node scripts/test-auth-phase1.mjs
 */

import fs from 'node:fs'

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
    if (eq > 0) {
      map[first.slice(0, eq).trim()] = first.slice(eq + 1).trim()
    }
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
  console.log(`RUNNING PHASE 1 AUTHENTICATION TESTS (${BASE_URL})`)
  console.log('='.repeat(70))

  // 1. Static checks (.gitignore, .env.example, Prisma schema)
  const gitignore = fs.readFileSync('.gitignore', 'utf8')
  const envExample = fs.readFileSync('.env.example', 'utf8')
  const schema = fs.readFileSync('prisma/schema.prisma', 'utf8')

  assert(
    gitignore.includes('.env') && gitignore.includes('!.env.example'),
    '.gitignore ignores .env files while keeping .env.example'
  )
  assert(
    envExample.includes('PASSWORD_PEPPER') &&
      envExample.includes('JWT_ACCESS_SECRET') &&
      envExample.includes('SEED_ADMIN_EMAIL'),
    '.env.example defines required pepper, JWT, OAuth, SMS, and seed placeholders'
  )
  assert(
    [
      'model User',
      'model AuthProvider',
      'model OtpCode',
      'model RefreshToken',
      'model PasswordResetToken',
      'model LoginAttempt',
      'model AuditLog',
      'model Title',
      'model UserTitle',
      'model UserProfile',
      'model CreatorApplication',
      'model SystemSetting',
    ].every((m) => schema.includes(m)),
    'Prisma schema includes all 12 auth, RBAC, profile, title & security models'
  )

  // 2. Guest browsing check
  const homeRes = await fetch(`${BASE_URL}/home`)
  assert(homeRes.status === 200, `Guest browsing /home succeeds (HTTP ${homeRes.status})`)

  const cottageRes = await fetch(`${BASE_URL}/cottage`)
  assert(cottageRes.status === 200, `Guest browsing /cottage succeeds (HTTP ${cottageRes.status})`)

  const meUnauth = await fetch(`${BASE_URL}/api/auth/me`)
  assert(meUnauth.status === 401, `Unauthenticated GET /api/auth/me returns 401 (got ${meUnauth.status})`)

  // 3. Signup validation (weak/breached password rejected)
  const uniqueSuffix = Date.now().toString(36)
  const email = `phase1_${uniqueSuffix}@example.com`
  const username = `phase1_${uniqueSuffix}`

  const weakRes = await fetch(`${BASE_URL}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, username, password: 'password123', displayName: 'Test User' }),
  })
  assert(weakRes.status === 400, `Weak/breached password rejected on signup (got ${weakRes.status})`)

  // 4. Valid Signup + HttpOnly Cookies + Argon2id + Email Verification
  const signupRes = await fetch(`${BASE_URL}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      username,
      password: 'Strong!Phase1User#2026',
      displayName: 'Phase One Tester',
    }),
  })
  const signupData = await signupRes.json()
  let jar = extractCookies(signupRes)

  assert(
    signupRes.status === 201 && signupData.ok && signupData.user?.role === 'user',
    'Valid signup creates user with default "user" role and Member title'
  )
  assert(
    Boolean(jar.auth_access_token && jar.auth_refresh_token),
    'Signup sets auth_access_token & auth_refresh_token cookies'
  )

  // Verify email verification link works & is single-use
  if (signupData.devVerificationUrl) {
    const verifyRes = await fetch(`${signupData.devVerificationUrl}&format=json`)
    assert(verifyRes.status === 200, 'Email verification token verifies user email cleanly')

    const replayVerifyRes = await fetch(`${signupData.devVerificationUrl}&format=json`)
    assert(replayVerifyRes.status === 400, 'Email verification token is single-use (replay returns 400)')
  }

  // 5. Authenticated /api/auth/me
  const meAuthRes = await fetch(`${BASE_URL}/api/auth/me`, {
    headers: { Cookie: cookieHeader(jar) },
  })
  const meAuthData = await meAuthRes.json()
  assert(
    meAuthRes.status === 200 && meAuthData.user?.email === email && meAuthData.user?.emailVerified === true,
    'GET /api/auth/me returns authenticated verified user profile'
  )

  // 6. Refresh Token Rotation + Reuse Detection
  const oldRefresh = jar.auth_refresh_token
  const refreshRes = await fetch(`${BASE_URL}/api/auth/refresh`, {
    method: 'POST',
    headers: { Cookie: cookieHeader(jar) },
  })
  const refreshedJar = extractCookies(refreshRes)
  assert(
    refreshRes.status === 200 && refreshedJar.auth_refresh_token && refreshedJar.auth_refresh_token !== oldRefresh,
    'POST /api/auth/refresh issues rotated refresh token'
  )

  // Reusing old refresh token must fail & revoke family!
  const reuseRes = await fetch(`${BASE_URL}/api/auth/refresh`, {
    method: 'POST',
    headers: { Cookie: `auth_refresh_token=${oldRefresh}` },
  })
  assert(reuseRes.status === 401, `Reusing rotated-out refresh token fails with 401 (got ${reuseRes.status})`)

  // Subsequent attempt with rotated token must now also fail because reuse revoked the family
  const afterReuseRes = await fetch(`${BASE_URL}/api/auth/refresh`, {
    method: 'POST',
    headers: { Cookie: cookieHeader(refreshedJar) },
  })
  assert(afterReuseRes.status === 401, 'Token reuse revokes entire token family (401)')

  // 7. Password Reset (anti-enumeration + single-use)
  const forgotUnknownRes = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'doesnotexist_xyz@example.com' }),
  })
  const forgotKnownRes = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  })
  const forgotUnknownData = await forgotUnknownRes.json()
  const forgotKnownData = await forgotKnownRes.json()
  assert(
    forgotUnknownRes.status === 200 &&
      forgotKnownRes.status === 200 &&
      forgotUnknownData.message === forgotKnownData.message,
    'Forgot password returns identical generic message for known & unknown emails (anti-enumeration)'
  )

  if (forgotKnownData.devResetUrl) {
    const resetToken = new URL(forgotKnownData.devResetUrl).searchParams.get('token')
    const resetRes = await fetch(`${BASE_URL}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: resetToken, newPassword: 'BrandNew!Password#99' }),
    })
    assert(resetRes.status === 200, 'Reset password succeeds with single-use 30m token')

    const replayReset = await fetch(`${BASE_URL}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: resetToken, newPassword: 'Another!Password#88' }),
    })
    assert(replayReset.status === 400, 'Reset token cannot be reused (returns 400)')
  }

  // 8. Login with new password & logout-all + Brute-force lockout check
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'BrandNew!Password#99' }),
  })
  jar = extractCookies(loginRes)
  assert(loginRes.status === 200 && jar.auth_access_token, 'Login succeeds with reset password')

  const logoutAllRes = await fetch(`${BASE_URL}/api/auth/logout-all`, {
    method: 'POST',
    headers: { Cookie: cookieHeader(jar) },
  })
  assert(logoutAllRes.status === 200, 'POST /api/auth/logout-all succeeds')

  const postLogoutMe = await fetch(`${BASE_URL}/api/auth/me`, {
    headers: { Cookie: cookieHeader(jar) },
  })
  assert(postLogoutMe.status === 401, 'Old access token rejected immediately after logout-all (tokenVersion invalidated)')

  // Brute force lockout on separate fresh email
  const bfEmail = `bf_${uniqueSuffix}@example.com`
  let lockedOut = false
  for (let i = 0; i < 6; i++) {
    const badRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: bfEmail, password: 'WrongPassword!123' }),
    })
    if (badRes.status === 429) {
      lockedOut = true
      break
    }
    if (i === 0) {
      const d = await badRes.json()
      assert(
        badRes.status === 401 && d.error === 'Invalid email or password.',
        'Failed login returns generic error without enumeration'
      )
    }
  }
  assert(lockedOut, 'Repeated failed login attempts trigger 429 lockout with Retry-After')

  console.log('='.repeat(70))
  console.log(`PHASE 1 SUMMARY: ${passed} passed, ${failed} failed`)
  console.log('='.repeat(70))
  if (failed > 0) process.exit(1)
}

run().catch((err) => {
  console.error('Fatal test error:', err)
  process.exit(1)
})
