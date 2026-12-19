import { NextResponse } from 'next/server'
import { revokeAllUserRefreshTokens, sanitizePublicUser, updateUserAuthFields } from '@/lib/auth/db'
import { hashUserPassword, validatePasswordStrength, verifyUserPassword } from '@/lib/auth/password'
import {
  getAuthenticatedUserFromCookies,
  isValidOrigin,
  issueSessionForUser,
} from '@/lib/auth/auth-service'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const user = await getAuthenticatedUserFromCookies()
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : ''
  const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : ''

  if (user.passwordHash) {
    if (!currentPassword || !(await verifyUserPassword(currentPassword, user.passwordHash))) {
      return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 400 })
    }
  }

  const strength = validatePasswordStrength(newPassword, [
    user.email?.split('@')[0] || '',
    user.profile?.username || '',
  ])
  if (!strength.valid) {
    return NextResponse.json({ error: strength.errors[0], passwordErrors: strength.errors }, { status: 400 })
  }

  const nextHash = await hashUserPassword(newPassword)
  const meta = extractRequestMeta(request)

  await revokeAllUserRefreshTokens(user.id)
  const updated = await updateUserAuthFields(user.id, {
    passwordHash: nextHash,
    mustChangePassword: false,
    incrementTokenVersion: true,
  })

  await logSecurityEvent({
    actorUserId: user.id,
    targetUserId: user.id,
    action: 'password_changed',
    ipAddress: meta.ipAddress,
  })

  if (!updated) {
    return NextResponse.json({ error: 'Failed to update password.' }, { status: 500 })
  }

  const response = NextResponse.json({
    ok: true,
    user: sanitizePublicUser(updated),
    message: 'Password updated successfully.',
  })
  await issueSessionForUser(response, updated, meta)
  return response
}
