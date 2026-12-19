import { NextResponse } from 'next/server'
import { requireApiAuth } from '@/lib/auth/rbac'
import { isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'
import {
  createCreatorApplication,
  getSystemSetting,
  listCreatorApplications,
} from '@/lib/auth/db-admin'

export async function GET() {
  const auth = await requireApiAuth(undefined, { allowLegacyAdmin: false })
  if (!auth.ok) return auth.response

  const [allowCreatorApplications, myApplications] = await Promise.all([
    getSystemSetting<boolean>('allow_creator_applications', true),
    listCreatorApplications(auth.userId),
  ])

  return NextResponse.json({
    ok: true,
    allowCreatorApplications: Boolean(allowCreatorApplications),
    applications: myApplications,
  })
}

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const auth = await requireApiAuth(undefined, { allowLegacyAdmin: false })
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  const bio = typeof body?.bio === 'string' ? body.bio : ''
  const portfolioUrl = typeof body?.portfolioUrl === 'string' ? body.portfolioUrl : null

  const res = await createCreatorApplication({
    userId: auth.userId,
    bio,
    portfolioUrl,
  })

  if (!res.ok) {
    return NextResponse.json({ error: res.error || 'Could not submit application.' }, { status: 400 })
  }

  const meta = extractRequestMeta(request)
  await logSecurityEvent({
    actorUserId: auth.userId,
    targetUserId: auth.userId,
    action: 'creator_app_submitted',
    details: { applicationId: res.application?.id },
    ipAddress: meta.ipAddress,
  })

  return NextResponse.json({ ok: true, application: res.application }, { status: 201 })
}

