import { NextResponse } from 'next/server'
import { isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'
import { findUserByPhone } from '@/lib/auth/db'
import { isValidOtpPurpose, requestPhoneOtp } from '@/lib/auth/otp'
import { normalizeE164Phone } from '@/lib/auth/sms'
import { requireApiAuth } from '@/lib/auth/rbac'

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : ''
  const rawPurpose = typeof body.purpose === 'string' ? body.purpose.trim() : 'login'

  if (!isValidOtpPurpose(rawPurpose)) {
    return NextResponse.json({ error: 'Invalid OTP verification purpose.' }, { status: 400 })
  }

  const meta = extractRequestMeta(request)
  let requesterUserId: string | null = null

  if (rawPurpose === 'verify_phone' || rawPurpose === '2fa' || rawPurpose === 'delete_account') {
    const auth = await requireApiAuth(undefined, { allowLegacyAdmin: false })
    if (!auth.ok) return auth.response
    requesterUserId = auth.userId

    if (rawPurpose === 'verify_phone') {
      const e164 = normalizeE164Phone(rawPhone)
      if (e164) {
        const existingOwner = await findUserByPhone(e164)
        if (existingOwner && existingOwner.id !== auth.userId) {
          return NextResponse.json(
            { error: 'This mobile number is already linked to another account.' },
            { status: 409 }
          )
        }
      }
    }
  }

  const res = await requestPhoneOtp({
    phoneRaw: rawPhone,
    purpose: rawPurpose,
    ipAddress: meta.ipAddress,
    userId: requesterUserId,
  })

  if (!res.ok) {
    await logSecurityEvent({
      actorUserId: requesterUserId,
      action: res.status === 429 ? 'otp_rate_limited' : 'otp_send_failed',
      details: { purpose: rawPurpose, status: res.status },
      ipAddress: meta.ipAddress,
    })

    const headers: Record<string, string> = {}
    if (res.retryAfterSeconds) {
      headers['Retry-After'] = String(res.retryAfterSeconds)
    }

    return NextResponse.json(
      {
        error: res.error,
        ...(res.retryAfterSeconds ? { retryAfterSeconds: res.retryAfterSeconds } : {}),
      },
      { status: res.status, headers }
    )
  }

  await logSecurityEvent({
    actorUserId: requesterUserId,
    action: 'otp_sent',
    details: {
      purpose: rawPurpose,
      provider: res.provider,
      phoneSuffix: res.phone.slice(-4),
    },
    ipAddress: meta.ipAddress,
  })

  return NextResponse.json({
    ok: true,
    phone: res.phone,
    cooldownSeconds: res.cooldownSeconds,
    expiresInSeconds: res.expiresInSeconds,
    provider: res.provider,
    ...(res.devOtpCode ? { devOtpCode: res.devOtpCode } : {}),
  })
}
