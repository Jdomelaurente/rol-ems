import argon2 from 'argon2'
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

const COMMON_BREACHED_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password1',
  'password12',
  'password123',
  'p@ssword',
  'p@ssword1',
  'qwerty123',
  'qwertyuiop',
  'letmein123',
  'admin123',
  'administrator',
  'welcome123',
  'iloveyou',
  'sunshine1',
  'princess1',
  'football1',
  'monkey123',
  'dragon123',
  'baseball1',
  'abc12345',
  '11111111',
  '00000000',
  '87654321',
  'passw0rd',
  'Passw0rd!',
  'changeme',
  'changeme123',
])

function getPasswordPepper(): string {
  const pepper = process.env.PASSWORD_PEPPER
  if (pepper && pepper.length >= 16) return pepper
  if (process.env.NODE_ENV === 'production' && !pepper) {
    console.warn('SECURITY NOTICE: PASSWORD_PEPPER env var is not set; using fallback.')
  }
  return pepper || process.env.SESSION_SECRET || 'rol-ems-local-dev-pepper-key'
}

function pepperInput(plainPassword: string): string {
  return createHmac('sha256', getPasswordPepper())
    .update(plainPassword, 'utf8')
    .digest('base64')
}

export async function hashUserPassword(plainPassword: string): Promise<string> {
  const salt = randomBytes(16)
  const peppered = pepperInput(plainPassword)
  return argon2.hash(peppered, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
    salt,
  })
}

export async function verifyUserPassword(plainPassword: string, storedHash: string | null | undefined): Promise<boolean> {
  if (!plainPassword || !storedHash) return false

  // Support Argon2id PHC hashes
  if (storedHash.startsWith('$argon2')) {
    try {
      const peppered = pepperInput(plainPassword)
      return await argon2.verify(storedHash, peppered)
    } catch {
      return false
    }
  }

  // Backward compatibility for legacy scrypt salt:hash from AdminUser
  const [salt, expectedHex] = storedHash.split(':')
  if (!salt || !expectedHex) return false
  try {
    const actual = scryptSync(plainPassword, salt, 64)
    const expected = Buffer.from(expectedHex, 'hex')
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

let cachedDummyHash: string | null = null
export async function dummyPasswordVerify(plainPassword: string): Promise<void> {
  if (!cachedDummyHash) {
    cachedDummyHash = await hashUserPassword('Dummy-Constant-Time-Guard-Value!99')
  }
  await verifyUserPassword(plainPassword, cachedDummyHash)
}

export type PasswordStrengthResult = {
  valid: boolean
  score: 0 | 1 | 2 | 3 | 4
  label: 'Weak' | 'Fair' | 'Good' | 'Strong'
  errors: string[]
}

export function validatePasswordStrength(password: string, contextHints: string[] = []): PasswordStrengthResult {
  const errors: string[] = []
  const value = typeof password === 'string' ? password : ''

  if (value.length < 8) {
    errors.push('Password must be at least 8 characters long.')
  }
  if (value.length > 128) {
    errors.push('Password must be 128 characters or fewer.')
  }

  const normalized = value.toLowerCase().trim()
  if (COMMON_BREACHED_PASSWORDS.has(normalized)) {
    errors.push('This password is too common or appears in public data breaches. Choose a stronger password.')
  }

  if (/^(.)\1+$/.test(value)) {
    errors.push('Password cannot consist of a single repeated character.')
  }

  for (const hint of contextHints) {
    const clean = (hint || '').toLowerCase().trim()
    if (clean.length >= 4 && normalized.includes(clean)) {
      errors.push('Password should not contain your email or username.')
      break
    }
  }

  let score = 0
  if (value.length >= 8) score++
  if (value.length >= 12) score++
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++
  if (/\d/.test(value) && /[^a-zA-Z0-9]/.test(value)) score++

  if (errors.length > 0) {
    score = Math.min(score, 1)
  }

  const clampedScore = Math.max(0, Math.min(4, score)) as 0 | 1 | 2 | 3 | 4
  const label: PasswordStrengthResult['label'] =
    clampedScore <= 1 ? 'Weak' : clampedScore === 2 ? 'Fair' : clampedScore === 3 ? 'Good' : 'Strong'

  return {
    valid: errors.length === 0,
    score: clampedScore,
    label,
    errors,
  }
}

// Keep existing exports so legacy AdminUser endpoints compile without regression
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHash] = stored.split(':')
  if (!salt || !expectedHash) return false
  const actual = scryptSync(password, salt, 64)
  const expected = Buffer.from(expectedHash, 'hex')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}
