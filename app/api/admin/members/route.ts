import { NextResponse } from 'next/server'
import { requireApiAuth } from '@/lib/auth/rbac'
import { listAllTitles, listAllUsers } from '@/lib/auth/db-admin'

export async function GET(request: Request) {
  const auth = await requireApiAuth(['admin'])
  if (!auth.ok) return auth.response

  const { searchParams } = new URL(request.url)
  const search = searchParams.get('search') || ''
  const role = searchParams.get('role') || 'all'
  const status = searchParams.get('status') || 'all'
  const page = Math.max(1, Number(searchParams.get('page') || 1))
  const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit') || 10)))

  const [usersRes, titles] = await Promise.all([
    listAllUsers({ search, role, status, page, limit }),
    listAllTitles(),
  ])

  return NextResponse.json({
    ok: true,
    users: usersRes.users,
    total: usersRes.total,
    totalAdmins: usersRes.totalAdmins,
    page,
    limit,
    titles,
  })
}

