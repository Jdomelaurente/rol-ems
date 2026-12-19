import { NextResponse } from 'next/server'
import { isValidOrigin, issueSessionForUser } from '@/lib/auth/auth-service'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'
import {
  createUserAccount,
  findUserById,
  findUserByPhone,
  findUserByProvider,
  generateUniqueUsername,
  linkProviderToUser,
  sanitizePublicUser,
  updateUserAuthFields,
} from '@/lib/auth/db'
import { isValidOtpPurpose, verifyPhoneOtp } from '@/lib/auth/otp'
import { recordLoginAttempt } from '@/lib/auth/rate-limit'
import { requireApiAuth } from '@/lib/auth/rbac'
import { normalizeE164Phone } from '@/lib/auth/sms'

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : ''
  const rawCode = typeof body.code === 'string' ? body.code.trim() : ''
  const rawPurpose = typeof body.purpose === 'string' ? body.purpose.trim() : 'login'
  const requestedDisplayName = typeof body.displayName === 'string' ? body.displayName.trim() : ''

  if (!isValidOtpPurpose(rawPurpose)) {
    return NextResponse.json({ error: 'Invalid OTP verification purpose.' }, { status: 400 })
  }

  const meta = extractRequestMeta(request)
  let requesterUserId: string | null = null

  if (rawPurpose === 'verify_phone' || rawPurpose === '2fa' || rawPurpose === 'delete_account') {
    const auth = await requireApiAuth(undefined, { allowLegacyAdmin: false })
    if (!auth.ok) return auth.response
    requesterUserId = auth.userId
  }

  const check = await verifyPhoneOtp({
    phoneRaw: rawPhone,
    code: rawCode,
    purpose: rawPurpose,
  })

  if (!check.ok) {
    const cleanPhone = normalizeE164Phone(rawPhone) || rawPhone
    if (rawPurpose === 'login' || rawPurpose === 'signup') {
      await recordLoginAttempt({
        identifier: cleanPhone,
        method: 'otp',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        success: false,
        failureReason: check.locked ? 'otp_locked' : 'invalid_otp',
      })
    }

    await logSecurityEvent({
      actorUserId: requesterUserId,
      action: check.locked ? 'otp_locked' : 'otp_verify_failed',
      details: { purpose: rawPurpose, status: check.status },
      ipAddress: meta.ipAddress,
    })

    return NextResponse.json(
      {
        error: check.error,
        ...(typeof check.locked === 'boolean' ? { locked: check.locked } : {}),
        ...(typeof check.attemptsRemaining === 'number'
          ? { attemptsRemaining: check.attemptsRemaining }
          : {}),
      },
      { status: check.status }
    )
  }

  // Case 1: Authenticated user linking / verifying their mobile number
  if (rawPurpose === 'verify_phone') {
    if (!requesterUserId) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
    }

    const existingOwner = await findUserByPhone(check.phone)
    if (existingOwner && existingOwner.id !== requesterUserId) {
      return NextResponse.json(
        { error: 'This mobile number is already linked to another account.' },
        { status: 409 }
      )
    }

    const providerOwner = await findUserByProvider('phone', check.phone)
    if (providerOwner && providerOwner.id !== requesterUserId) {
      return NextResponse.json(
        { error: 'This mobile number is already linked to another account.' },
        { status: 409 }
      )
    }

    await updateUserAuthFields(requesterUserId, {
      phone: check.phone,
      phoneVerifiedAt: new Date(),
    })

    const linkRes = await linkProviderToUser({
      userId: requesterUserId,
      provider: 'phone',
      providerUserId: check.phone,
    })

    if (!linkRes.ok) {
      return NextResponse.json({ error: linkRes.error || 'Could not link phone number.' }, { status: 409 })
    }

    await logSecurityEvent({
      actorUserId: requesterUserId,
      targetUserId: requesterUserId,
      action: 'account_phone_linked',
      details: { phoneSuffix: check.phone.slice(-4) },
      ipAddress: meta.ipAddress,
    })

    const updatedUser = await findUserById(requesterUserId)
    return NextResponse.json({
      ok: true,
      linked: true,
      user: updatedUser ? sanitizePublicUser(updatedUser) : null,
    })
  }

  // Case 2: Utility verification purposes (2FA / Delete Account)
  if (rawPurpose === '2fa' || rawPurpose === 'delete_account') {
    await logSecurityEvent({
      actorUserId: requesterUserId,
      targetUserId: requesterUserId,
      action: `otp_verified_${rawPurpose}`,
      details: { phoneSuffix: check.phone.slice(-4) },
      ipAddress: meta.ipAddress,
    })

    return NextResponse.json({
      ok: true,
      verified: true,
      phone: check.phone,
      purpose: rawPurpose,
    })
  }

  // Case 3: Sign In or Sign Up with verified Phone + OTP
  let user = (await findUserByPhone(check.phone)) || (await findUserByProvider('phone', check.phone))
  let isNewUser = false

  if (!user) {
    isNewUser = true
    const digitsTail = check.phone.replace(/\D/g, '').slice(-4) || 'user'
    const username = await generateUniqueUsername(`member_${digitsTail}`)
    user = await createUserAccount({
      phone: check.phone,
      phoneVerifiedAt: new Date(),
      role: 'user',
      username,
      displayName: requestedDisplayName || `Member ${digitsTail}`,
      provider: {
        provider: 'phone',
        providerUserId: check.phone,
      },
      startingTitleSlug: 'member',
    })

    await logSecurityEvent({
      actorUserId: user.id,
      targetUserId: user.id,
      action: 'user_signup_otp',
      details: { phoneSuffix: check.phone.slice(-4) },
      ipAddress: meta.ipAddress,
    })
  } else {
    if (user.status === 'suspended') {
      await logSecurityEvent({
        actorUserId: user.id,
        targetUserId: user.id,
        action: 'login_blocked_suspended',
        ipAddress: meta.ipAddress,
      })
      return NextResponse.json(
        { error: 'This account has been suspended. Please contact support.' },
        { status: 403 }
      )
    }

    if (user.status === 'deleted' || user.deletedAt) {
      return NextResponse.json(
        { error: 'This account has been deleted.' },
        { status: 401 }
      )
    }

    if (!user.phoneVerifiedAt) {
      await updateUserAuthFields(user.id, { phoneVerifiedAt: new Date() })
    }
    await linkProviderToUser({
      userId: user.id,
      provider: 'phone',
      providerUserId: check.phone,
    })
    user = (await findUserById(user.id)) || user
  }

  await recordLoginAttempt({
    userId: user.id,
    identifier: check.phone,
    method: 'otp',
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    success: true,
  })

  await logSecurityEvent({
    actorUserId: user.id,
    targetUserId: user.id,
    action: 'login_success',
    details: { method: 'otp', isNewUser },
    ipAddress: meta.ipAddress,
  })

  const response = NextResponse.json({
    ok: true,
    isNewUser,
    mustChangePassword: user.mustChangePassword,
    user: sanitizePublicUser(user),
  })

  await issueSessionForUser(response, user, meta)
  return response
}
