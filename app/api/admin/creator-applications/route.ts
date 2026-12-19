import { NextResponse } from 'next/server'
import { requireApiAuth } from '@/lib/auth/rbac'
import { isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'
import {
  getSystemSetting,
  listCreatorApplications,
  reviewCreatorApplication,
  setSystemSetting,
} from '@/lib/auth/db-admin'

export async function GET() {
  const auth = await requireApiAuth(['admin'])
  if (!auth.ok) return auth.response

  const [allowCreatorApplications, applications] = await Promise.all([
    getSystemSetting<boolean>('allow_creator_applications', true),
    listCreatorApplications(),
  ])

  return NextResponse.json({
    ok: true,
    allowCreatorApplications: Boolean(allowCreatorApplications),
    applications,
  })
}

export async function PATCH(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const auth = await requireApiAuth(['admin'])
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  if (typeof body?.allowCreatorApplications !== 'boolean') {
    return NextResponse.json({ error: 'allowCreatorApplications boolean is required.' }, { status: 400 })
  }

  await setSystemSetting('allow_creator_applications', body.allowCreatorApplications)

  const meta = extractRequestMeta(request)
  await logSecurityEvent({
    actorUserId: auth.userId,
    action: 'creator_applications_setting_changed',
    details: { allowCreatorApplications: body.allowCreatorApplications },
    ipAddress: meta.ipAddress,
  })

  return NextResponse.json({
    ok: true,
    allowCreatorApplications: body.allowCreatorApplications,
  })
}

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const auth = await requireApiAuth(['admin'])
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  const applicationId = typeof body?.applicationId === 'string' ? body.applicationId : ''
  const decision = body?.decision

  if (!applicationId || !['approved', 'rejected'].includes(decision)) {
    return NextResponse.json(
      { error: 'Valid applicationId and decision ("approved" or "rejected") are required.' },
      { status: 400 }
    )
  }

  const meta = extractRequestMeta(request)
  const res = await reviewCreatorApplication({
    actorUserId: auth.userId,
    applicationId,
    decision,
    ipAddress: meta.ipAddress,
  })

  if (!res.ok) {
    return NextResponse.json({ error: res.error || 'Could not review application.' }, { status: 400 })
  }

  return NextResponse.json({
    ok: true,
    application: res.application,
    message:
      decision === 'approved'
        ? 'Creator application approved! User promoted to Creator with Verified Creator title.'
        : 'Creator application rejected.',
  })
}

