import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { requireApiAuth } from '@/lib/auth/rbac'
import { clearAuthCookies, isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'
import { listUserActiveSessions, revokeUserRefreshTokenById } from '@/lib/auth/db'
import { REFRESH_TOKEN_COOKIE, hashOpaqueToken } from '@/lib/auth/tokens'

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const auth = await requireApiAuth(undefined, { allowLegacyAdmin: false })
  if (!auth.ok) return auth.response
  if (!auth.user) {
    return NextResponse.json({ error: 'Account record unavailable.' }, { status: 404 })
  }

  const { id } = await context.params
  if (!id) {
    return NextResponse.json({ error: 'Session ID is required.' }, { status: 400 })
  }

  const cookieStore = await cookies()
  const currentRefresh = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value || ''
  const currentHash = currentRefresh ? hashOpaqueToken(currentRefresh) : ''

  const active = await listUserActiveSessions(auth.user.id)
  const target = active.find((s) => s.id === id)
  if (!target) {
    return NextResponse.json({ error: 'Active session not found.' }, { status: 404 })
  }

  const revoked = await revokeUserRefreshTokenById(auth.user.id, id)
  if (!revoked) {
    return NextResponse.json({ error: 'Session already revoked.' }, { status: 400 })
  }

  const meta = extractRequestMeta(request)
  await logSecurityEvent({
    actorUserId: auth.user.id,
    targetUserId: auth.user.id,
    action: 'session_revoked',
    details: { sessionId: id },
    ipAddress: meta.ipAddress,
  })

  const response = NextResponse.json({
    ok: true,
    revokedSessionId: id,
    revokedCurrent: Boolean(currentHash && target.tokenHash === currentHash),
  })

  if (currentHash && target.tokenHash === currentHash) {
    clearAuthCookies(response)
  }

  return response
}
