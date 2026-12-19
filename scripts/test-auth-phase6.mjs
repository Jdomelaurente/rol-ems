/**
 * Phase 6 Profile Settings, Avatar Sharp Upload, Public Profile, Sessions, 2FA & Soft Delete Verification
 * Run: node scripts/test-auth-phase6.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import { generateSync } from 'otplib'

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

// Valid 1x1 transparent PNG binary
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

async function run() {
  console.log('='.repeat(70))
  console.log(`RUNNING PHASE 6 PROFILE, PUBLIC PAGE, 2FA & SOFT-DELETE TESTS (${BASE_URL})`)
  console.log('='.repeat(70))

  // 1. UI files & guest guards
  assert(
    fs.existsSync('app/profile/settings/page.tsx') &&
      fs.existsSync('app/u/[username]/page.tsx') &&
      fs.existsSync('components/ui/Badge.tsx'),
    'Phase 6 UI files exist: Profile Settings, Public Profile /u/[username], and RoleBadge/TitleBadge'
  )

  for (const ep of [
    '/api/profile',
    '/api/profile/sessions',
  ]) {
    const r = await fetch(`${BASE_URL}${ep}`)
    assert(r.status === 401, `Guest blocked from GET ${ep} with 401 (got ${r.status})`)
  }

  for (const ep of [
    '/api/profile/avatar',
    '/api/profile/change-email',
    '/api/profile/2fa',
    '/api/profile/delete-account',
  ]) {
    const r = await fetch(`${BASE_URL}${ep}`, { method: 'POST' })
    assert(r.status === 401, `Guest blocked from POST ${ep} with 401 (got ${r.status})`)
  }

  // 2. Create two test users
  const ts = Date.now()
  const emailA = `prof_a_${ts}@example.com`
  const usernameA = `profa_${ts.toString(36)}`
  const passA = 'ProfilePass!2026'

  const signupARes = await fetch(`${BASE_URL}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: emailA,
      password: passA,
      displayName: 'Profile Tester A',
      username: usernameA,
    }),
  })
  const jarA = extractCookies(signupARes)
  assert(signupARes.status === 201 && Boolean(jarA.auth_access_token), 'User A signed up cleanly')

  const emailB = `prof_b_${ts}@example.com`
  const usernameB = `profb_${ts.toString(36)}`
  const signupBRes = await fetch(`${BASE_URL}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: emailB,
      password: passA,
      displayName: 'Profile Tester B',
      username: usernameB,
    }),
  })
  const jarB = extractCookies(signupBRes)
  assert(signupBRes.status === 201 && Boolean(jarB.auth_access_token), 'User B signed up cleanly')

  // 3. GET /api/profile returns user, settings, sessions & loginActivity
  const profGetRes = await fetch(`${BASE_URL}/api/profile`, {
    headers: { Cookie: cookieHeader(jarA) },
  })
  const profGetData = await profGetRes.json()
  assert(
    profGetRes.status === 200 &&
      profGetData.user?.username === usernameA &&
      profGetData.settings?.timezone === 'Asia/Manila' &&
      Array.isArray(profGetData.sessions) &&
      profGetData.sessions.some((s) => s.isCurrent),
    `GET /api/profile returns profile, settings, and marks current session (got ${profGetRes.status})`
  )

  // 4. Reject spoofed unowned title & duplicate username
  const spoofTitleRes = await fetch(`${BASE_URL}/api/profile`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader(jarA),
    },
    body: JSON.stringify({ activeTitleId: 'title-founder' }),
  })
  assert(
    spoofTitleRes.status === 400,
    `Blocks selecting an unowned activeTitleId ("Founder") with 400 (got ${spoofTitleRes.status})`
  )

  const dupUsernameRes = await fetch(`${BASE_URL}/api/profile`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader(jarA),
    },
    body: JSON.stringify({ username: usernameB }),
  })
  assert(
    dupUsernameRes.status === 400,
    `Rejects duplicate username already claimed by User B (got ${dupUsernameRes.status})`
  )

  // Valid profile update
  const updatedName = 'Juan Pickleball Pro'
  const patchProfRes = await fetch(`${BASE_URL}/api/profile`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader(jarA),
    },
    body: JSON.stringify({
      displayName: updatedName,
      bio: 'Pickleball addict at ROL-EMS Resort.',
      activeTitleId: 'title-member',
      settings: {
        language: 'fil',
        theme: 'dark',
        notifySms: true,
        profileVisibility: 'public',
        showEmail: false,
        showPhone: false,
      },
    }),
  })
  const patchProfData = await patchProfRes.json()
  assert(
    patchProfRes.status === 200 &&
      patchProfData.user?.displayName === updatedName &&
      patchProfData.user?.activeTitle?.id === 'title-member' &&
      patchProfData.settings?.language === 'fil',
    `PATCH /api/profile saves profile, activeTitle, and settings (got ${patchProfRes.status})`
  )

  // 5. Avatar upload validation (reject bogus bytes, accept real PNG & resize to .webp)
  const bogusForm = new FormData()
  bogusForm.append('file', new Blob(['not-an-image'], { type: 'image/png' }), 'fake.png')
  const bogusUploadRes = await fetch(`${BASE_URL}/api/profile/avatar`, {
    method: 'POST',
    headers: { Cookie: cookieHeader(jarA) },
    body: bogusForm,
  })
  assert(
    bogusUploadRes.status === 400,
    `Sharp image validator blocks fake image bytes with 400 (got ${bogusUploadRes.status})`
  )

  const validPngBuf = Buffer.from(TINY_PNG_BASE64, 'base64')
  const validForm = new FormData()
  validForm.append('file', new Blob([validPngBuf], { type: 'image/png' }), 'avatar.png')
  const validUploadRes = await fetch(`${BASE_URL}/api/profile/avatar`, {
    method: 'POST',
    headers: { Cookie: cookieHeader(jarA) },
    body: validForm,
  })
  const validUploadData = await validUploadRes.json()
  const savedAvatarUrl = validUploadData.url || ''
  const diskAvatarPath = path.join(process.cwd(), 'public', savedAvatarUrl.replace(/^\//, ''))
  assert(
    validUploadRes.status === 200 &&
      savedAvatarUrl.endsWith('.webp') &&
      fs.existsSync(diskAvatarPath),
    `Valid image uploaded, resized to .webp via sharp, and stored on disk (${savedAvatarUrl})`
  )

  // Clean up test uploaded avatar file via DELETE + remove temp file if desired
  const delAvatarRes = await fetch(`${BASE_URL}/api/profile/avatar?kind=avatar`, {
    method: 'DELETE',
    headers: { Cookie: cookieHeader(jarA) },
  })
  assert(delAvatarRes.status === 200, 'DELETE /api/profile/avatar clears avatar cleanly')
  if (fs.existsSync(diskAvatarPath)) fs.unlinkSync(diskAvatarPath)

  // 6. Public profile visibility & privacy controls + SSR route
  const publicPageRes = await fetch(`${BASE_URL}/u/${encodeURIComponent(usernameA)}`)
  assert(
    publicPageRes.status === 200,
    `Public profile page /u/${usernameA} renders cleanly (HTTP 200)`
  )

  const pubApiGuest = await fetch(`${BASE_URL}/api/users/${encodeURIComponent(usernameA)}`)
  const pubApiData = await pubApiGuest.json()
  assert(
    pubApiGuest.status === 200 &&
      pubApiData.profile?.displayName === updatedName &&
      pubApiData.profile?.activeTitle?.name === 'Member' &&
      pubApiData.profile?.email === null &&
      pubApiData.profile?.phone === null,
    'Public profile shows active title & bio while hiding email/phone when showEmail=false & showPhone=false'
  )

  // Switch visibility to members-only
  await fetch(`${BASE_URL}/api/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(jarA) },
    body: JSON.stringify({ settings: { profileVisibility: 'members' } }),
  })
  const membersGuestRes = await fetch(`${BASE_URL}/api/users/${encodeURIComponent(usernameA)}`)
  const membersUserBRes = await fetch(`${BASE_URL}/api/users/${encodeURIComponent(usernameA)}`, {
    headers: { Cookie: cookieHeader(jarB) },
  })
  assert(
    membersGuestRes.status === 401 && membersUserBRes.status === 200,
    `Members-only profile blocks guests (401) while allowing signed-in members (200)`
  )

  // Switch visibility to private
  await fetch(`${BASE_URL}/api/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(jarA) },
    body: JSON.stringify({ settings: { profileVisibility: 'private' } }),
  })
  const privUserBRes = await fetch(`${BASE_URL}/api/users/${encodeURIComponent(usernameA)}`, {
    headers: { Cookie: cookieHeader(jarB) },
  })
  const privOwnerRes = await fetch(`${BASE_URL}/api/users/${encodeURIComponent(usernameA)}`, {
    headers: { Cookie: cookieHeader(jarA) },
  })
  assert(
    privUserBRes.status === 403 && privOwnerRes.status === 200,
    `Private profile blocks other users (403) while allowing owner (200)`
  )

  // 7. Change email (requires password, resets emailVerified, returns dev verification link)
  const newEmailA = `prof_a_new_${ts}@example.com`
  const badEmailChange = await fetch(`${BASE_URL}/api/profile/change-email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(jarA) },
    body: JSON.stringify({ newEmail: newEmailA, currentPassword: 'WrongPassword!' }),
  })
  assert(badEmailChange.status === 401, `Change email rejects wrong current password (401)`)

  const goodEmailChange = await fetch(`${BASE_URL}/api/profile/change-email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(jarA) },
    body: JSON.stringify({ newEmail: newEmailA, currentPassword: passA }),
  })
  const goodEmailData = await goodEmailChange.json()
  assert(
    goodEmailChange.status === 200 &&
      goodEmailData.user?.email === newEmailA &&
      goodEmailData.user?.emailVerified === false &&
      Boolean(goodEmailData.devVerificationUrl),
    `Change email updates address, resets emailVerified=false for re-verification, and issues verification link`
  )

  // 8. 2FA TOTP setup + verify + disable
  const totpSetupRes = await fetch(`${BASE_URL}/api/profile/2fa`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(jarA) },
    body: JSON.stringify({ action: 'setup_totp' }),
  })
  const totpSetupData = await totpSetupRes.json()
  assert(
    totpSetupRes.status === 200 &&
      Boolean(totpSetupData.secret) &&
      totpSetupData.otpauthUrl?.startsWith('otpauth://') &&
      totpSetupData.qrDataUrl?.startsWith('data:image/png;base64,'),
    'TOTP 2FA setup generates secret, otpauth URI, and QR image'
  )

  const liveTotpCode = generateSync({ secret: totpSetupData.secret })
  const verifyTotpRes = await fetch(`${BASE_URL}/api/profile/2fa`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(jarA) },
    body: JSON.stringify({ action: 'verify_totp', code: liveTotpCode }),
  })
  const verifyTotpData = await verifyTotpRes.json()
  assert(
    verifyTotpRes.status === 200 &&
      verifyTotpData.user?.twoFactorEnabled === true &&
      verifyTotpData.user?.twoFactorMethod === 'totp',
    'Valid TOTP token activates 2FA cleanly'
  )

  const disable2faRes = await fetch(`${BASE_URL}/api/profile/2fa`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(jarA) },
    body: JSON.stringify({ action: 'disable', password: passA }),
  })
  const disable2faData = await disable2faRes.json()
  assert(
    disable2faRes.status === 200 && disable2faData.user?.twoFactorEnabled === false,
    '2FA disables cleanly after password confirmation'
  )

  // 9. Sessions: create second login session, revoke first session individually
  const secondLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: newEmailA, password: passA }),
  })
  const jarA2 = extractCookies(secondLoginRes)
  assert(secondLoginRes.status === 200 && Boolean(jarA2.auth_refresh_token), 'Second device session logged in')

  const sessListRes = await fetch(`${BASE_URL}/api/profile/sessions`, {
    headers: { Cookie: cookieHeader(jarA2) },
  })
  const sessListData = await sessListRes.json()
  const otherSession = (sessListData.sessions || []).find((s) => !s.isCurrent)
  assert(
    sessListRes.status === 200 && sessListData.sessions?.length >= 2 && Boolean(otherSession),
    `Lists multiple active sessions (${sessListData.sessions?.length}) with non-current session identified`
  )

  const revokeOtherRes = await fetch(`${BASE_URL}/api/profile/sessions/${encodeURIComponent(otherSession.id)}`, {
    method: 'DELETE',
    headers: { Cookie: cookieHeader(jarA2) },
  })
  assert(revokeOtherRes.status === 200, 'Revoked other device session individually (200)')

  // Confirm first session refresh token is rejected now
  const revokedRefreshAttempt = await fetch(`${BASE_URL}/api/auth/refresh`, {
    method: 'POST',
    headers: { Cookie: cookieHeader(jarA) },
  })
  assert(
    revokedRefreshAttempt.status === 401,
    `Revoked device session refresh token rejected with 401 (got ${revokedRefreshAttempt.status})`
  )

  // 10. Danger Zone: 14-day soft delete account
  const badDeleteRes = await fetch(`${BASE_URL}/api/profile/delete-account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(jarA2) },
    body: JSON.stringify({ password: 'WrongPassword!' }),
  })
  assert(badDeleteRes.status === 401, `Soft delete rejects wrong password (401)`)

  const deleteRes = await fetch(`${BASE_URL}/api/profile/delete-account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(jarA2) },
    body: JSON.stringify({ password: passA }),
  })
  const deleteData = await deleteRes.json()
  assert(
    deleteRes.status === 200 &&
      deleteData.gracePeriodDays === 14 &&
      Boolean(deleteData.purgeAfter),
    `Account soft-deleted with 14-day grace period (${deleteData.purgeAfter})`
  )

  const deletedLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: newEmailA, password: passA }),
  })
  assert(
    deletedLoginRes.status === 401,
    `Soft-deleted user cannot sign back in (got ${deletedLoginRes.status})`
  )

  const deletedPublicRes = await fetch(`${BASE_URL}/api/users/${encodeURIComponent(usernameA)}`)
  assert(
    deletedPublicRes.status === 404,
    `Soft-deleted user public profile returns 404 (got ${deletedPublicRes.status})`
  )

  console.log('='.repeat(70))
  console.log(`PHASE 6 SUMMARY: ${passed} passed, ${failed} failed`)
  console.log('='.repeat(70))
  if (failed > 0) process.exit(1)
}

run().catch((err) => {
  console.error('Fatal test error:', err)
  process.exit(1)
})
