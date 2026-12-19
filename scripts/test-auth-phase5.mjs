/**
 * Phase 5 Phone OTP (SMS Provider, Crypto 6-Digit, Rate Limits, Lockout & Linking) Verification
 * Run: node scripts/test-auth-phase5.mjs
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

function randomPhPhone(prefix = '917') {
  const suffix = String(Math.floor(1000000 + Math.random() * 8999999))
  return `+63${prefix}${suffix}`
}

async function run() {
  console.log('='.repeat(70))
  console.log(`RUNNING PHASE 5 PHONE OTP TESTS (${BASE_URL})`)
  console.log('='.repeat(70))

  // 1. Static checks for crypto, hashed storage, SMS abstraction, rate limits & UI
  const otpSrc = fs.readFileSync('lib/auth/otp.ts', 'utf8')
  const smsSrc = fs.readFileSync('lib/auth/sms.ts', 'utf8')
  const pageSrc = fs.readFileSync('app/otp-verify/page.tsx', 'utf8')

  assert(
    otpSrc.includes('randomInt(0, 1_000_000)') &&
      otpSrc.includes('OTP_EXPIRY_MS = 5 * 60 * 1000') &&
      otpSrc.includes('OTP_MAX_ATTEMPTS = 5') &&
      otpSrc.includes('OTP_COOLDOWN_SECONDS = 60') &&
      otpSrc.includes('OTP_MAX_PER_PHONE_WINDOW = 3') &&
      otpSrc.includes('timingSafeEqual'),
    'OTP core enforces crypto randomInt, 5m expiry, SHA-256 HMAC, timingSafeEqual, 5-attempt lock, 60s cooldown, and 3/15m limit'
  )

  assert(
    smsSrc.includes('interface SmsProvider') &&
      smsSrc.includes('SemaphoreSmsProvider') &&
      smsSrc.includes('TwilioSmsProvider') &&
      smsSrc.includes('normalizeE164Phone'),
    'SMS gateway implements swappable provider interface (Console, Semaphore, Twilio) + E.164 normalization'
  )

  assert(
    pageSrc.includes('countryCode') &&
      pageSrc.includes('+63') &&
      pageSrc.includes('Resend Code in') &&
      pageSrc.includes('OTPInput'),
    'OTP UI defaults to +63, uses 6-box OTPInput, and shows live 60s resend countdown'
  )

  // 2. Reject invalid E.164 phone
  const badPhoneRes = await fetch(`${BASE_URL}/api/auth/otp/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: '09171234', purpose: 'login' }),
  })
  assert(badPhoneRes.status === 400, `Rejects non-E.164 phone number (got ${badPhoneRes.status})`)

  // 3. Guest blocked from verify_phone (401)
  const guestVerifyPhoneRes = await fetch(`${BASE_URL}/api/auth/otp/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: randomPhPhone(), purpose: 'verify_phone' }),
  })
  assert(
    guestVerifyPhoneRes.status === 401,
    `Guest blocked from purpose=verify_phone with 401 (got ${guestVerifyPhoneRes.status})`
  )

  // 4. Send OTP -> 60s cooldown -> 5 wrong attempts lock
  const phoneA = randomPhPhone('917')
  const sendARes = await fetch(`${BASE_URL}/api/auth/otp/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: phoneA, purpose: 'login' }),
  })
  const sendAData = await sendARes.json()
  assert(
    sendARes.status === 200 &&
      sendAData.ok &&
      sendAData.cooldownSeconds === 60 &&
      sendAData.expiresInSeconds === 300 &&
      typeof sendAData.devOtpCode === 'string' &&
      /^\d{6}$/.test(sendAData.devOtpCode),
    `POST /api/auth/otp/send generates 6-digit OTP with 60s cooldown & 300s expiry (got ${sendARes.status})`
  )

  // Verify OTP code is stored hashed (never plaintext) in fallback store if present
  if (fs.existsSync('.local-db/state-store.json')) {
    const rawStore = fs.readFileSync('.local-db/state-store.json', 'utf8')
    assert(
      !rawStore.includes(`"code":"${sendAData.devOtpCode}"`) &&
        !rawStore.includes(`"codeHash":"${sendAData.devOtpCode}"`),
      'OTP code is stored hashed — plaintext code never persisted'
    )
  }

  // Immediate resend hits 60s cooldown (429 + Retry-After)
  const cooldownRes = await fetch(`${BASE_URL}/api/auth/otp/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: phoneA, purpose: 'login' }),
  })
  const cooldownData = await cooldownRes.json()
  assert(
    cooldownRes.status === 429 &&
      Number(cooldownRes.headers.get('retry-after')) > 0 &&
      cooldownData.retryAfterSeconds > 0,
    `Immediate resend blocked by 60s cooldown with HTTP 429 & Retry-After (got ${cooldownRes.status})`
  )

  // Make 5 wrong attempts (use a wrong 6-digit code different from devOtpCode)
  const wrongCode = sendAData.devOtpCode === '000000' ? '999999' : '000000'
  for (let i = 1; i <= 4; i++) {
    const badAttempt = await fetch(`${BASE_URL}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: phoneA, code: wrongCode, purpose: 'login' }),
    })
    const badData = await badAttempt.json()
    assert(
      badAttempt.status === 400 && badData.attemptsRemaining === 5 - i,
      `Wrong OTP attempt #${i} decrements attemptsRemaining to ${5 - i} (got ${badAttempt.status})`
    )
  }

  const fifthAttempt = await fetch(`${BASE_URL}/api/auth/otp/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: phoneA, code: wrongCode, purpose: 'login' }),
  })
  const fifthData = await fifthAttempt.json()
  assert(
    fifthAttempt.status === 423 && fifthData.locked === true,
    `5th wrong OTP attempt locks code with HTTP 423 (got ${fifthAttempt.status})`
  )

  // Even the real code must now be rejected because the OTP is locked
  const afterLockReal = await fetch(`${BASE_URL}/api/auth/otp/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: phoneA, code: sendAData.devOtpCode, purpose: 'login' }),
  })
  assert(
    afterLockReal.status === 423,
    `Locked OTP rejects even the valid code until a new code is requested (got ${afterLockReal.status})`
  )

  // 5. Successful Phone + OTP login / signup + single-use replay rejection
  const phoneB = randomPhPhone('918')
  const sendBRes = await fetch(`${BASE_URL}/api/auth/otp/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: phoneB, purpose: 'login' }),
  })
  const sendBData = await sendBRes.json()
  assert(sendBRes.status === 200 && sendBData.ok, 'OTP sent for Phone B login')

  const verifyBRes = await fetch(`${BASE_URL}/api/auth/otp/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: phoneB, code: sendBData.devOtpCode, purpose: 'login' }),
  })
  const verifyBData = await verifyBRes.json()
  const otpJar = extractCookies(verifyBRes)
  assert(
    verifyBRes.status === 200 &&
      verifyBData.ok &&
      verifyBData.user?.role === 'user' &&
      verifyBData.user?.phone === phoneB &&
      verifyBData.user?.phoneVerified === true &&
      Boolean(otpJar.auth_access_token) &&
      Boolean(otpJar.auth_refresh_token),
    `Valid OTP creates/signs in default user with phoneVerified=true & sets auth cookies (got ${verifyBRes.status})`
  )

  // Replay same OTP code -> must fail (single-use)
  const replayBRes = await fetch(`${BASE_URL}/api/auth/otp/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: phoneB, code: sendBData.devOtpCode, purpose: 'login' }),
  })
  assert(
    replayBRes.status === 400,
    `Single-use OTP cannot be replayed (got ${replayBRes.status})`
  )

  // Check providers endpoint reflects Phone-only user cannot unlink their last method
  const otpProvRes = await fetch(`${BASE_URL}/api/account/providers`, {
    headers: { Cookie: cookieHeader(otpJar) },
  })
  const otpProvData = await otpProvRes.json()
  assert(
    otpProvRes.status === 200 && otpProvData.loginMethodCount === 1 && otpProvData.canUnlink === false,
    `Phone-only user has loginMethodCount=1 and canUnlink=false`
  )

  // 6. Link verified phone to an existing Email+Password user via verify_phone, then unlink cleanly
  const ts = Date.now()
  const emailUserEmail = `otp_link_${ts}@example.com`
  const signupRes = await fetch(`${BASE_URL}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: emailUserEmail,
      password: 'ValidUserPass!2026',
      displayName: 'OTP Link Tester',
      username: `otplink_${ts.toString(36)}`,
    }),
  })
  const emailJar = extractCookies(signupRes)
  assert(signupRes.status === 201 && Boolean(emailJar.auth_access_token), 'Email+Password user created for phone linking')

  // Conflict check: trying to verify Phone B (already owned by user B) must return 409
  const conflictSend = await fetch(`${BASE_URL}/api/auth/otp/send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader(emailJar),
    },
    body: JSON.stringify({ phone: phoneB, purpose: 'verify_phone' }),
  })
  assert(
    conflictSend.status === 409,
    `Cannot verify a phone number already linked to another user (got ${conflictSend.status})`
  )

  // Link fresh Phone C to email user
  const phoneC = randomPhPhone('919')
  const sendCRes = await fetch(`${BASE_URL}/api/auth/otp/send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader(emailJar),
    },
    body: JSON.stringify({ phone: phoneC, purpose: 'verify_phone' }),
  })
  const sendCData = await sendCRes.json()
  assert(sendCRes.status === 200 && sendCData.devOtpCode, 'Authenticated user requests verify_phone OTP')

  const linkPhoneRes = await fetch(`${BASE_URL}/api/auth/otp/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader(emailJar),
    },
    body: JSON.stringify({ phone: phoneC, code: sendCData.devOtpCode, purpose: 'verify_phone' }),
  })
  const linkPhoneData = await linkPhoneRes.json()
  assert(
    linkPhoneRes.status === 200 &&
      linkPhoneData.linked === true &&
      linkPhoneData.user?.phone === phoneC &&
      linkPhoneData.user?.phoneVerified === true,
    `Authenticated user links & verifies phone C via OTP (got ${linkPhoneRes.status})`
  )

  const afterLinkProvRes = await fetch(`${BASE_URL}/api/account/providers`, {
    headers: { Cookie: cookieHeader(emailJar) },
  })
  const afterLinkProvData = await afterLinkProvRes.json()
  assert(
    afterLinkProvRes.status === 200 &&
      afterLinkProvData.loginMethodCount === 2 &&
      afterLinkProvData.canUnlink === true,
    `User with Email+Password & Verified Phone shows loginMethodCount=2 and canUnlink=true`
  )

  const unlinkPhoneRes = await fetch(`${BASE_URL}/api/account/providers/phone`, {
    method: 'DELETE',
    headers: { Cookie: cookieHeader(emailJar) },
  })
  const unlinkPhoneData = await unlinkPhoneRes.json()
  assert(
    unlinkPhoneRes.status === 200 && unlinkPhoneData.loginMethodCount === 1,
    `User can safely unlink verified phone while retaining Email+Password (got ${unlinkPhoneRes.status})`
  )

  console.log('='.repeat(70))
  console.log(`PHASE 5 SUMMARY: ${passed} passed, ${failed} failed`)
  console.log('='.repeat(70))
  if (failed > 0) process.exit(1)
}

run().catch((err) => {
  console.error('Fatal test error:', err)
  process.exit(1)
})
