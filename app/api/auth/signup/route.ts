import { NextResponse } from 'next/server'
import {
  createResetOrVerifyToken,
  createUserAccount,
  findUserByEmail,
  findUserByUsername,
  sanitizePublicUser,
} from '@/lib/auth/db'
import { hashUserPassword, validatePasswordStrength } from '@/lib/auth/password'
import { generateOpaqueToken, hashOpaqueToken } from '@/lib/auth/tokens'
import { isValidOrigin, issueSessionForUser } from '@/lib/auth/auth-service'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'
import { getSiteBaseUrl, sendTransactionalEmail } from '@/lib/auth/mailer'

function sanitizeInput(val: unknown, maxLen = 120): string {
  if (typeof val !== 'string') return ''
  return val.replace(/<[^>]*>/g, '').trim().slice(0, maxLen)
}

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const email = sanitizeInput(body.email, 255).toLowerCase()
  const password = typeof body.password === 'string' ? body.password : ''
  const rawUsername = sanitizeInput(body.username, 60).toLowerCase()
  const displayName = sanitizeInput(body.displayName || body.name, 100)
  const meta = extractRequestMeta(request)

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 })
  }

  const username = rawUsername || email.split('@')[0].replace(/[^a-z0-9_]/g, '_').slice(0, 30)
  if (!/^[a-z0-9_]{3,32}$/.test(username)) {
    return NextResponse.json(
      { error: 'Username must be 3–32 characters using letters, numbers, or underscores.' },
      { status: 400 }
    )
  }

  const strength = validatePasswordStrength(password, [email.split('@')[0], username])
  if (!strength.valid) {
    return NextResponse.json({ error: strength.errors[0], passwordErrors: strength.errors }, { status: 400 })
  }

  const [existingEmail, existingUsername] = await Promise.all([
    findUserByEmail(email),
    findUserByUsername(username),
  ])

  if (existingEmail) {
    return NextResponse.json(
      { error: 'An account with this email already exists. Please log in instead.' },
      { status: 409 }
    )
  }
  if (existingUsername) {
    return NextResponse.json(
      { error: 'That username is already taken. Please choose another.' },
      { status: 409 }
    )
  }

  const passwordHash = await hashUserPassword(password)
  const user = await createUserAccount({
    email,
    passwordHash,
    role: 'user',
    username,
    displayName: displayName || username,
    provider: {
      provider: 'email',
      providerUserId: email,
      email,
    },
    startingTitleSlug: 'member',
  })

  // Generate 24-hour single-use email verification token
  const rawVerifyToken = generateOpaqueToken(32)
  await createResetOrVerifyToken({
    userId: user.id,
    tokenHash: hashOpaqueToken(rawVerifyToken),
    purpose: 'email_verify',
    targetEmail: email,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  })

  const verifyUrl = `${getSiteBaseUrl(request)}/api/auth/verify-email?token=${encodeURIComponent(rawVerifyToken)}`
  const mailResult = await sendTransactionalEmail({
    to: email,
    subject: 'Verify your ROL-EMS Resort account',
    html: `<p>Welcome, ${user.profile?.displayName || username}!</p><p>Click below to verify your email address:</p><p><a href="${verifyUrl}">${verifyUrl}</a></p>`,
    text: `Verify your ROL-EMS Resort account: ${verifyUrl}`,
  })

  await logSecurityEvent({
    actorUserId: user.id,
    targetUserId: user.id,
    action: 'user_signed_up',
    details: { method: 'email', role: 'user' },
    ipAddress: meta.ipAddress,
  })

  const response = NextResponse.json(
    {
      ok: true,
      user: sanitizePublicUser(user),
      emailVerificationSent: true,
      ...(process.env.NODE_ENV !== 'production' && mailResult.mode === 'console'
        ? { devVerificationUrl: verifyUrl }
        : {}),
    },
    { status: 201 }
  )

  await issueSessionForUser(response, user, meta)
  return response
}
