import { NextResponse } from 'next/server'
import { requireApiAuth } from '@/lib/auth/rbac'
import { isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta } from '@/lib/auth/audit'
import { assignTitleToUser, removeTitleFromUser } from '@/lib/auth/db-admin'
import { sanitizePublicUser } from '@/lib/auth/db'

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const auth = await requireApiAuth(['admin'])
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  const userId = typeof body?.userId === 'string' ? body.userId : ''
  const titleId = typeof body?.titleId === 'string' ? body.titleId : ''
  const setActive = Boolean(body?.setActive)

  if (!userId || !titleId) {
    return NextResponse.json({ error: 'userId and titleId are required.' }, { status: 400 })
  }

  const meta = extractRequestMeta(request)
  const res = await assignTitleToUser({
    actorUserId: auth.userId,
    targetUserId: userId,
    titleId,
    setActive,
    ipAddress: meta.ipAddress,
  })

  if (!res.ok || !res.user) {
    return NextResponse.json({ error: res.error || 'Could not assign title.' }, { status: 400 })
  }

  return NextResponse.json({ ok: true, user: sanitizePublicUser(res.user) })
}

export async function DELETE(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const auth = await requireApiAuth(['admin'])
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  const userId = typeof body?.userId === 'string' ? body.userId : ''
  const titleId = typeof body?.titleId === 'string' ? body.titleId : ''

  if (!userId || !titleId) {
    return NextResponse.json({ error: 'userId and titleId are required.' }, { status: 400 })
  }

  const meta = extractRequestMeta(request)
  const res = await removeTitleFromUser({
    actorUserId: auth.userId,
    targetUserId: userId,
    titleId,
    ipAddress: meta.ipAddress,
  })

  if (!res.ok || !res.user) {
    return NextResponse.json({ error: res.error || 'Could not remove title.' }, { status: 400 })
  }

  return NextResponse.json({ ok: true, user: sanitizePublicUser(res.user) })
}

