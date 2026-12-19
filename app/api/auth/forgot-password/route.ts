import { NextResponse } from 'next/server'
import { createResetOrVerifyToken, findUserByEmail } from '@/lib/auth/db'
import { generateOpaqueToken, hashOpaqueToken } from '@/lib/auth/tokens'
import { isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'
import { getSiteBaseUrl, sendTransactionalEmail } from '@/lib/auth/mailer'

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000 // 30 minutes

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const body = await request.json().catch(() => null)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 })
  }

  const meta = extractRequestMeta(request)
  const user = await findUserByEmail(email)
  let devResetUrl: string | undefined

  if (user && user.status === 'active' && !user.deletedAt) {
    const rawToken = generateOpaqueToken(32)
    await createResetOrVerifyToken({
      userId: user.id,
      tokenHash: hashOpaqueToken(rawToken),
      purpose: 'password_reset',
      targetEmail: email,
      expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
    })

    const resetUrl = `${getSiteBaseUrl(request)}/reset-password?token=${encodeURIComponent(rawToken)}`
    const mailResult = await sendTransactionalEmail({
      to: email,
      subject: 'Password Reset Request — ROL-EMS Resort',
      html: `<p>We received a request to reset your password. This link expires in 30 minutes and can only be used once:</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
      text: `Reset your password (expires in 30 minutes): ${resetUrl}`,
    })

    if (process.env.NODE_ENV !== 'production' && mailResult.mode === 'console') {
      devResetUrl = resetUrl
    }

    await logSecurityEvent({
      actorUserId: user.id,
      targetUserId: user.id,
      action: 'password_reset_requested',
      ipAddress: meta.ipAddress,
    })
  }

  // Always return generic message to prevent email enumeration
  return NextResponse.json({
    ok: true,
    message: 'If an account matches that email, a password reset link has been sent (valid for 30 minutes).',
    ...(devResetUrl ? { devResetUrl } : {}),
  })
}
