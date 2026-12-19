import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { requireApiAuth } from '@/lib/auth/rbac'
import { isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'
import {
  listUserActiveSessions,
  listUserLoginActivity,
  normalizeProfileSettings,
  sanitizePublicUser,
  updateUserProfileFields,
} from '@/lib/auth/db'
import { REFRESH_TOKEN_COOKIE, hashOpaqueToken } from '@/lib/auth/tokens'

export async function GET() {
  const auth = await requireApiAuth(undefined, { allowLegacyAdmin: false })
  if (!auth.ok) return auth.response
  if (!auth.user) {
    return NextResponse.json({ error: 'Account record unavailable.' }, { status: 404 })
  }

  const cookieStore = await cookies()
  const currentRefresh = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value || ''
  const currentHash = currentRefresh ? hashOpaqueToken(currentRefresh) : ''

  const [sessions, loginActivity] = await Promise.all([
    listUserActiveSessions(auth.user.id),
    listUserLoginActivity(auth.user.id, 15),
  ])

  return NextResponse.json({
    ok: true,
    user: sanitizePublicUser(auth.user),
    settings: normalizeProfileSettings(auth.user.profile?.settings),
    sessions: sessions.map((s) => ({
      id: s.id,
      deviceInfo: s.deviceInfo || 'Web Session',
      ipAddress: s.ipAddress || null,
      lastActiveAt: s.lastActiveAt,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
      isCurrent: Boolean(currentHash && s.tokenHash === currentHash),
    })),
    loginActivity: loginActivity.map((a) => ({
      id: a.id,
      method: a.method,
      ipAddress: a.ipAddress,
      userAgent: a.userAgent,
      success: a.success,
      failureReason: a.failureReason,
      createdAt: a.createdAt,
    })),
  })
}

export async function PATCH(request: Request) {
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

  const meta = extractRequestMeta(request)
  const updates: Parameters<typeof updateUserProfileFields>[1] = {}

  if (typeof body.displayName === 'string') updates.displayName = body.displayName
  if (typeof body.username === 'string') updates.username = body.username
  if (body.bio !== undefined) updates.bio = typeof body.bio === 'string' ? body.bio : null
  if (body.coverBannerUrl !== undefined) {
    updates.coverBannerUrl =
      typeof body.coverBannerUrl === 'string' && body.coverBannerUrl.trim()
        ? body.coverBannerUrl.trim().slice(0, 500)
        : null
  }
  if (body.activeTitleId !== undefined) {
    updates.activeTitleId = typeof body.activeTitleId === 'string' && body.activeTitleId.trim()
      ? body.activeTitleId.trim()
      : null
  }
  if (body.settings && typeof body.settings === 'object') {
    updates.settingsPatch = body.settings
  }

  const res = await updateUserProfileFields(auth.user.id, updates)
  if (!res.ok || !res.user) {
    return NextResponse.json({ error: res.error || 'Could not update profile.' }, { status: 400 })
  }

  if (updates.activeTitleId !== undefined) {
    await logSecurityEvent({
      actorUserId: auth.user.id,
      targetUserId: auth.user.id,
      action: 'active_title_changed',
      details: { activeTitleId: updates.activeTitleId },
      ipAddress: meta.ipAddress,
    })
  } else {
    await logSecurityEvent({
      actorUserId: auth.user.id,
      targetUserId: auth.user.id,
      action: updates.settingsPatch ? 'profile_settings_updated' : 'profile_updated',
      details: { fields: Object.keys(updates) },
      ipAddress: meta.ipAddress,
    })
  }

  return NextResponse.json({
    ok: true,
    user: sanitizePublicUser(res.user),
    settings: normalizeProfileSettings(res.user.profile?.settings),
  })
}
