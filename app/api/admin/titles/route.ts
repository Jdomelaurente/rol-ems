import { NextResponse } from 'next/server'
import { requireApiAuth } from '@/lib/auth/rbac'
import { isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta } from '@/lib/auth/audit'
import { createCustomTitle, listAllTitles } from '@/lib/auth/db-admin'

export async function GET() {
  const auth = await requireApiAuth(['admin'])
  if (!auth.ok) return auth.response

  const titles = await listAllTitles()
  return NextResponse.json({ ok: true, titles })
}

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const auth = await requireApiAuth(['admin'])
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const name = typeof body.name === 'string' ? body.name : ''
  const color = typeof body.color === 'string' ? body.color : '#1E5336'
  const icon = typeof body.icon === 'string' ? body.icon : null
  const rarity = typeof body.rarity === 'string' ? body.rarity : 'Common'

  const meta = extractRequestMeta(request)
  const res = await createCustomTitle({
    actorUserId: auth.userId,
    name,
    color,
    icon,
    rarity,
    ipAddress: meta.ipAddress,
  })

  if (!res.ok || !res.title) {
    return NextResponse.json({ error: res.error || 'Could not create title.' }, { status: 400 })
  }

  return NextResponse.json({ ok: true, title: res.title }, { status: 201 })
}

