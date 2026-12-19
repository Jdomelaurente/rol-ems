import { countRecentFailedAttempts, insertLoginAttempt } from './db'

const MAX_ATTEMPTS_PER_IDENTIFIER = 5
const MAX_ATTEMPTS_PER_IP = 15
const WINDOW_MINUTES = 15

export async function checkLoginRateLimit(identifier: string, ipAddress: string | null): Promise<{
  allowed: boolean
  retryAfterSeconds: number
}> {
  const cleanIdent = identifier.trim().toLowerCase()
  const { byIdentifier, byIp, lastFailedAt } = await countRecentFailedAttempts(
    cleanIdent,
    ipAddress,
    WINDOW_MINUTES
  )

  if (byIp >= MAX_ATTEMPTS_PER_IP) {
    return { allowed: false, retryAfterSeconds: 300 }
  }

  if (byIdentifier >= MAX_ATTEMPTS_PER_IDENTIFIER && lastFailedAt) {
    // Exponential backoff: 60s on 5th fail, 120s on 6th, max 600s
    const over = byIdentifier - MAX_ATTEMPTS_PER_IDENTIFIER
    const cooldownSec = Math.min(600, 60 * Math.pow(2, Math.min(over, 3)))
    const elapsedSec = Math.floor((Date.now() - lastFailedAt.getTime()) / 1000)
    if (elapsedSec < cooldownSec) {
      return { allowed: false, retryAfterSeconds: Math.max(1, cooldownSec - elapsedSec) }
    }
  }

  return { allowed: true, retryAfterSeconds: 0 }
}

export async function recordLoginAttempt(params: {
  userId?: string | null
  identifier: string
  method: 'password' | 'otp' | 'google' | 'facebook'
  ipAddress?: string | null
  userAgent?: string | null
  success: boolean
  failureReason?: string | null
}): Promise<void> {
  await insertLoginAttempt({
    userId: params.userId || null,
    identifier: params.identifier.trim().toLowerCase(),
    method: params.method,
    ipAddress: params.ipAddress || null,
    userAgent: params.userAgent || null,
    success: params.success,
    failureReason: params.failureReason || null,
  })
}
