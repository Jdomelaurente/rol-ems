import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { sanitizePublicUser } from '@/lib/auth/db'
import { getAuthenticatedUserFromCookies } from '@/lib/auth/auth-service'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'
import { REFRESH_TOKEN_COOKIE } from '@/lib/auth/tokens'

export async function GET() {
  const user = await getAuthenticatedUserFromCookies()
  if (user) {
    return NextResponse.json({
      authenticated: true,
      user: sanitizePublicUser(user),
    })
  }

  // Fallback check for legacy admin/staff session cookie (/api/admin/login)
  const adminSession = await getSession()
  if (adminSession && hasPickleballStaffAccess(adminSession)) {
    return NextResponse.json({
      authenticated: true,
      user: {
        id: `legacy_admin_${adminSession.userId}`,
        email: null,
        emailVerified: true,
        phone: null,
        phoneVerified: false,
        role: 'admin',
        status: 'active',
        mustChangePassword: false,
        twoFactorEnabled: false,
        twoFactorMethod: null,
        username: adminSession.username,
        displayName:
          adminSession.username === 'admin'
            ? 'Super Admin'
            : `Admin (${adminSession.username})`,
        avatarUrl: null,
        coverBannerUrl: null,
        bio: null,
        activeTitle: {
          id: 'title-founder',
          slug: 'founder',
          name: 'Founder',
          color: '#E1A728',
          icon: '👑',
          rarity: 'Legendary',
        },
        titles: [],
        providers: ['admin'],
        hasPassword: true,
        isLegacyAdmin: true,
      },
    })
  }

  const cookieStore = await cookies()
  const canRefresh = Boolean(cookieStore.get(REFRESH_TOKEN_COOKIE)?.value)
  return NextResponse.json(
    { authenticated: false, user: null, canRefresh },
    { status: 401 }
  )
}
