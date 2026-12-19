export const ACCESS_TOKEN_COOKIE = 'auth_access_token'
export const ACCESS_TOKEN_TTL_SEC = 15 * 60 // 15 minutes

export type AccessTokenPayload = {
  sub: string
  role: 'admin' | 'creator' | 'user'
  tokenVersion: number
  mustChangePassword?: boolean
  username?: string
  exp: number
  iat: number
}

function accessSecret(): string {
  return process.env.JWT_ACCESS_SECRET || process.env.SESSION_SECRET || 'rol-ems-insecure-dev-secret'
}

function toBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(value: string): string {
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), '=')
  return atob(padded)
}

function constantEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function hmacSha256(data: string, secret: string): Promise<string> {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data))
  return toBase64Url(sig)
}

export async function signAccessToken(input: {
  sub: string
  role: 'admin' | 'creator' | 'user'
  tokenVersion: number
  mustChangePassword?: boolean
  username?: string
}): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000)
  const header = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const payloadObj: AccessTokenPayload = {
    sub: input.sub,
    role: input.role,
    tokenVersion: input.tokenVersion,
    ...(input.mustChangePassword ? { mustChangePassword: true } : {}),
    ...(input.username ? { username: input.username } : {}),
    iat: nowSec,
    exp: nowSec + ACCESS_TOKEN_TTL_SEC,
  }
  const payload = toBase64Url(new TextEncoder().encode(JSON.stringify(payloadObj)))
  const signature = await hmacSha256(`${header}.${payload}`, accessSecret())
  return `${header}.${payload}.${signature}`
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload | null> {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [header, payload, signature] = parts
  if (!header || !payload || !signature) return null

  const expected = await hmacSha256(`${header}.${payload}`, accessSecret())
  if (!constantEquals(signature, expected)) return null

  try {
    const decoded = JSON.parse(fromBase64Url(payload)) as AccessTokenPayload
    const nowSec = Math.floor(Date.now() / 1000)
    if (!decoded || typeof decoded.sub !== 'string' || typeof decoded.exp !== 'number') return null
    if (nowSec >= decoded.exp) return null
    if (!['admin', 'creator', 'user'].includes(decoded.role)) return null
    return decoded
  } catch {
    return null
  }
}
