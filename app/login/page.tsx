'use client'

import React, { Suspense, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AuthPageShell } from '@/components/auth/AuthPageShell'
import { Tabs } from '@/components/ui/Tabs'
import { Input } from '@/components/ui/Input'
import { PasswordInput } from '@/components/ui/PasswordInput'
import { PhoneInput, toE164 } from '@/components/ui/PhoneInput'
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

function LoginContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { refreshAuth } = useAuth()

  const nextRaw = searchParams.get('next')
  const actionParam = searchParams.get('action')
  const resetSuccess = searchParams.get('reset') === '1'
  const oauthError = searchParams.get('error')
  const linkPending = searchParams.get('linkPending') === '1'
  const linkProvider = searchParams.get('provider') || 'social'
  const linkEmail = searchParams.get('email') || ''

  const [methodTab, setMethodTab] = useState<'email' | 'phone'>('email')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [linkPassword, setLinkPassword] = useState('')
  const [countryCode, setCountryCode] = useState('+63')
  const [phoneDigits, setPhoneDigits] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(
    oauthError ? decodeURIComponent(oauthError) : null
  )
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string; phone?: string }>({})

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    const identifier = email.trim()
    const errs: typeof fieldErrors = {}
    if (!identifier) {
      errs.email = 'Please enter your email address or username.'
    } else if (identifier.includes('@') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
      errs.email = 'Please enter a valid email address.'
    }
    if (!password) {
      errs.password = 'Password is required.'
    }
    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) return

    setSubmitting(true)
    try {
      const isEmailLogin = identifier.includes('@')
      const res = await fetch(isEmailLogin ? '/api/auth/login' : '/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEmailLogin
            ? { email: identifier.toLowerCase(), password }
            : { username: identifier.toLowerCase(), password }
        ),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErrorMsg(data.error || 'Invalid credentials.')
        return
      }

      const loggedUser = await refreshAuth()
      const destination = getSafeNextUrl(nextRaw, actionParam)

      if (data.mustChangePassword || loggedUser?.mustChangePassword) {
        router.push(`/force-change-password?next=${encodeURIComponent(destination)}`)
        return
      }

      if (!nextRaw) {
        if (loggedUser?.role === 'admin' || !isEmailLogin) {
          router.push('/admin/dashboard')
          return
        }
        if (loggedUser?.role === 'creator') {
          router.push('/creator')
          return
        }
      }

      router.push(destination)
    } catch {
      setErrorMsg('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const handlePhoneContinue = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    const e164 = toE164(countryCode, phoneDigits)
    if (!e164 || e164.length < 10) {
      setFieldErrors({ phone: 'Enter a valid mobile number.' })
      return
    }
    setFieldErrors({})
    const sp = new URLSearchParams()
    sp.set('phone', e164)
    sp.set('purpose', 'login')
    sp.set('autoSend', '1')
    if (nextRaw) sp.set('next', nextRaw)
    if (actionParam) sp.set('action', actionParam)
    router.push(`/otp-verify?${sp.toString()}`)
  }

  const startSocialLogin = (provider: 'google' | 'facebook') => {
    const dest = getSafeNextUrl(nextRaw, actionParam)
    window.location.href = `/api/auth/oauth/${provider}?next=${encodeURIComponent(dest)}`
  }

  const handleConfirmLink = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    if (!linkPassword) {
      setFieldErrors({ password: 'Enter your current password to confirm account ownership.' })
      return
    }
    setFieldErrors({})
    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/oauth/confirm-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: linkPassword }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not verify ownership of the existing account.')
        return
      }
      const loggedUser = await refreshAuth()
      const destination = data.redirectTo || getSafeNextUrl(nextRaw, actionParam)
      if (loggedUser?.mustChangePassword) {
        router.push(`/force-change-password?next=${encodeURIComponent(destination)}`)
        return
      }
      router.push(destination)
    } catch {
      setErrorMsg('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const providerLabel =
    linkProvider === 'google'
      ? 'Google'
      : linkProvider === 'facebook'
      ? 'Facebook'
      : 'Social Provider'

  return (
    <AuthPageShell
      eyebrow="ROL-EMS × REBAR Member Access"
      title={linkPending ? `Confirm ${providerLabel} Link` : 'Welcome Back'}
      subtitle={
        linkPending
          ? 'An existing account already uses this email. Verify ownership with your password to link and sign in.'
          : 'Sign in to book courts, reserve cottages, track orders, and manage your profile.'
      }
    >
      <div className="space-y-5">
        {resetSuccess && (
          <Toast
            variant="success"
            message="Password reset successfully. Log in with your new password."
          />
        )}
        {errorMsg && (
          <Toast variant="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
        )}

        {linkPending ? (
          <form onSubmit={handleConfirmLink} className="space-y-4" noValidate>
            <Toast
              variant="info"
              message={`Verify your password${linkEmail ? ` for ${linkEmail}` : ''} to link your ${providerLabel} account safely without creating a duplicate account.`}
            />

            <PasswordInput
              label="Account Password"
              required
              autoComplete="current-password"
              value={linkPassword}
              onChange={(e) => setLinkPassword(e.target.value)}
              placeholder="Enter your existing account password"
              error={fieldErrors.password}
            />

            <Button type="submit" fullWidth loading={submitting} size="lg">
              Verify Password &amp; Link {providerLabel}
            </Button>

            <div className="text-center">
              <Link
                href="/login"
                className="text-xs font-bold text-[#6B756B] hover:text-[#1E5336] hover:underline"
              >
                Cancel and use another sign-in method
              </Link>
            </div>
          </form>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <SocialLoginButton provider="google" onClick={() => startSocialLogin('google')} />
              <SocialLoginButton provider="facebook" onClick={() => startSocialLogin('facebook')} />
            </div>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-[#222222]/15" />
              <span className="mx-3 shrink text-[10px] font-bold uppercase tracking-[0.18em] text-[#6B756B]">
                Or Sign In With
              </span>
              <div className="flex-grow border-t border-[#222222]/15" />
            </div>

            <Tabs
              tabs={[
                { id: 'email', label: 'Email & Password' },
                { id: 'phone', label: 'Phone + OTP' },
              ]}
              activeTab={methodTab}
              onChange={(id) => {
                setMethodTab(id as 'email' | 'phone')
                setErrorMsg(null)
                setFieldErrors({})
              }}
            />

            {methodTab === 'email' ? (
              <form onSubmit={handleEmailLogin} className="space-y-4" noValidate>
                <Input
                  label="Email or Username"
                  type="text"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com or username"
                  error={fieldErrors.email}
                />

                <PasswordInput
                  label="Password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  error={fieldErrors.password}
                />

                <div className="flex items-center justify-end text-xs">
                  <Link
                    href="/forgot-password"
                    className="font-bold text-[#1E5336] hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>

                <Button type="submit" fullWidth loading={submitting} size="lg">
                  Log In
                </Button>
              </form>
            ) : (
              <form onSubmit={handlePhoneContinue} className="space-y-4" noValidate>
                <PhoneInput
                  label="Mobile Number"
                  required
                  countryCode={countryCode}
                  onCountryCodeChange={setCountryCode}
                  value={phoneDigits}
                  onChange={setPhoneDigits}
                  error={fieldErrors.phone}
                  helperText="We'll send a 6-digit one-time verification code via SMS."
                />

                <Button type="submit" fullWidth size="lg">
                  Continue with SMS Code
                </Button>
              </form>
            )}
          </>
        )}

        <div className="border-t border-[#222222]/10 pt-4 text-center text-xs text-[#6B756B]">
          New to ROL-EMS Resort?{' '}
          <Link
            href={`/signup${nextRaw ? `?next=${encodeURIComponent(nextRaw)}${actionParam ? `&action=${encodeURIComponent(actionParam)}` : ''}` : ''}`}
            className="font-bold text-[#1E5336] hover:underline"
          >
            Create an account
          </Link>
        </div>
      </div>
    </AuthPageShell>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F3F0EC] pt-32 text-center text-xs text-[#6B756B]">Loading login...</div>}>
      <LoginContent />
    </Suspense>
  )
}
