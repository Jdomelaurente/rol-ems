import { createHash, randomBytes } from 'node:crypto'
export {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_TTL_SEC,
  signAccessToken,
  verifyAccessToken,
  type AccessTokenPayload,
} from './jwt-edge'

export const REFRESH_TOKEN_COOKIE = 'auth_refresh_token'
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000 // 30 days

function refreshSecret(): string {
  return process.env.JWT_REFRESH_SECRET || process.env.SESSION_SECRET || 'rol-ems-insecure-refresh-secret'
}

export function generateOpaqueToken(bytes = 48): string {
  return randomBytes(bytes).toString('base64url')
}

export function hashOpaqueToken(rawToken: string): string {
  return createHash('sha256')
    .update(`${rawToken}:${refreshSecret()}`)
    .digest('hex')
}

export function getAuthCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: maxAgeSeconds,
  }
}
