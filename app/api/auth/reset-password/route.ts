import { NextResponse } from 'next/server'
import {
  consumeResetOrVerifyToken,
  findUserById,
  findValidResetOrVerifyToken,
  revokeAllUserRefreshTokens,
  updateUserAuthFields,
} from '@/lib/auth/db'
import { hashUserPassword, validatePasswordStrength } from '@/lib/auth/password'
import { hashOpaqueToken } from '@/lib/auth/tokens'
import { clearAuthCookies, isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const body = await request.json().catch(() => null)
  const rawToken = typeof body?.token === 'string' ? body.token.trim() : ''
  const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : ''

  if (!rawToken) {
    return NextResponse.json({ error: 'Reset token is required.' }, { status: 400 })
  }

  const tokenHash = hashOpaqueToken(rawToken)
  const record = await findValidResetOrVerifyToken(tokenHash, 'password_reset')
  if (!record) {
    return NextResponse.json(
      { error: 'Password reset link is invalid, expired, or has already been used.' },
      { status: 400 }
    )
  }

  const user = await findUserById(record.userId)
  if (!user || user.status !== 'active' || user.deletedAt) {
    return NextResponse.json({ error: 'Account unavailable.' }, { status: 400 })
  }

  const strength = validatePasswordStrength(newPassword, [
    user.email?.split('@')[0] || '',
    user.profile?.username || '',
  ])
  if (!strength.valid) {
    return NextResponse.json({ error: strength.errors[0], passwordErrors: strength.errors }, { status: 400 })
  }

  const passwordHash = await hashUserPassword(newPassword)
  await consumeResetOrVerifyToken(tokenHash)
  await updateUserAuthFields(user.id, {
    passwordHash,
    mustChangePassword: false,
    incrementTokenVersion: true,
  })
  await revokeAllUserRefreshTokens(user.id)

  const meta = extractRequestMeta(request)
  await logSecurityEvent({
    actorUserId: user.id,
    targetUserId: user.id,
    action: 'password_reset_completed',
    ipAddress: meta.ipAddress,
  })

  const response = NextResponse.json({
    ok: true,
    message: 'Your password has been reset. Please log in with your new password.',
  })
  clearAuthCookies(response)
  return response
}
