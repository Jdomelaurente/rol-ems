import { NextResponse } from 'next/server'
import { requireApiAuth } from '@/lib/auth/rbac'
import { isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta } from '@/lib/auth/audit'
import { setUserAccountStatusWithSafety } from '@/lib/auth/db-admin'
import { sanitizePublicUser } from '@/lib/auth/db'

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const auth = await requireApiAuth(['admin'])
  if (!auth.ok) return auth.response

  const { id } = await context.params
  const body = await request.json().catch(() => null)
  const nextStatus = body?.status

  if (!id || !['active', 'suspended'].includes(nextStatus)) {
    return NextResponse.json({ error: 'Valid user ID and status ("active" or "suspended") are required.' }, { status: 400 })
  }

  const meta = extractRequestMeta(request)
  const res = await setUserAccountStatusWithSafety({
    actorUserId: auth.userId,
    targetUserId: id,
    nextStatus,
    ipAddress: meta.ipAddress,
  })

  if (!res.ok || !res.user) {
    return NextResponse.json({ error: res.error || 'Could not update account status.' }, { status: 400 })
  }

  return NextResponse.json({
    ok: true,
    user: sanitizePublicUser(res.user),
    message:
      nextStatus === 'suspended'
        ? 'Account suspended and active sessions revoked.'
        : 'Account reactivated successfully.',
  })
}

