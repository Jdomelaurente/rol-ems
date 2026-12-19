/**
 * Phase 3 Frontend Pages, Design System & Auth Guard Verification
 * Run against running server: node scripts/test-auth-phase3.mjs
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

async function run() {
  console.log('='.repeat(70))
  console.log(`RUNNING PHASE 3 FRONTEND & AUTH GUARD TESTS (${BASE_URL})`)
  console.log('='.repeat(70))

  // 1. Design System Components Exist
  const requiredUi = [
    'lib/theme.ts',
    'components/ui/ActionButton.tsx',
    'components/ui/Input.tsx',
    'components/ui/PasswordInput.tsx',
    'components/ui/PhoneInput.tsx',
    'components/ui/OTPInput.tsx',
    'components/ui/Modal.tsx',
    'components/ui/Toast.tsx',
    'components/ui/SocialLoginButton.tsx',
    'components/ui/Loader.tsx',
    'components/ui/Badge.tsx',
    'components/ui/Avatar.tsx',
    'components/ui/Tabs.tsx',
    'components/ui/DataTable.tsx',
  ]
  for (const file of requiredUi) {
    assert(fs.existsSync(file), `Shared design system component exists: ${file}`)
  }

  // 2. Public Auth Pages Respond HTTP 200
  for (const authPage of ['/login', '/signup', '/forgot-password', '/reset-password', '/otp-verify', '/force-change-password']) {
    const res = await fetch(`${BASE_URL}${authPage}`)
    assert(res.status === 200, `Auth UI page ${authPage} renders cleanly (HTTP ${res.status})`)
  }

  // 3. Guest browsing on all listing pages + blocked redirect on /my-bookings
  for (const pubPage of ['/home', '/cottage', '/badminton', '/events', '/pickleball/booking', '/pickleball/shop', '/pickleball/paddles', '/pickleball/coaching']) {
    const res = await fetch(`${BASE_URL}${pubPage}`)
    assert(res.status === 200, `Guest browsing ${pubPage} succeeds (HTTP ${res.status})`)
  }

  const myBookingsGuest = await fetch(`${BASE_URL}/my-bookings`, { redirect: 'manual' })
  assert(
    myBookingsGuest.status === 307 && (myBookingsGuest.headers.get('location') || '').includes('/login'),
    `Guest hitting /my-bookings redirects cleanly to /login (got ${myBookingsGuest.status})`
  )

  // 4. Verify AuthGuardModal & booking forms wiring
  const authContextSrc = fs.readFileSync('context/AuthContext.tsx', 'utf8')
  const loginSrc = fs.readFileSync('app/login/page.tsx', 'utf8')
  assert(
    authContextSrc.includes('Please log in to continue') &&
      authContextSrc.includes('guardAuthAction') &&
      authContextSrc.includes('consumePendingAction') &&
      loginSrc.includes('resumeAction='),
    'AuthContext renders "Please log in to continue" modal and Login preserves return URL + action'
  )

  const guardedUiFiles = [
    'components/cottage/cottage-form.tsx',
    'components/badminton/badminton-form.tsx',
    'components/pickleball/CourtsSection.tsx',
    'app/pickleball/booking/page.tsx',
    'app/pickleball/shop/page.tsx',
    'app/pickleball/paddles/page.tsx',
    'app/pickleball/coaching/page.tsx',
    'app/pickleball/open-play/page.tsx',
  ]
  for (const file of guardedUiFiles) {
    const src = fs.readFileSync(file, 'utf8')
    assert(src.includes('guardAuthAction('), `Booking action guarded with AuthContext modal in ${file}`)
  }

  // 5. Verify Navbar account menu present in both navbars
  const headerSrc = fs.readFileSync('components/Header.tsx', 'utf8')
  const navbarSrc = fs.readFileSync('components/layout/Navbar.tsx', 'utf8')
  assert(
    headerSrc.includes('NavbarAccountMenu') && navbarSrc.includes('NavbarAccountMenu'),
    'Both main Header and Sports Navbar include account/login/My Bookings controls'
  )

  console.log('='.repeat(70))
  console.log(`PHASE 3 SUMMARY: ${passed} passed, ${failed} failed`)
  console.log('='.repeat(70))
  if (failed > 0) process.exit(1)
}

run().catch((err) => {
  console.error('Fatal test error:', err)
  process.exit(1)
})
