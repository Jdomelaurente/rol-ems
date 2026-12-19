import { NextResponse } from 'next/server'
import { requireApiAuth } from '@/lib/auth/rbac'
import { isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'
import {
  createResetOrVerifyToken,
  findUserByEmail,
  sanitizePublicUser,
  updateUserAuthFields,
} from '@/lib/auth/db'
import { verifyUserPassword } from '@/lib/auth/password'
import { generateOpaqueToken, hashOpaqueToken } from '@/lib/auth/tokens'
import { getSiteBaseUrl, sendTransactionalEmail } from '@/lib/auth/mailer'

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

  const newEmail = typeof body.newEmail === 'string' ? body.newEmail.trim().toLowerCase() : ''
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : ''

  if (!newEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
    return NextResponse.json({ error: 'Please enter a valid new email address.' }, { status: 400 })
  }

  if (newEmail === auth.user.email) {
    return NextResponse.json({ error: 'New email matches your current email address.' }, { status: 400 })
  }

  if (auth.user.passwordHash) {
    if (!currentPassword) {
      return NextResponse.json(
        { error: 'Please enter your current password to change your email address.' },
        { status: 400 }
      )
    }
    const valid = await verifyUserPassword(currentPassword, auth.user.passwordHash)
    if (!valid) {
      return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 401 })
    }
  }

  const existing = await findUserByEmail(newEmail)
  if (existing && existing.id !== auth.user.id) {
    return NextResponse.json(
      { error: 'That email address is already associated with another account.' },
      { status: 409 }
    )
  }

  const meta = extractRequestMeta(request)
  const previousEmail = auth.user.email
  const updated = await updateUserAuthFields(auth.user.id, {
    email: newEmail,
    emailVerifiedAt: null,
  })

  const rawToken = generateOpaqueToken(32)
  await createResetOrVerifyToken({
    userId: auth.user.id,
    tokenHash: hashOpaqueToken(rawToken),
    purpose: 'email_verify',
    targetEmail: newEmail,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  })

  const verifyUrl = `${getSiteBaseUrl(request)}/api/auth/verify-email?token=${encodeURIComponent(rawToken)}`
  const mailResult = await sendTransactionalEmail({
    to: newEmail,
    subject: 'Verify your new ROL-EMS Resort email address',
    html: `<p>Hello ${auth.user.profile?.displayName || 'Member'},</p><p>Confirm your new email address using the link below:</p><p><a href="${verifyUrl}">${verifyUrl}</a></p>`,
    text: `Confirm your new email address: ${verifyUrl}`,
  })

  await logSecurityEvent({
    actorUserId: auth.user.id,
    targetUserId: auth.user.id,
    action: 'account_email_changed',
    details: { changedFrom: Boolean(previousEmail) },
    ipAddress: meta.ipAddress,
  })

  return NextResponse.json({
    ok: true,
    message: 'Email updated. Please check your inbox (or verification link) to verify the new email address.',
    user: updated ? sanitizePublicUser(updated) : sanitizePublicUser(auth.user),
    ...(process.env.NODE_ENV !== 'production' && mailResult.mode === 'console'
      ? { devVerificationUrl: verifyUrl }
      : {}),
  })
}
