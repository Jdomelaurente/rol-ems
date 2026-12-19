import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import {
  consumeOtpCode,
  countRecentOtpRequests,
  createOtpCodeRecord,
  findLatestActiveOtpCode,
  incrementOtpAttempts,
} from './db'
import { getSmsProvider, normalizeE164Phone } from './sms'

export const OTP_LENGTH = 6
export const OTP_EXPIRY_MS = 5 * 60 * 1000 // 5 minutes
export const OTP_MAX_ATTEMPTS = 5
export const OTP_COOLDOWN_SECONDS = 60
export const OTP_WINDOW_MINUTES = 15
export const OTP_MAX_PER_PHONE_WINDOW = 3
export const OTP_MAX_PER_IP_WINDOW = 15

export type OtpPurpose = 'login' | 'signup' | 'verify_phone' | '2fa' | 'delete_account'

const ALLOWED_PURPOSES = new Set<OtpPurpose>([
  'login',
  'signup',
  'verify_phone',
  '2fa',
  'delete_account',
])

export function isValidOtpPurpose(raw: string): raw is OtpPurpose {
  return ALLOWED_PURPOSES.has(raw as OtpPurpose)
}

function getOtpPepper(): string {
  return (
    process.env.OTP_SECRET ||
    process.env.PASSWORD_PEPPER ||
    process.env.SESSION_SECRET ||
    'rol-ems-otp-pepper-fallback'
  )
}

export function generateCryptoOtpCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(OTP_LENGTH, '0')
}

export function hashOtpCode(phoneE164: string, code: string): string {
  return createHmac('sha256', getOtpPepper())
    .update(`${phoneE164}:${code}`)
    .digest('hex')
}

export function verifyOtpHashConstantTime(
  phoneE164: string,
  candidateCode: string,
  expectedHashHex: string
): boolean {
  const actualHex = hashOtpCode(phoneE164, candidateCode)
  const a = Buffer.from(actualHex, 'hex')
  const b = Buffer.from(expectedHashHex, 'hex')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export async function requestPhoneOtp(params: {
  phoneRaw: string
  purpose: OtpPurpose
  ipAddress: string | null
  userId?: string | null
}): Promise<
  | {
      ok: true
      phone: string
      cooldownSeconds: number
      expiresInSeconds: number
      provider: string
      devOtpCode?: string
    }
  | {
      ok: false
      status: number
      error: string
      retryAfterSeconds?: number
    }
> {
  const phone = normalizeE164Phone(params.phoneRaw)
  if (!phone) {
    return {
      ok: false,
      status: 400,
      error: 'Enter a valid mobile number in E.164 format (e.g. +639171234567).',
    }
  }

  const recent = await countRecentOtpRequests(phone, params.ipAddress, OTP_WINDOW_MINUTES)

  // 1. 60-second resend cooldown per phone number
  if (recent.latestPhoneCreatedAt) {
    const elapsedSec = Math.floor((Date.now() - recent.latestPhoneCreatedAt.getTime()) / 1000)
    if (elapsedSec < OTP_COOLDOWN_SECONDS) {
      const waitSec = Math.max(1, OTP_COOLDOWN_SECONDS - elapsedSec)
      return {
        ok: false,
        status: 429,
        error: `Please wait ${waitSec} seconds before requesting another verification code.`,
        retryAfterSeconds: waitSec,
      }
    }
  }

  // 2. Max 3 OTPs per phone number per 15 minutes
  if (recent.byPhone >= OTP_MAX_PER_PHONE_WINDOW) {
    const oldestMs = recent.oldestPhoneCreatedAt ? recent.oldestPhoneCreatedAt.getTime() : Date.now()
    const windowMs = OTP_WINDOW_MINUTES * 60 * 1000
    const retryAfterSeconds = Math.max(60, Math.ceil((oldestMs + windowMs - Date.now()) / 1000))
    return {
      ok: false,
      status: 429,
      error: `Maximum of ${OTP_MAX_PER_PHONE_WINDOW} OTP codes per 15 minutes reached for this phone number. Please try again later.`,
      retryAfterSeconds,
    }
  }

  // 3. Per-IP rate limit across phone numbers
  if (recent.byIp >= OTP_MAX_PER_IP_WINDOW) {
    return {
      ok: false,
      status: 429,
      error: 'Too many OTP requests from this IP address. Please wait before trying again.',
      retryAfterSeconds: OTP_WINDOW_MINUTES * 60,
    }
  }

  const code = generateCryptoOtpCode()
  const codeHash = hashOtpCode(phone, code)
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS)

  await createOtpCodeRecord({
    userId: params.userId || null,
    phone,
    purpose: params.purpose,
    codeHash,
    ipAddress: params.ipAddress,
    expiresAt,
  })

  const smsProvider = getSmsProvider()
  const smsRes = await smsProvider.sendOtpSms({
    toE164: phone,
    code,
    purpose: params.purpose,
  })

  if (!smsRes.ok) {
    return {
      ok: false,
      status: 502,
      error: smsRes.error || 'Unable to dispatch SMS verification code right now.',
    }
  }

  return {
    ok: true,
    phone,
    cooldownSeconds: OTP_COOLDOWN_SECONDS,
    expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
    provider: smsRes.provider,
    ...(smsRes.devCodeExposed ? { devOtpCode: code } : {}),
  }
}

export async function verifyPhoneOtp(params: {
  phoneRaw: string
  code: string
  purpose: OtpPurpose
}): Promise<
  | {
      ok: true
      phone: string
      otpId: string
      userId: string | null
    }
  | {
      ok: false
      status: number
      error: string
      locked?: boolean
      attemptsRemaining?: number
    }
> {
  const phone = normalizeE164Phone(params.phoneRaw)
  if (!phone) {
    return {
      ok: false,
      status: 400,
      error: 'Enter a valid mobile number in E.164 format.',
    }
  }

  const cleanCode = (params.code || '').replace(/\D/g, '')
  if (cleanCode.length !== OTP_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter the 6-digit verification code.',
    }
  }

  const record = await findLatestActiveOtpCode(phone, params.purpose)
  if (!record) {
    return {
      ok: false,
      status: 400,
      error: 'No active verification code found. Please request a new code.',
    }
  }

  if (record.locked || record.attempts >= OTP_MAX_ATTEMPTS) {
    return {
      ok: false,
      status: 423,
      error: 'Maximum verification attempts exceeded. This code is locked — please request a new code.',
      locked: true,
      attemptsRemaining: 0,
    }
  }

  if (new Date(record.expiresAt).getTime() <= Date.now()) {
    await consumeOtpCode(record.id)
    return {
      ok: false,
      status: 400,
      error: 'This verification code has expired. Please request a new code.',
    }
  }

  const matches = verifyOtpHashConstantTime(phone, cleanCode, record.codeHash)
  if (!matches) {
    const nextAttempts = record.attempts + 1
    const lockNow = nextAttempts >= OTP_MAX_ATTEMPTS
    await incrementOtpAttempts(record.id, lockNow)

    if (lockNow) {
      return {
        ok: false,
        status: 423,
        error: 'Incorrect code. Maximum 5 attempts reached — please request a new verification code.',
        locked: true,
        attemptsRemaining: 0,
      }
    }

    const remaining = OTP_MAX_ATTEMPTS - nextAttempts
    return {
      ok: false,
      status: 400,
      error: `Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      locked: false,
      attemptsRemaining: remaining,
    }
  }

  // Consume immediately so code is strictly single-use
  await consumeOtpCode(record.id)

  return {
    ok: true,
    phone,
    otpId: record.id,
    userId: record.userId,
  }
}
