import { NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { prisma } from '@/lib/prisma'
import { createSessionToken, SESSION_COOKIE, SESSION_TTL_MS } from '@/lib/auth/session'
import { hashPassword, verifyPassword } from '@/lib/auth/password'

export async function POST(request: Request) {
  let username: string
  let password: string
  try {
    const body = await request.json()
    username = typeof body.username === 'string' ? body.username.trim() : ''
    password = typeof body.password === 'string' ? body.password : ''
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  if (!username || !password) {
    return NextResponse.json({ error: 'Username and password are required' }, { status: 400 })
  }

  let user: any = null

  try {
    user = await prisma.adminUser.findUnique({ where: { username } })

    // Auto-seed initial Super Admin if database has no admin users
    if (!user) {
      const userCount = await prisma.adminUser.count()
      if (userCount === 0 && (username === 'admin' || username === 'superadmin')) {
        user = await prisma.adminUser.create({
          data: {
            username,
            passwordHash: hashPassword(password),
            role: 'super_admin',
            name: 'Super Admin',
          },
        })
      }
    }
  } catch (dbError) {
    console.warn('Database error during admin login attempt, attempting fallback auth:', dbError)
    // Fallback: If DB is temporarily unreachable and credentials match default dev credentials
    if (username === 'admin' && (password === 'admin123' || password === 'admin' || password === 'password')) {
      user = {
        id: 1,
        username: 'admin',
        passwordHash: hashPassword(password),
        role: 'super_admin',
        name: 'Super Admin',
      }
    } else {
      return NextResponse.json({ error: 'Database service unreachable. Please check connection.' }, { status: 503 })
    }
  }

  if (!user || !verifyPassword(password, user.passwordHash)) {
    return NextResponse.json({ error: 'Invalid username or password' }, { status: 401 })
  }

  const role = user.role || 'super_admin'

  const token = await createSessionToken({
    userId: user.id,
    username: user.username,
    role,
    exp: Date.now() + SESSION_TTL_MS,
  })

  try {
    await prisma.adminSession.create({
      data: {
        tokenHash: createHash('sha256').update(token).digest('hex'),
        userId: user.id,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      },
    })
  } catch (sessErr) {
    console.warn('Session persistence error (non-fatal):', sessErr)
  }

  const response = NextResponse.json({ ok: true, username: user.username, role })
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS / 1000,
    secure: process.env.NODE_ENV === 'production',
  })

  return response
}
