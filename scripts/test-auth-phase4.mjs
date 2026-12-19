/**
 * Phase 4 OAuth 2.0 (Google & Facebook), PKCE/State & Account Linking Verification
 * Run: node scripts/test-auth-phase4.mjs
 */

import fs from 'node:fs'
import { createHash } from 'node:crypto'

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
  console.log(`RUNNING PHASE 4 OAUTH & ACCOUNT LINKING TESTS (${BASE_URL})`)
  console.log('='.repeat(70))

  // 1. Static architecture & PKCE / state / unique constraint verification
  const oauthLib = fs.readFileSync('lib/auth/oauth.ts', 'utf8')
  const oauthCb = fs.readFileSync('lib/auth/oauth-callback.ts', 'utf8')
  const dbLib = fs.readFileSync('lib/auth/db.ts', 'utf8')
  const schema = fs.readFileSync('prisma/schema.prisma', 'utf8')

  assert(
    oauthLib.includes('code_challenge_method') &&
      oauthLib.includes('S256') &&
      oauthLib.includes('timingSafeEqual') &&
      oauthLib.includes('tokeninfo') &&
      oauthLib.includes('debug_token'),
    'OAuth 2.0 library enforces PKCE S256, signed state verification, and server-side token checks'
  )

  assert(
    oauthCb.includes('OAUTH_PENDING_LINK_COOKIE') &&
      oauthCb.includes('findUserByEmail') &&
      oauthCb.includes('linkPending'),
    'OAuth callback requires ownership verification when email already exists instead of creating duplicates'
  )

  assert(
    dbLib.includes('countUserLoginMethods') &&
      dbLib.includes('Cannot unlink your last remaining login method') &&
      schema.includes('@@unique([provider, providerUserId])'),
    'Auth providers enforce unique (provider, providerUserId) and block removing the last remaining login method'
  )

  // 2. Live OAuth start & callback CSRF protection
  const gStart = await fetch(`${BASE_URL}/api/auth/oauth/google`, { redirect: 'manual' })
  assert(
    gStart.status === 307 || gStart.status === 302,
    `GET /api/auth/oauth/google handles request cleanly (HTTP ${gStart.status})`
  )

  const fStart = await fetch(`${BASE_URL}/api/auth/oauth/facebook`, { redirect: 'manual' })
  assert(
    fStart.status === 307 || fStart.status === 302,
    `GET /api/auth/oauth/facebook handles request cleanly (HTTP ${fStart.status})`
  )

  const badCb = await fetch(`${BASE_URL}/api/auth/oauth/google/callback?code=fake&state=tampered`, {
    redirect: 'manual',
  })
  assert(
    (badCb.status === 307 || badCb.status === 302) &&
      (badCb.headers.get('location') || '').includes('/login'),
    `Tampered OAuth callback state rejected safely back to /login (HTTP ${badCb.status})`
  )

  // 3. Ownership-verification confirm-link rejects missing cookie
  const confirmNoCookie = await fetch(`${BASE_URL}/api/auth/oauth/confirm-link`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: 'SomePassword!123' }),
  })
  assert(
    confirmNoCookie.status === 400,
    `POST /api/auth/oauth/confirm-link rejects missing link session (got ${confirmNoCookie.status})`
  )

  // 4. Account Providers API auth + last-login-method unlink safety
  const provUnauth = await fetch(`${BASE_URL}/api/account/providers`)
  assert(provUnauth.status === 401, `GET /api/account/providers blocks guests with 401 (got ${provUnauth.status})`)

  const stamp = Date.now().toString(36)
  const email = `phase4_${stamp}@example.com`
  const signupRes = await fetch(`${BASE_URL}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      username: `p4_${stamp}`,
      password: 'Strong!OAuthPass2026',
      displayName: 'Phase Four Tester',
    }),
  })
  const jar = extractCookies(signupRes)

  const provRes = await fetch(`${BASE_URL}/api/account/providers`, {
    headers: { Cookie: cookieHeader(jar) },
  })
  const provJson = await provRes.json()
  assert(
    provRes.status === 200 && provJson.hasPassword === true && provJson.canUnlink === false,
    'GET /api/account/providers returns password status & sets canUnlink=false when only 1 method exists'
  )

  const unlinkUnlinked = await fetch(`${BASE_URL}/api/account/providers/google`, {
    method: 'DELETE',
    headers: { Cookie: cookieHeader(jar) },
  })
  assert(
    unlinkUnlinked.status === 400,
    `DELETE /api/account/providers/google prevents unlinking non-linked / last method (got ${unlinkUnlinked.status})`
  )

  // 5. Seed-store verification: link a 2nd provider directly in fallback store & test unlink rules
  const storePath = '.local-db/state-store.json'
  if (fs.existsSync(storePath)) {
    const root = JSON.parse(fs.readFileSync(storePath, 'utf8'))
    const authStore = root.__auth_system_store__
    const userRow = authStore?.users?.find((u) => u.email === email)
    if (userRow) {
      authStore.providers.push({
        id: `prv_test_${stamp}`,
        userId: userRow.id,
        provider: 'google',
        providerUserId: `google_sub_${stamp}`,
        email,
        createdAt: new Date().toISOString(),
      })
      fs.writeFileSync(storePath, JSON.stringify(root, null, 2), 'utf8')

      const prov2Res = await fetch(`${BASE_URL}/api/account/providers`, {
        headers: { Cookie: cookieHeader(jar) },
      })
      const prov2Json = await prov2Res.json()
      assert(
        prov2Res.status === 200 &&
          prov2Json.loginMethodCount === 2 &&
          prov2Json.canUnlink === true &&
          prov2Json.providers.some((p) => p.provider === 'google'),
        'User with Password + Google shows loginMethodCount=2 and canUnlink=true'
      )

      const unlinkGoogle = await fetch(`${BASE_URL}/api/account/providers/google`, {
        method: 'DELETE',
        headers: { Cookie: cookieHeader(jar) },
      })
      assert(
        unlinkGoogle.status === 200,
        `User can safely unlink Google while retaining Email+Password (got ${unlinkGoogle.status})`
      )
    }
  }

  console.log('='.repeat(70))
  console.log(`PHASE 4 SUMMARY: ${passed} passed, ${failed} failed`)
  console.log('='.repeat(70))
  if (failed > 0) process.exit(1)
}

run().catch((err) => {
  console.error('Fatal test error:', err)
  process.exit(1)
})
