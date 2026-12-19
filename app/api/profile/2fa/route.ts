import { NextResponse } from 'next/server'
import { generateSecret, generateURI, verifySync } from 'otplib'
import QRCode from 'qrcode'
import { requireApiAuth } from '@/lib/auth/rbac'
import { isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'
import { sanitizePublicUser, updateUserAuthFields } from '@/lib/auth/db'
import { verifyUserPassword } from '@/lib/auth/password'
import { verifyPhoneOtp } from '@/lib/auth/otp'

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const auth = await requireApiAuth(undefined, { allowLegacyAdmin: false })
  if (!auth.ok) return auth.response
  if (!auth.user) {
    return NextResponse.json({ error: 'Account record unavailable.' }, { status: 404 })
  }

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 })
  }

  const action = typeof body.action === 'string' ? body.action.trim() : ''
  const meta = extractRequestMeta(request)
  const user = auth.user

  if (action === 'setup_totp') {
    const secret = generateSecret()
    const label = user.email || user.phone || user.profile?.username || user.id
    const otpauthUrl = generateURI({
      issuer: 'ROL-EMS Resort',
      label,
      secret,
    })
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#1E5336', light: '#FDFBF7' },
    })

    await updateUserAuthFields(user.id, {
      twoFactorSecret: secret,
      twoFactorMethod: user.twoFactorEnabled ? user.twoFactorMethod : 'totp_pending',
    })

    return NextResponse.json({
      ok: true,
      secret,
      otpauthUrl,
      qrDataUrl,
    })
  }

  if (action === 'verify_totp') {
    const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : ''
    if (code.length !== 6) {
      return NextResponse.json({ error: 'Enter the 6-digit code from your authenticator app.' }, { status: 400 })
    }
    if (!user.twoFactorSecret) {
      return NextResponse.json({ error: 'Start authenticator setup before verifying.' }, { status: 400 })
    }

    const res = verifySync({ token: code, secret: user.twoFactorSecret })
    if (!res?.valid) {
      return NextResponse.json({ error: 'Invalid authenticator code. Check your device clock and try again.' }, { status: 400 })
    }

    const updated = await updateUserAuthFields(user.id, {
      twoFactorEnabled: true,
      twoFactorMethod: 'totp',
    })

    await logSecurityEvent({
      actorUserId: user.id,
      targetUserId: user.id,
      action: 'two_factor_enabled',
      details: { method: 'totp' },
      ipAddress: meta.ipAddress,
    })

    return NextResponse.json({
      ok: true,
      user: updated ? sanitizePublicUser(updated) : sanitizePublicUser(user),
      message: 'Authenticator App 2FA enabled.',
    })
  }

  if (action === 'enable_otp') {
    if (!user.phone || !user.phoneVerifiedAt) {
      return NextResponse.json(
        { error: 'Link and verify a mobile number first before enabling SMS OTP two-factor authentication.' },
        { status: 400 }
      )
    }

    const code = typeof body.code === 'string' ? body.code.trim() : ''
    if (code) {
      const check = await verifyPhoneOtp({
        phoneRaw: user.phone,
        code,
        purpose: '2fa',
      })
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: check.status })
      }
    }

    const updated = await updateUserAuthFields(user.id, {
      twoFactorEnabled: true,
      twoFactorMethod: 'otp',
      twoFactorSecret: null,
    })

    await logSecurityEvent({
      actorUserId: user.id,
      targetUserId: user.id,
      action: 'two_factor_enabled',
      details: { method: 'otp' },
      ipAddress: meta.ipAddress,
    })

    return NextResponse.json({
      ok: true,
      user: updated ? sanitizePublicUser(updated) : sanitizePublicUser(user),
      message: 'SMS OTP two-factor authentication enabled.',
    })
  }

  if (action === 'disable') {
    const password = typeof body.password === 'string' ? body.password : ''
    const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : ''

    let confirmed = false
    if (user.passwordHash && password) {
      confirmed = await verifyUserPassword(password, user.passwordHash)
    } else if (user.twoFactorMethod === 'totp' && user.twoFactorSecret && code.length === 6) {
      const res = verifySync({ token: code, secret: user.twoFactorSecret })
      confirmed = Boolean(res?.valid)
    } else if (user.twoFactorMethod === 'otp' && user.phone && code.length === 6) {
      const res = await verifyPhoneOtp({ phoneRaw: user.phone, code, purpose: '2fa' })
      confirmed = res.ok
    } else if (!user.passwordHash && !user.twoFactorEnabled) {
      confirmed = true
    }

    if (!confirmed) {
      return NextResponse.json(
        { error: 'Verify your current password or active 2FA code to disable two-factor authentication.' },
        { status: 401 }
      )
    }

    const updated = await updateUserAuthFields(user.id, {
      twoFactorEnabled: false,
      twoFactorMethod: null,
      twoFactorSecret: null,
    })

    await logSecurityEvent({
      actorUserId: user.id,
      targetUserId: user.id,
      action: 'two_factor_disabled',
      ipAddress: meta.ipAddress,
    })

    return NextResponse.json({
      ok: true,
      user: updated ? sanitizePublicUser(updated) : sanitizePublicUser(user),
      message: 'Two-factor authentication disabled.',
    })
  }

  return NextResponse.json({ error: 'Unsupported 2FA action.' }, { status: 400 })
}
