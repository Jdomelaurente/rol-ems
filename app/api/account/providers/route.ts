import { NextResponse } from 'next/server'
import { requireApiAuth } from '@/lib/auth/rbac'
import { countUserLoginMethods } from '@/lib/auth/db'

export async function GET() {
  const auth = await requireApiAuth()
  if (!auth.ok) return auth.response
  if (!auth.user) {
    return NextResponse.json({ error: 'Account record unavailable.' }, { status: 404 })
  }

  const user = auth.user
  const loginMethodCount = countUserLoginMethods(user)

  return NextResponse.json({
    ok: true,
    hasPassword: Boolean(user.passwordHash),
    email: user.email,
    phone: user.phone,
    loginMethodCount,
    canUnlink: loginMethodCount > 1,
    providers: user.providers.map((p) => ({
      id: p.id,
      provider: p.provider,
      email: p.email,
      createdAt: p.createdAt,
    })),
  })
}
