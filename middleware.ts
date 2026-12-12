import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { verifySessionToken, SESSION_COOKIE, isOwnerOrSuperAdmin, hasPickleballStaffAccess } from '@/lib/auth/session'

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl

  // 1. Allow login routes and public assets
  if (
    pathname === '/admin/login' ||
    pathname.startsWith('/admin/login/') ||
    pathname === '/api/admin/login' ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/static') ||
    pathname.startsWith('/uploads') ||
    pathname.includes('.')
  ) {
    return NextResponse.next()
  }

  // 2. Protect Admin Frontend Pages (/admin/*)
  if (pathname.startsWith('/admin')) {
    const sessionCookie = request.cookies.get(SESSION_COOKIE)?.value
    if (!sessionCookie) {
      const loginUrl = new URL('/admin/login', request.url)
      loginUrl.searchParams.set('next', pathname + search)
      return NextResponse.redirect(loginUrl)
    }

    const session = await verifySessionToken(sessionCookie)
    if (!session) {
      const loginUrl = new URL('/admin/login', request.url)
      loginUrl.searchParams.set('next', pathname + search)
      const response = NextResponse.redirect(loginUrl)
      response.cookies.delete(SESSION_COOKIE)
      return response
    }

    // Role verification: must have authorized staff / admin / owner access
    if (!hasPickleballStaffAccess(session)) {
      const deniedUrl = new URL('/pickleball/tournament/queue', request.url)
      deniedUrl.searchParams.set('denied', 'owner_only')
      return NextResponse.redirect(deniedUrl)
    }

    // Pass authenticated user info in headers for server components
    const requestHeaders = new Headers(request.headers)
    requestHeaders.set('x-admin-user', session.username)
    requestHeaders.set('x-admin-role', session.role || 'super_admin')

    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    })
  }

  // 3. Protect Admin API Routes (/api/admin/*)
  if (pathname.startsWith('/api/admin')) {
    const sessionCookie = request.cookies.get(SESSION_COOKIE)?.value
    if (!sessionCookie) {
      return NextResponse.json({ error: 'Authentication required. Admin access denied.' }, { status: 401 })
    }

    const session = await verifySessionToken(sessionCookie)
    if (!session) {
      return NextResponse.json({ error: 'Invalid or expired session. Please log in again.' }, { status: 401 })
    }

    if (!hasPickleballStaffAccess(session)) {
      return NextResponse.json({ error: 'Access denied. Owner or admin role required.' }, { status: 403 })
    }

    return NextResponse.next()
  }

  // Block ordinary users from direct URL access to Roulette; Admins go to /admin/roulette
  if (pathname === '/pickleball/roulette' || pathname.startsWith('/pickleball/roulette/')) {
    const sessionCookie = request.cookies.get(SESSION_COOKIE)?.value
    const session = sessionCookie ? await verifySessionToken(sessionCookie) : null
    if (session && hasPickleballStaffAccess(session)) {
      return NextResponse.redirect(new URL('/admin/roulette', request.url))
    }
    return NextResponse.redirect(new URL('/pickleball/tournaments', request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*', '/pickleball/roulette', '/pickleball/roulette/:path*'],
}
