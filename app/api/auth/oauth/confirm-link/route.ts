import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import {
  OAUTH_PENDING_LINK_COOKIE,
  OAuthPendingLinkPayload,
  verifyOAuthPayload,
} from '@/lib/auth/oauth'
import { findUserById, linkProviderToUser, sanitizePublicUser } from '@/lib/auth/db'
import { verifyUserPassword } from '@/lib/auth/password'
import { isValidOrigin, issueSessionForUser } from '@/lib/auth/auth-service'
import { getAuthCookieOptions } from '@/lib/auth/tokens'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const cookieStore = await cookies()
  const rawPending = cookieStore.get(OAUTH_PENDING_LINK_COOKIE)?.value
  const pending = verifyOAuthPayload<OAuthPendingLinkPayload>(rawPending)
  if (!pending) {
    return NextResponse.json(
      { error: 'Account link verification session expired. Please try signing in again.' },
      { status: 400 }
    )
  }

  const body = await request.json().catch(() => null)
  const password = typeof body?.password === 'string' ? body.password : ''
  if (!password) {
    return NextResponse.json(
      { error: 'Please enter your account password to verify ownership before linking.' },
      { status: 400 }
    )
  }

  const user = await findUserById(pending.existingUserId)
  if (!user || !user.passwordHash || !(await verifyUserPassword(password, user.passwordHash))) {
    return NextResponse.json(
      { error: 'Incorrect password. Account ownership could not be verified.' },
      { status: 401 }
    )
  }

  if (user.status !== 'active' || user.deletedAt) {
    return NextResponse.json({ error: 'Account unavailable.' }, { status: 403 })
  }

  const linked = await linkProviderToUser({
    userId: user.id,
    provider: pending.provider,
    providerUserId: pending.providerUserId,
    email: pending.email,
  })
  if (!linked.ok) {
    return NextResponse.json({ error: linked.error || 'Could not link provider.' }, { status: 400 })
  }

  const meta = extractRequestMeta(request)
  await logSecurityEvent({
    actorUserId: user.id,
    targetUserId: user.id,
    action: 'provider_linked',
    details: { provider: pending.provider, verifiedBy: 'password' },
    ipAddress: meta.ipAddress,
  })

  const refreshedUser = (await findUserById(user.id)) || user
  const response = NextResponse.json({
    ok: true,
    user: sanitizePublicUser(refreshedUser),
    redirectTo: refreshedUser.mustChangePassword ? '/force-change-password' : pending.next || '/home',
  })

  response.cookies.set(OAUTH_PENDING_LINK_COOKIE, '', getAuthCookieOptions(0))
  await issueSessionForUser(response, refreshedUser, meta)
  return response
}
