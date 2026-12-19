import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { verifySessionToken, SESSION_COOKIE, hasPickleballStaffAccess } from '@/lib/auth/session'
import { ACCESS_TOKEN_COOKIE, verifyAccessToken, type AccessTokenPayload } from '@/lib/auth/jwt-edge'

function applySecurityHeaders(response: NextResponse, noStore = false): NextResponse {
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'SAMEORIGIN')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  if (process.env.NODE_ENV === 'production') {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }
  if (noStore) {
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate')
  }
  return response
}

async function resolveMiddlewareAuth(request: NextRequest): Promise<{
  authenticated: boolean
  role: 'admin' | 'creator' | 'user' | null
  mustChangePassword: boolean
  username?: string
}> {
  const accessCookie = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value
  if (accessCookie) {
    const jwt: AccessTokenPayload | null = await verifyAccessToken(accessCookie)
    if (jwt) {
      return {
        authenticated: true,
        role: jwt.role,
        mustChangePassword: Boolean(jwt.mustChangePassword),
        username: jwt.username,
      }
    }
  }

  const legacyCookie = request.cookies.get(SESSION_COOKIE)?.value
  if (legacyCookie) {
    const legacy = await verifySessionToken(legacyCookie)
    if (legacy) {
      return {
        authenticated: true,
        role: hasPickleballStaffAccess(legacy) ? 'admin' : 'user',
        mustChangePassword: false,
        username: legacy.username,
      }
    }
  }

  return { authenticated: false, role: null, mustChangePassword: false }
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl

  // Enforce HTTPS behind reverse proxies in production
  if (process.env.NODE_ENV === 'production') {
    const proto = request.headers.get('x-forwarded-proto')
    const host = request.headers.get('host') || ''
    if (proto === 'http' && !host.startsWith('localhost') && !host.startsWith('127.0.0.1')) {
      const httpsUrl = request.nextUrl.clone()
      httpsUrl.protocol = 'https:'
      return NextResponse.redirect(httpsUrl, 301)
    }
  }

  // Allow public auth endpoints and static assets directly
  if (
    pathname === '/admin/login' ||
    pathname.startsWith('/admin/login/') ||
    pathname === '/api/admin/login' ||
    pathname.startsWith('/api/auth/') ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/static') ||
    pathname.startsWith('/uploads') ||
    pathname.includes('.')
  ) {
    return applySecurityHeaders(NextResponse.next())
  }

  const auth = await resolveMiddlewareAuth(request)

  // Block protected APIs when mustChangePassword is pending (except change-password/logout)
  if (
    auth.authenticated &&
    auth.mustChangePassword &&
    (pathname.startsWith('/api/admin') ||
      pathname.startsWith('/api/creator') ||
      pathname.startsWith('/api/profile') ||
      pathname.startsWith('/api/account') ||
      pathname === '/api/bookings/my')
  ) {
    return applySecurityHeaders(
      NextResponse.json(
        { error: 'Password change required before continuing.', code: 'MUST_CHANGE_PASSWORD' },
        { status: 403 }
      ),
      true
    )
  }

  // 1. Protect Admin APIs (/api/admin/*): 401 if not logged in, 403 if role !== 'admin'
  if (pathname.startsWith('/api/admin')) {
    if (!auth.authenticated) {
      return applySecurityHeaders(
        NextResponse.json({ error: 'Authentication required. Please log in.' }, { status: 401 }),
        true
      )
    }
    if (auth.role !== 'admin') {
      return applySecurityHeaders(
        NextResponse.json({ error: 'Access denied. Admin role required.' }, { status: 403 }),
        true
      )
    }
    return applySecurityHeaders(NextResponse.next(), true)
  }

  // 2. Protect Creator APIs (/api/creator/*): 401 if not logged in, 403 if role === 'user'
  // Exception: /api/creator/apply is open to any signed-in user wishing to apply for Creator role
  if (pathname.startsWith('/api/creator')) {
    if (!auth.authenticated) {
      return applySecurityHeaders(
        NextResponse.json({ error: 'Authentication required. Please log in.' }, { status: 401 }),
        true
      )
    }
    if (pathname !== '/api/creator/apply' && auth.role !== 'creator' && auth.role !== 'admin') {
      return applySecurityHeaders(
        NextResponse.json({ error: 'Access denied. Creator or Admin role required.' }, { status: 403 }),
        true
      )
    }
    return applySecurityHeaders(NextResponse.next(), true)
  }

  // 3. Protect Authenticated User APIs (/api/profile/*, /api/account/*, /api/bookings/my)
  if (pathname.startsWith('/api/profile') || pathname.startsWith('/api/account') || pathname === '/api/bookings/my') {
    if (!auth.authenticated) {
      return applySecurityHeaders(
        NextResponse.json({ error: 'Authentication required. Please log in.' }, { status: 401 }),
        true
      )
    }
    return applySecurityHeaders(NextResponse.next(), true)
  }

  // Force password change redirect on protected UI pages
  if (
    auth.authenticated &&
    auth.mustChangePassword &&
    (pathname.startsWith('/admin') ||
      pathname.startsWith('/creator') ||
      pathname.startsWith('/profile') ||
      pathname.startsWith('/my-bookings'))
  ) {
    const forceUrl = new URL('/force-change-password', request.url)
    forceUrl.searchParams.set('next', pathname + search)
    return applySecurityHeaders(NextResponse.redirect(forceUrl))
  }

  // 4. Protect Admin Pages (/admin/*)
  if (pathname.startsWith('/admin')) {
    if (!auth.authenticated) {
      const loginUrl = new URL('/admin/login', request.url)
      loginUrl.searchParams.set('next', pathname + search)
      return applySecurityHeaders(NextResponse.redirect(loginUrl))
    }
    if (auth.role !== 'admin') {
      const deniedUrl = new URL('/home?error=forbidden', request.url)
      return applySecurityHeaders(NextResponse.redirect(deniedUrl))
    }

    const requestHeaders = new Headers(request.headers)
    requestHeaders.set('x-admin-user', auth.username || 'admin')
    requestHeaders.set('x-admin-role', auth.role)
    return applySecurityHeaders(NextResponse.next({ request: { headers: requestHeaders } }))
  }

  // 5. Protect Creator Dashboard (/creator/*)
  if (pathname.startsWith('/creator')) {
    if (!auth.authenticated) {
      const loginUrl = new URL('/login', request.url)
      loginUrl.searchParams.set('next', pathname + search)
      return applySecurityHeaders(NextResponse.redirect(loginUrl))
    }
    if (auth.role !== 'creator' && auth.role !== 'admin') {
      return applySecurityHeaders(NextResponse.redirect(new URL('/home?error=forbidden', request.url)))
    }
    return applySecurityHeaders(NextResponse.next())
  }

  // 6. Protect Profile Settings & My Bookings (/profile/*, /my-bookings)
  if (pathname.startsWith('/profile') || pathname.startsWith('/my-bookings')) {
    if (!auth.authenticated) {
      const loginUrl = new URL('/login', request.url)
      loginUrl.searchParams.set('next', pathname + search)
      return applySecurityHeaders(NextResponse.redirect(loginUrl))
    }
    return applySecurityHeaders(NextResponse.next())
  }

  // 7. Block ordinary users from direct URL access to Roulette
  if (pathname === '/pickleball/roulette' || pathname.startsWith('/pickleball/roulette/')) {
    if (auth.authenticated && auth.role === 'admin') {
      return applySecurityHeaders(NextResponse.redirect(new URL('/admin/roulette', request.url)))
    }
    return applySecurityHeaders(NextResponse.redirect(new URL('/pickleball/tournaments', request.url)))
  }

  return applySecurityHeaders(NextResponse.next())
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/api/admin/:path*',
    '/creator/:path*',
    '/api/creator/:path*',
    '/profile/:path*',
    '/api/profile/:path*',
    '/api/account/:path*',
    '/my-bookings',
    '/my-bookings/:path*',
    '/api/bookings/my',
    '/pickleball/roulette',
    '/pickleball/roulette/:path*',
  ],
}
