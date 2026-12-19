import { NextResponse } from 'next/server'
import { countActiveAdmins, requireApiAuth } from '@/lib/auth/rbac'
import { clearAuthCookies, isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'
import { revokeAllUserRefreshTokens, updateUserAuthFields } from '@/lib/auth/db'
import { verifyUserPassword } from '@/lib/auth/password'
import { verifyPhoneOtp } from '@/lib/auth/otp'

const GRACE_PERIOD_DAYS = 14

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const auth = await requireApiAuth(undefined, { allowLegacyAdmin: false })
  if (!auth.ok) return auth.response
  if (!auth.user) {
    return NextResponse.json({ error: 'Account record unavailable.' }, { status: 404 })
  }

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const user = auth.user

  // Protect last remaining active admin
  if (user.role === 'admin') {
    const activeAdmins = await countActiveAdmins()
    if (activeAdmins <= 1) {
      return NextResponse.json(
        { error: 'Safety rule: you are the last active admin and cannot delete this account.' },
        { status: 400 }
      )
    }
  }

  const password = typeof body.password === 'string' ? body.password : ''
  const otpCode = typeof body.otpCode === 'string' ? body.otpCode.trim() : ''

  let verified = false
  if (password && user.passwordHash) {
    verified = await verifyUserPassword(password, user.passwordHash)
    if (!verified) {
      return NextResponse.json({ error: 'Incorrect password confirmation.' }, { status: 401 })
    }
  } else if (otpCode && user.phone && user.phoneVerifiedAt) {
    const otpCheck = await verifyPhoneOtp({
      phoneRaw: user.phone,
      code: otpCode,
      purpose: 'delete_account',
    })
    if (!otpCheck.ok) {
      return NextResponse.json({ error: otpCheck.error }, { status: otpCheck.status })
    }
    verified = true
  } else {
    return NextResponse.json(
      { error: 'Confirm account deletion using your password or a verified phone OTP code.' },
      { status: 400 }
    )
  }

  if (!verified) {
    return NextResponse.json({ error: 'Confirmation failed.' }, { status: 401 })
  }

  const now = new Date()
  const purgeAfter = new Date(now.getTime() + GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000)

  await revokeAllUserRefreshTokens(user.id)
  await updateUserAuthFields(user.id, {
    status: 'deleted',
    deletedAt: now,
    purgeAfter,
    incrementTokenVersion: true,
  })

  const meta = extractRequestMeta(request)
  await logSecurityEvent({
    actorUserId: user.id,
    targetUserId: user.id,
    action: 'account_soft_deleted',
    details: { gracePeriodDays: GRACE_PERIOD_DAYS, purgeAfter: purgeAfter.toISOString() },
    ipAddress: meta.ipAddress,
  })

  const response = NextResponse.json({
    ok: true,
    gracePeriodDays: GRACE_PERIOD_DAYS,
    deletedAt: now.toISOString(),
    purgeAfter: purgeAfter.toISOString(),
    message: `Your account is scheduled for permanent removal on ${purgeAfter.toLocaleDateString()} (${GRACE_PERIOD_DAYS}-day grace period).`,
  })
  clearAuthCookies(response)
  return response
}
