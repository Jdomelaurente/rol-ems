import { NextResponse } from 'next/server'
import {
  AppRole,
  AuthUserRecord,
  findUserById,
  listUserActiveSessions,
  revokeAllUserRefreshTokens,
  updateUserAuthFields,
} from './db'
import { getAuthenticatedUserFromCookies } from './auth-service'
import { getSession, hasPickleballStaffAccess } from './session'
import { logSecurityEvent } from './audit'

export type RbacCheckResult =
  | {
      ok: true
      user: AuthUserRecord | null
      legacyAdmin: boolean
      role: AppRole
      userId: string
    }
  | {
      ok: false
      response: NextResponse
    }

export async function requireApiAuth(
  allowedRoles?: AppRole[],
  options?: { allowMustChangePassword?: boolean; allowLegacyAdmin?: boolean }
): Promise<RbacCheckResult> {
  const user = await getAuthenticatedUserFromCookies()

  if (user) {
    if (user.mustChangePassword && !options?.allowMustChangePassword) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: 'Password change required on first login before continuing.',
            code: 'MUST_CHANGE_PASSWORD',
          },
          { status: 403 }
        ),
      }
    }

    if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'Forbidden: you do not have permission to perform this action.', code: 'FORBIDDEN' },
          { status: 403 }
        ),
      }
    }

    return {
      ok: true,
      user,
      legacyAdmin: false,
      role: user.role,
      userId: user.id,
    }
  }

  // Optional compatibility bridge for legacy /admin/login sessions
  if (options?.allowLegacyAdmin !== false) {
    const legacy = await getSession()
    if (legacy) {
      if (hasPickleballStaffAccess(legacy)) {
        if (!allowedRoles || allowedRoles.includes('admin')) {
          return {
            ok: true,
            user: null,
            legacyAdmin: true,
            role: 'admin',
            userId: `legacy_admin_${legacy.userId}`,
          }
        }
        return {
          ok: false,
          response: NextResponse.json(
            { error: 'Forbidden: insufficient role permissions.', code: 'FORBIDDEN' },
            { status: 403 }
          ),
        }
      }
    }
  }

  return {
    ok: false,
    response: NextResponse.json(
      { error: 'Please log in to continue.', code: 'AUTH_REQUIRED' },
      { status: 401 }
    ),
  }
}

export async function countActiveAdmins(): Promise<number> {
  const { listAllUsers } = await import('./db-admin')
  const { totalAdmins } = await listAllUsers({ role: 'admin', status: 'active', limit: 1 })
  return totalAdmins
}

export async function changeUserRoleWithSafety(params: {
  actorUserId: string
  targetUserId: string
  nextRole: AppRole
  ipAddress: string | null
}): Promise<{ ok: boolean; error?: string; user?: AuthUserRecord }> {
  const { actorUserId, targetUserId, nextRole, ipAddress } = params

  if (!['admin', 'creator', 'user'].includes(nextRole)) {
    return { ok: false, error: 'Invalid role specified.' }
  }

  const target = await findUserById(targetUserId)
  if (!target || target.deletedAt) {
    return { ok: false, error: 'User not found.' }
  }

  if (actorUserId === targetUserId && target.role === 'admin' && nextRole !== 'admin') {
    return { ok: false, error: 'Safety rule: an admin cannot demote themselves.' }
  }

  if (target.role === 'admin' && nextRole !== 'admin') {
    const adminCount = await countActiveAdmins()
    if (adminCount <= 1) {
      return { ok: false, error: 'Safety rule: the system must keep at least 1 active admin.' }
    }
  }

  const previousRole = target.role
  // Invalidate existing tokens immediately so role change takes effect right away
  await revokeAllUserRefreshTokens(targetUserId)
  const updated = await updateUserAuthFields(targetUserId, {
    role: nextRole,
    incrementTokenVersion: true,
  })

  await logSecurityEvent({
    actorUserId,
    targetUserId,
    action: 'role_changed',
    details: { previousRole, nextRole },
    ipAddress,
  })

  return { ok: true, user: updated || undefined }
}

export { listUserActiveSessions }
