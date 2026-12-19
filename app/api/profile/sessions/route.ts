import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { requireApiAuth } from '@/lib/auth/rbac'
import { listUserActiveSessions } from '@/lib/auth/db'
import { REFRESH_TOKEN_COOKIE, hashOpaqueToken } from '@/lib/auth/tokens'

export async function GET() {
  const auth = await requireApiAuth(undefined, { allowLegacyAdmin: false })
  if (!auth.ok) return auth.response
  if (!auth.user) {
    return NextResponse.json({ error: 'Account record unavailable.' }, { status: 404 })
  }

  const cookieStore = await cookies()
  const currentRefresh = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value || ''
  const currentHash = currentRefresh ? hashOpaqueToken(currentRefresh) : ''

  const sessions = await listUserActiveSessions(auth.user.id)
  return NextResponse.json({
    ok: true,
    sessions: sessions.map((s) => ({
      id: s.id,
      deviceInfo: s.deviceInfo || 'Web Session',
      ipAddress: s.ipAddress || null,
      lastActiveAt: s.lastActiveAt,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
      isCurrent: Boolean(currentHash && s.tokenHash === currentHash),
    })),
  })
}
