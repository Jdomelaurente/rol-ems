import { NextResponse } from 'next/server'
import { changeUserRoleWithSafety, requireApiAuth } from '@/lib/auth/rbac'
import { isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta } from '@/lib/auth/audit'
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
  const nextRole = body?.role

  if (!id || !['admin', 'creator', 'user'].includes(nextRole)) {
    return NextResponse.json({ error: 'Valid user ID and role ("admin", "creator", or "user") are required.' }, { status: 400 })
  }

  const meta = extractRequestMeta(request)
  const res = await changeUserRoleWithSafety({
    actorUserId: auth.userId,
    targetUserId: id,
    nextRole,
    ipAddress: meta.ipAddress,
  })

  if (!res.ok || !res.user) {
    return NextResponse.json({ error: res.error || 'Could not update role.' }, { status: 400 })
  }

  return NextResponse.json({
    ok: true,
    user: sanitizePublicUser(res.user),
    message: `User role updated to ${nextRole}. Existing sessions invalidated so permission change applies immediately.`,
  })
}

