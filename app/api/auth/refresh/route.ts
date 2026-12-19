import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { REFRESH_TOKEN_COOKIE } from '@/lib/auth/tokens'
import { sanitizePublicUser } from '@/lib/auth/db'
import {
  clearAuthCookies,
  isValidOrigin,
  issueSessionForUser,
  rotateRefreshSession,
} from '@/lib/auth/auth-service'
import { extractRequestMeta } from '@/lib/auth/audit'

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const cookieStore = await cookies()
  const rawRefresh = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value
  const meta = extractRequestMeta(request)

  if (!rawRefresh) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  }

  const rotated = await rotateRefreshSession(rawRefresh, meta)
  if (!rotated.ok) {
    const res = NextResponse.json({ error: rotated.reason || 'Session expired.' }, { status: 401 })
    clearAuthCookies(res)
    return res
  }

  const response = NextResponse.json({
    ok: true,
    user: sanitizePublicUser(rotated.user),
    mustChangePassword: rotated.user.mustChangePassword,
  })

  await issueSessionForUser(response, rotated.user, meta, rotated.familyId)
  return response
}
