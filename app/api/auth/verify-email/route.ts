import { NextResponse } from 'next/server'
import {
  consumeResetOrVerifyToken,
  findValidResetOrVerifyToken,
  updateUserAuthFields,
} from '@/lib/auth/db'
import { hashOpaqueToken } from '@/lib/auth/tokens'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const token = searchParams.get('token') || ''
  if (!token) {
    return NextResponse.json({ error: 'Verification token is required.' }, { status: 400 })
  }

  const tokenHash = hashOpaqueToken(token)
  const record = await findValidResetOrVerifyToken(tokenHash, 'email_verify')
  if (!record) {
    return NextResponse.json(
      { error: 'Verification link is invalid or has expired.' },
      { status: 400 }
    )
  }

  await consumeResetOrVerifyToken(tokenHash)
  await updateUserAuthFields(record.userId, {
    ...(record.targetEmail ? { email: record.targetEmail } : {}),
    emailVerifiedAt: new Date(),
  })

  const meta = extractRequestMeta(request)
  await logSecurityEvent({
    actorUserId: record.userId,
    targetUserId: record.userId,
    action: 'email_verified',
    details: { targetEmail: record.targetEmail },
    ipAddress: meta.ipAddress,
  })

  if (searchParams.get('format') === 'json') {
    return NextResponse.json({ ok: true, message: 'Email verified successfully.' })
  }

  return NextResponse.redirect(new URL('/profile/settings?verified=1', request.url))
}
