import { NextResponse } from 'next/server'
import { findUserByEmail, sanitizePublicUser } from '@/lib/auth/db'
import { dummyPasswordVerify, verifyUserPassword } from '@/lib/auth/password'
import { isValidOrigin, issueSessionForUser } from '@/lib/auth/auth-service'
import { checkLoginRateLimit, recordLoginAttempt } from '@/lib/auth/rate-limit'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const meta = extractRequestMeta(request)

  if (!email || !password) {
    return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 })
  }

  const rateCheck = await checkLoginRateLimit(email, meta.ipAddress)
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        error: `Too many failed login attempts. Please try again in ${rateCheck.retryAfterSeconds} seconds.`,
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rateCheck.retryAfterSeconds) },
      }
    )
  }

  const user = await findUserByEmail(email)
  if (!user || !user.passwordHash) {
    // Constant-time defense against timing enumeration
    await dummyPasswordVerify(password)
    await recordLoginAttempt({
      identifier: email,
      method: 'password',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      success: false,
      failureReason: 'invalid_credentials',
    })
    await logSecurityEvent({
      action: 'login_failed',
      details: { method: 'password', reason: 'invalid_credentials' },
      ipAddress: meta.ipAddress,
    })
    return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 })
  }

  const valid = await verifyUserPassword(password, user.passwordHash)
  if (!valid) {
    await recordLoginAttempt({
      userId: user.id,
      identifier: email,
      method: 'password',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      success: false,
      failureReason: 'invalid_credentials',
    })
    await logSecurityEvent({
      actorUserId: user.id,
      targetUserId: user.id,
      action: 'login_failed',
      details: { method: 'password', reason: 'wrong_password' },
      ipAddress: meta.ipAddress,
    })
    return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 })
  }

  if (user.status === 'suspended') {
    await logSecurityEvent({
      actorUserId: user.id,
      targetUserId: user.id,
      action: 'login_blocked_suspended',
      ipAddress: meta.ipAddress,
    })
    return NextResponse.json(
      { error: 'This account has been suspended. Please contact support.' },
      { status: 403 }
    )
  }

  if (user.status === 'deleted' || user.deletedAt) {
    return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 })
  }

  await recordLoginAttempt({
    userId: user.id,
    identifier: email,
    method: 'password',
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    success: true,
  })
  await logSecurityEvent({
    actorUserId: user.id,
    targetUserId: user.id,
    action: 'login_succeeded',
    details: { method: 'password', role: user.role },
    ipAddress: meta.ipAddress,
  })

  const response = NextResponse.json({
    ok: true,
    user: sanitizePublicUser(user),
    mustChangePassword: user.mustChangePassword,
  })

  await issueSessionForUser(response, user, meta)
  return response
}
