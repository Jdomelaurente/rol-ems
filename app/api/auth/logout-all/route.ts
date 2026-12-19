import { NextResponse } from 'next/server'
import {
  clearAuthCookies,
  getAuthenticatedUserFromCookies,
  isValidOrigin,
  revokeAllUserDevices,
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

  const meta = extractRequestMeta(request)
  await revokeAllUserDevices(user.id)

  await logSecurityEvent({
    actorUserId: user.id,
    targetUserId: user.id,
    action: 'logout_all_devices',
    ipAddress: meta.ipAddress,
  })

  const response = NextResponse.json({ ok: true, message: 'Logged out of all devices.' })
  clearAuthCookies(response)
  return response
}
