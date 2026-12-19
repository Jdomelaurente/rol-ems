import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_TTL_SEC,
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_TTL_MS,
  generateOpaqueToken,
  getAuthCookieOptions,
  hashOpaqueToken,
  signAccessToken,
  verifyAccessToken,
} from './tokens'
import {
  AuthUserRecord,
  createRefreshTokenRecord,
  findRefreshTokenByHash,
  findUserById,
  markRefreshTokenRevoked,
  revokeAllUserRefreshTokens,
  revokeTokenFamily,
  updateUserAuthFields,
} from './db'
import { logSecurityEvent } from './audit'

export function isValidOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return true
  try {
    const reqUrl = new URL(request.url)
    const originUrl = new URL(origin)
    if (originUrl.host === reqUrl.host) return true
    const configured = process.env.NEXT_PUBLIC_SITE_URL
    if (configured) {
      const confUrl = new URL(configured)
      if (originUrl.host === confUrl.host) return true
    }
    return false
  } catch {
    return false
  }
}

export async function issueSessionForUser(
  response: NextResponse,
  user: AuthUserRecord,
  meta: { deviceInfo: string; ipAddress: string | null },
  existingFamilyId?: string
): Promise<{ accessToken: string; refreshToken: string; familyId: string }> {
  const familyId = existingFamilyId || `fam_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
  const rawRefreshToken = generateOpaqueToken(48)
  const refreshHash = hashOpaqueToken(rawRefreshToken)

  const accessToken = await signAccessToken({
    sub: user.id,
    role: user.role,
    tokenVersion: user.tokenVersion,
    mustChangePassword: user.mustChangePassword,
    username: user.profile?.username,
  })

  await createRefreshTokenRecord({
    userId: user.id,
    tokenHash: refreshHash,
    familyId,
    tokenVersion: user.tokenVersion,
    deviceInfo: meta.deviceInfo,
    ipAddress: meta.ipAddress,
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
  })

  response.cookies.set(ACCESS_TOKEN_COOKIE, accessToken, getAuthCookieOptions(ACCESS_TOKEN_TTL_SEC))
  response.cookies.set(
    REFRESH_TOKEN_COOKIE,
    rawRefreshToken,
    getAuthCookieOptions(Math.floor(REFRESH_TOKEN_TTL_MS / 1000))
  )

  return { accessToken, refreshToken: rawRefreshToken, familyId }
}

export function clearAuthCookies(response: NextResponse): void {
  response.cookies.set(ACCESS_TOKEN_COOKIE, '', getAuthCookieOptions(0))
  response.cookies.set(REFRESH_TOKEN_COOKIE, '', getAuthCookieOptions(0))
}

export async function rotateRefreshSession(
  rawRefreshToken: string,
  meta: { deviceInfo: string; ipAddress: string | null }
): Promise<{ ok: true; user: AuthUserRecord; familyId: string } | { ok: false; reason: string }> {
  if (!rawRefreshToken) return { ok: false, reason: 'Missing refresh token' }
  const tokenHash = hashOpaqueToken(rawRefreshToken)
  const record = await findRefreshTokenByHash(tokenHash)
  if (!record) return { ok: false, reason: 'Invalid refresh token' }

  // Reuse detection: if token already revoked, revoke entire family immediately
  if (record.revokedAt) {
    await revokeTokenFamily(record.familyId)
    await logSecurityEvent({
      actorUserId: record.userId,
      targetUserId: record.userId,
      action: 'refresh_token_reuse_detected',
      details: { familyId: record.familyId },
      ipAddress: meta.ipAddress,
    })
    return { ok: false, reason: 'Refresh token revoked' }
  }

  if (new Date(record.expiresAt) <= new Date()) {
    await markRefreshTokenRevoked(tokenHash)
    return { ok: false, reason: 'Refresh token expired' }
  }

  const user = await findUserById(record.userId)
  if (!user || user.status !== 'active' || user.deletedAt) {
    await revokeTokenFamily(record.familyId)
    return { ok: false, reason: 'Account inactive' }
  }

  if (user.tokenVersion !== record.tokenVersion) {
    await revokeTokenFamily(record.familyId)
    return { ok: false, reason: 'Session invalidated due to role or security update' }
  }

  const nextMarker = `rot_${Date.now().toString(36)}`
  await markRefreshTokenRevoked(tokenHash, nextMarker)
  return { ok: true, user, familyId: record.familyId }
}

export async function getAuthenticatedUserFromCookies(): Promise<AuthUserRecord | null> {
  const cookieStore = await cookies()
  const rawAccess = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value
  if (!rawAccess) return null

  const payload = await verifyAccessToken(rawAccess)
  if (!payload) return null

  const user = await findUserById(payload.sub)
  if (!user || user.status !== 'active' || user.deletedAt) return null
  if (user.tokenVersion !== payload.tokenVersion) return null

  return user
}

export async function revokeAllUserDevices(userId: string): Promise<void> {
  await revokeAllUserRefreshTokens(userId)
  await updateUserAuthFields(userId, { incrementTokenVersion: true })
}
