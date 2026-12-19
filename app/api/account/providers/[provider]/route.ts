import { NextResponse } from 'next/server'
import { requireApiAuth } from '@/lib/auth/rbac'
import { countUserLoginMethods, findUserById, sanitizePublicUser, unlinkProviderFromUser } from '@/lib/auth/db'
import { isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'

export async function DELETE(
  request: Request,
  context: { params: Promise<{ provider: string }> }
) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const auth = await requireApiAuth()
  if (!auth.ok) return auth.response
  if (!auth.user) {
    return NextResponse.json({ error: 'Account record unavailable.' }, { status: 404 })
  }

  const { provider } = await context.params
  const result = await unlinkProviderFromUser(auth.user.id, provider)
  if (!result.ok) {
    return NextResponse.json({ error: result.error || 'Could not unlink provider.' }, { status: 400 })
  }

  const meta = extractRequestMeta(request)
  await logSecurityEvent({
    actorUserId: auth.user.id,
    targetUserId: auth.user.id,
    action: 'provider_unlinked',
    details: { provider },
    ipAddress: meta.ipAddress,
  })

  const updated = await findUserById(auth.user.id)
  return NextResponse.json({
    ok: true,
    user: updated ? sanitizePublicUser(updated) : null,
    loginMethodCount: updated ? countUserLoginMethods(updated) : 0,
    message: `${provider} unlinked successfully.`,
  })
}
