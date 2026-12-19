import { insertAuditLog } from './db'

const REDACTED_KEYS = new Set([
  'password',
  'passwordhash',
  'newpassword',
  'currentpassword',
  'token',
  'accesstoken',
  'refreshtoken',
  'secret',
  'twofactorsecret',
  'otp',
  'code',
  'codehash',
  'pepper',
])

function stripSecrets(obj: Record<string, any> | null | undefined): Record<string, any> | null {
  if (!obj || typeof obj !== 'object') return null
  const safe: Record<string, any> = {}
  for (const [key, val] of Object.entries(obj)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      safe[key] = '[REDACTED]'
    } else if (val && typeof val === 'object' && !Array.isArray(val)) {
      safe[key] = stripSecrets(val)
    } else {
      safe[key] = val
    }
  }
  return safe
}

export function extractRequestMeta(request?: Request): { ipAddress: string | null; userAgent: string | null; deviceInfo: string } {
  if (!request) return { ipAddress: null, userAgent: null, deviceInfo: 'Unknown Device' }
  const forwarded = request.headers.get('x-forwarded-for')
  const ip = forwarded ? forwarded.split(',')[0].trim() : request.headers.get('x-real-ip') || '127.0.0.1'
  const ua = (request.headers.get('user-agent') || '').slice(0, 240)
  let deviceInfo = 'Web Browser'
  if (/mobile|android|iphone|ipad/i.test(ua)) deviceInfo = 'Mobile Browser'
  else if (/windows/i.test(ua)) deviceInfo = 'Windows Browser'
  else if (/macintosh|mac os/i.test(ua)) deviceInfo = 'Mac Browser'
  else if (/linux/i.test(ua)) deviceInfo = 'Linux Browser'
  return { ipAddress: ip.slice(0, 80), userAgent: ua || null, deviceInfo }
}

export async function logSecurityEvent(params: {
  actorUserId?: string | null
  targetUserId?: string | null
  action: string
  details?: Record<string, any> | null
  ipAddress?: string | null
}): Promise<void> {
  await insertAuditLog({
    actorUserId: params.actorUserId || null,
    targetUserId: params.targetUserId || null,
    action: params.action,
    details: stripSecrets(params.details),
    ipAddress: params.ipAddress || null,
  })
}
