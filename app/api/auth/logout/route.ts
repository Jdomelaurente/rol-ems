import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { REFRESH_TOKEN_COOKIE, hashOpaqueToken } from '@/lib/auth/tokens'
import { markRefreshTokenRevoked } from '@/lib/auth/db'
import { clearAuthCookies, getAuthenticatedUserFromCookies, isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const cookieStore = await cookies()
  const rawRefresh = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value
  const user = await getAuthenticatedUserFromCookies()
  const meta = extractRequestMeta(request)

  if (rawRefresh) {
    await markRefreshTokenRevoked(hashOpaqueToken(rawRefresh))
  }

  if (user) {
    await logSecurityEvent({
      actorUserId: user.id,
      targetUserId: user.id,
      action: 'logout_device',
      ipAddress: meta.ipAddress,
    })
  }

  const response = NextResponse.json({ ok: true })
  clearAuthCookies(response)
  return response
}
