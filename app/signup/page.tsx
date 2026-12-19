'use client'

import React, { Suspense, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AuthPageShell } from '@/components/auth/AuthPageShell'
import { Input } from '@/components/ui/Input'
import { PasswordInput, evaluateClientPasswordStrength } from '@/components/ui/PasswordInput'
import { Button } from '@/components/ui/ActionButton'
import { SocialLoginButton } from '@/components/ui/SocialLoginButton'
import { Toast } from '@/components/ui/Toast'
import { useAuth } from '@/context/AuthContext'

function getSafeNextUrl(rawNext: string | null, action: string | null): string {
  const base = rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/home'
  if (!action) return base
  const sep = base.includes('?') ? '&' : '?'
  return `${base}${sep}resumeAction=${encodeURIComponent(action)}`
}

function SignupContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { refreshAuth } = useAuth()

  const nextRaw = searchParams.get('next')
  const actionParam = searchParams.get('action')

  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [devVerifyLink, setDevVerifyLink] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    const errs: Record<string, string> = {}

    if (!displayName.trim()) errs.displayName = 'Display name is required.'
    if (!/^[a-z0-9_]{3,32}$/.test(username.trim().toLowerCase())) {
      errs.username = 'Username must be 3–32 characters (letters, numbers, underscores).'
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = 'Please enter a valid email address.'
    }
    const strength = evaluateClientPasswordStrength(password)
    if (password.length < 8 || strength.score < 2) {
      errs.password = 'Use at least 8 characters and avoid common/weak passwords.'
    }
    if (confirmPassword !== password) {
      errs.confirmPassword = 'Passwords do not match.'
    }

    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) return

    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: displayName.trim(),
          username: username.trim().toLowerCase(),
          email: email.trim().toLowerCase(),
          password,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not create account.')
        return
      }

      await refreshAuth()
      if (data.devVerificationUrl) {
        setDevVerifyLink(data.devVerificationUrl)
        return
      }

      router.push(getSafeNextUrl(nextRaw, actionParam))
    } catch {
      setErrorMsg('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const startSocialLogin = (provider: 'google' | 'facebook') => {
    const dest = getSafeNextUrl(nextRaw, actionParam)
    window.location.href = `/api/auth/oauth/${provider}?next=${encodeURIComponent(dest)}`
  }

  return (
    <AuthPageShell
      eyebrow="Create Member Account"
      title="Join ROL-EMS Resort"
      subtitle="Create your account to book cottages, pickleball/badminton courts, and pro shop orders."
    >
      {devVerifyLink ? (
        <div className="space-y-4">
          <Toast
            variant="success"
            message="Account created! Verify your email address to activate all security features."
          />
          <div className="border border-[#1E5336]/20 bg-[#F3F0EC] p-3 text-xs space-y-2">
            <p className="font-bold text-[#1E5336]">Development Verification Link:</p>
            <a href={devVerifyLink} className="block break-all underline text-[#1E5336]">
              {devVerifyLink}
            </a>
          </div>
          <Button
            type="button"
            fullWidth
            onClick={() => router.push(getSafeNextUrl(nextRaw, actionParam))}
          >
            Continue to Site
          </Button>
        </div>
      ) : (
        <div className="space-y-5">
          {errorMsg && (
            <Toast variant="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <SocialLoginButton provider="google" onClick={() => startSocialLogin('google')} />
            <SocialLoginButton provider="facebook" onClick={() => startSocialLogin('facebook')} />
          </div>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[#222222]/15" />
            <span className="mx-3 shrink text-[10px] font-bold uppercase tracking-[0.18em] text-[#6B756B]">
              Or Sign Up With Email
            </span>
            <div className="flex-grow border-t border-[#222222]/15" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Display Name"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Juan Dela Cruz"
                error={fieldErrors.displayName}
              />
              <Input
                label="Username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase())}
                placeholder="juandelacruz"
                error={fieldErrors.username}
              />
            </div>

            <Input
              label="Email Address"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="juan@example.com"
              error={fieldErrors.email}
            />

            <PasswordInput
              label="Password"
              required
              autoComplete="new-password"
              showStrengthMeter
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              error={fieldErrors.password}
            />

            <PasswordInput
              label="Confirm Password"
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
              error={fieldErrors.confirmPassword}
            />

            <Button type="submit" fullWidth loading={submitting} size="lg">
              Create Account
            </Button>
          </form>

          <div className="border-t border-[#222222]/10 pt-4 text-center text-xs text-[#6B756B]">
            Already have an account?{' '}
            <Link
              href={`/login${nextRaw ? `?next=${encodeURIComponent(nextRaw)}${actionParam ? `&action=${encodeURIComponent(actionParam)}` : ''}` : ''}`}
              className="font-bold text-[#1E5336] hover:underline"
            >
              Log in
            </Link>
          </div>
        </div>
      )}
    </AuthPageShell>
  )
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F3F0EC] pt-32 text-center text-xs text-[#6B756B]">Loading sign up...</div>}>
      <SignupContent />
    </Suspense>
  )
}
