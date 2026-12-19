'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { X, Sparkles, Lock, UserPlus } from 'lucide-react'
import { Input } from '@/components/ui/Input'
import { PasswordInput, evaluateClientPasswordStrength } from '@/components/ui/PasswordInput'
import { Button } from '@/components/ui/ActionButton'
import { SocialLoginButton } from '@/components/ui/SocialLoginButton'
import { Toast } from '@/components/ui/Toast'
import { useAuth } from '@/context/AuthContext'

const DISMISS_STORAGE_KEY = 'rol_ems_welcome_auth_dismissed'

const EXCLUDED_PATHS = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/otp-verify',
  '/force-change-password',
  '/admin',
]

export function WelcomeAuthPopup() {
  const {
    user,
    loading,
    refreshAuth,
    authPopupOpen,
    authPopupMode,
    authPopupReason,
    openAuthPopup,
    closeAuthPopup,
    completePopupAuth,
  } = useAuth()
  const pathname = usePathname()
  const router = useRouter()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  // Auto-open on first visit if logged out
  useEffect(() => {
    if (loading || user) return
    if (!pathname || EXCLUDED_PATHS.some((p) => pathname.startsWith(p))) return

    try {
      if (sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1') {
        return
      }
    } catch {
      // ignore
    }

    const timer = setTimeout(() => {
      openAuthPopup('login')
    }, 350)
    return () => clearTimeout(timer)
  }, [loading, user, pathname, openAuthPopup])

  useEffect(() => {
    setErrorMsg(null)
    setSuccessMsg(null)
  }, [authPopupMode, authPopupOpen])

  useEffect(() => {
    if (!authPopupOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const handleClose = () => {
    try {
      sessionStorage.setItem(DISMISS_STORAGE_KEY, '1')
    } catch {
      // ignore
    }
    closeAuthPopup()
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    const identifier = email.trim()
      if (!identifier || !password) {
        setErrorMsg('Please enter your email or username and password.')
        return
      }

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
      const nextUser = await refreshAuth()
      try {
        sessionStorage.setItem(DISMISS_STORAGE_KEY, '1')
      } catch {}

      if (data.mustChangePassword || nextUser?.mustChangePassword) {
        closeAuthPopup()
        router.push('/force-change-password')
        return
      }

      if (!authPopupReason && (nextUser?.role === 'admin' || !isEmailLogin)) {
        closeAuthPopup()
        router.push('/admin/dashboard')
        return
      }

      if (!authPopupReason && nextUser?.role === 'creator') {
        closeAuthPopup()
        router.push('/creator')
        return
      }

      completePopupAuth()
    } catch {
      setErrorMsg('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    if (!displayName.trim()) {
      setErrorMsg('Display name is required.')
      return
    }
    if (!/^[a-z0-9_]{3,32}$/.test(username.trim().toLowerCase())) {
      setErrorMsg('Username must be 3–32 characters using letters, numbers, or underscores.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('Please enter a valid email address.')
      return
    }
    const strength = evaluateClientPasswordStrength(password)
    if (password.length < 8 || strength.score < 2) {
      setErrorMsg('Use a stronger password (at least 8 characters, avoid common passwords).')
      return
    }
    if (confirmPassword !== password) {
      setErrorMsg('Passwords do not match.')
      return
    }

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
      try {
        sessionStorage.setItem(DISMISS_STORAGE_KEY, '1')
      } catch {}
      setSuccessMsg('Account created! Welcome to ROL-EMS Resort.')
      setTimeout(() => {
        completePopupAuth()
      }, 600)
    } catch {
      setErrorMsg('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const startSocial = (provider: 'google' | 'facebook') => {
    const current =
      typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/home'
    window.location.href = `/api/auth/oauth/${provider}?next=${encodeURIComponent(current)}`
  }

  if (!authPopupOpen || user) return null

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 backdrop-blur-md p-4 overflow-y-auto animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Log In or Sign Up"
      onClick={handleClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md overflow-hidden rounded-2xl border border-white/55 bg-white/75 backdrop-blur-2xl p-6 sm:p-7 shadow-[0_28px_90px_rgba(0,0,0,0.32)] ring-1 ring-[#1E5336]/15 text-[#222222]"
      >
        {/* Top Accent Gradient Strip */}
        <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#1E5336] via-[#E1A728] to-[#1E5336]" />

        {/* Top-Right Close ("X") Button */}
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close login and sign up popup"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border border-[#222222]/15 bg-white/80 text-[#222222] shadow-xs hover:bg-[#1E5336] hover:text-white transition cursor-pointer"
        >
          <X size={16} />
        </button>

        {/* Header */}
        <div className="pr-9 pb-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E1A728]/40 bg-[#E1A728]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#8F6408]">
            <Sparkles size={11} /> ROL-EMS × REBAR
          </span>
          <h2 className="mt-2 font-serif text-2xl sm:text-3xl tracking-tight text-[#1E5336]">
            {authPopupReason
              ? 'Please log in to continue'
              : authPopupMode === 'login'
              ? 'Welcome Back'
              : 'Join the Club'}
          </h2>
          <p className="mt-1 text-xs leading-5 text-[#4B554B]">
            {authPopupReason
              ? `Log in or create a free account to ${authPopupReason}.`
              : authPopupMode === 'login'
              ? 'Sign in to reserve courts & cottages, or click X to browse freely.'
              : 'Create your free member account in seconds.'}
          </p>
        </div>

        {/* Sleek Segmented Pill Switcher */}
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#222222]/10 bg-black/5 p-1">
          <button
            type="button"
            onClick={() => openAuthPopup('login')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold uppercase tracking-[0.12em] transition cursor-pointer ${
              authPopupMode === 'login'
                ? 'bg-[#1E5336] text-[#FDFBF7] shadow-sm'
                : 'text-[#6B756B] hover:text-[#1E5336]'
            }`}
          >
            <Lock size={12} /> Log In
          </button>
          <button
            type="button"
            onClick={() => openAuthPopup('signup')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold uppercase tracking-[0.12em] transition cursor-pointer ${
              authPopupMode === 'signup'
                ? 'bg-[#1E5336] text-[#FDFBF7] shadow-sm'
                : 'text-[#6B756B] hover:text-[#1E5336]'
            }`}
          >
            <UserPlus size={12} /> Sign Up
          </button>
        </div>

        <div className="mt-4 space-y-3.5">
          {errorMsg && (
            <Toast variant="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
          )}
          {successMsg && <Toast variant="success" message={successMsg} />}

          <div className="grid grid-cols-2 gap-2">
            <SocialLoginButton provider="google" label="Google" onClick={() => startSocial('google')} />
            <SocialLoginButton provider="facebook" label="Facebook" onClick={() => startSocial('facebook')} />
          </div>

          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-[#222222]/15" />
            <span className="mx-2.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]">
              Or Continue with Email
            </span>
            <div className="flex-grow border-t border-[#222222]/15" />
          </div>

          {authPopupMode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-3" noValidate>
              <Input
                label="Email or Username"
                type="text"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com or username"
                className="bg-white/80 rounded-lg"
              />
              <PasswordInput
                label="Password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="bg-white/80 rounded-lg"
              />
              <div className="flex items-center justify-between text-[11px]">
                <Link
                  href="/otp-verify"
                  onClick={handleClose}
                  className="font-bold text-[#1E5336] hover:underline"
                >
                  Use Phone + OTP
                </Link>
                <Link
                  href="/forgot-password"
                  onClick={handleClose}
                  className="font-bold text-[#1E5336] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <Button type="submit" fullWidth loading={submitting} className="rounded-lg py-3">
                Log In
              </Button>
            </form>
          ) : (
            <form onSubmit={handleSignup} className="space-y-2.5" noValidate>
              <div className="grid grid-cols-2 gap-2.5">
                <Input
                  label="Display Name"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Juan Dela Cruz"
                  className="bg-white/80 rounded-lg"
                />
                <Input
                  label="Username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase())}
                  placeholder="juandelacruz"
                  className="bg-white/80 rounded-lg"
                />
              </div>
              <Input
                label="Email Address"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="juan@example.com"
                className="bg-white/80 rounded-lg"
              />
              <PasswordInput
                label="Password"
                required
                showStrengthMeter
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="bg-white/80 rounded-lg"
              />
              <PasswordInput
                label="Confirm Password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                className="bg-white/80 rounded-lg"
              />
              <Button type="submit" fullWidth loading={submitting} className="rounded-lg py-3">
                Create Free Account
              </Button>
            </form>
          )}

          <button
            type="button"
            onClick={handleClose}
            className="w-full pt-1 text-center text-[11px] font-bold uppercase tracking-[0.14em] text-[#6B756B] hover:text-[#1E5336] transition cursor-pointer"
          >
            Continue Browsing as Guest
          </button>
        </div>
      </div>
    </div>
  )
}
