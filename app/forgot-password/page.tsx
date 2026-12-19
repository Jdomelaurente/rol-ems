'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { AuthPageShell } from '@/components/auth/AuthPageShell'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/ActionButton'
import { Toast } from '@/components/ui/Toast'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setMessage(null)
    setDevResetUrl(null)

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('Please enter a valid email address.')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not process request.')
        return
      }
      setMessage(data.message)
      if (data.devResetUrl) setDevResetUrl(data.devResetUrl)
    } catch {
      setErrorMsg('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthPageShell
      eyebrow="Password Recovery"
      title="Forgot Your Password?"
      subtitle="Enter your account email and we'll send a single-use reset link valid for 30 minutes."
    >
      <div className="space-y-4">
        {errorMsg && <Toast variant="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />}
        {message && <Toast variant="success" message={message} />}
        {devResetUrl && (
          <div className="border border-[#1E5336]/20 bg-[#F3F0EC] p-3 text-xs space-y-1">
            <p className="font-bold text-[#1E5336]">Development Reset Link:</p>
            <Link href={devResetUrl} className="block break-all underline text-[#1E5336]">
              {devResetUrl}
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Input
            label="Account Email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />

          <Button type="submit" fullWidth loading={submitting} size="lg">
            Send Reset Link
          </Button>
        </form>

        <div className="border-t border-[#222222]/10 pt-4 text-center text-xs text-[#6B756B]">
          Remembered your password?{' '}
          <Link href="/login" className="font-bold text-[#1E5336] hover:underline">
            Back to Log In
          </Link>
        </div>
      </div>
    </AuthPageShell>
  )
}
