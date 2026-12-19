import { NextResponse } from 'next/server'
import { requireApiAuth } from '@/lib/auth/rbac'
import { listAuditLogs } from '@/lib/auth/db-admin'

export async function GET(request: Request) {
  const auth = await requireApiAuth(['admin'])
  if (!auth.ok) return auth.response

  const { searchParams } = new URL(request.url)
  const action = searchParams.get('action') || 'all'
  const page = Math.max(1, Number(searchParams.get('page') || 1))
  const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit') || 20)))

  const res = await listAuditLogs({ action, page, limit })
  return NextResponse.json({
    ok: true,
    logs: res.logs,
    total: res.total,
    page,
    limit,
  })
}

