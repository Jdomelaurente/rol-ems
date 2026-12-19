'use client'

import React, { Suspense, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AuthPageShell } from '@/components/auth/AuthPageShell'
import { PasswordInput, evaluateClientPasswordStrength } from '@/components/ui/PasswordInput'
import { Button } from '@/components/ui/ActionButton'
import { Toast } from '@/components/ui/Toast'

function ResetPasswordContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token') || ''

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    const errs: Record<string, string> = {}

    if (!token) {
      setErrorMsg('Missing password reset token. Please request a new reset link.')
      return
    }
    const strength = evaluateClientPasswordStrength(newPassword)
    if (newPassword.length < 8 || strength.score < 2) {
      errs.newPassword = 'Use at least 8 characters and avoid weak or breached passwords.'
    }
    if (confirmPassword !== newPassword) {
      errs.confirmPassword = 'Passwords do not match.'
    }
    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) return

    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not reset password.')
        return
      }
      router.push('/login?reset=1')
    } catch {
      setErrorMsg('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthPageShell
      eyebrow="Set New Password"
      title="Reset Password"
      subtitle="Choose a strong new password. All existing device sessions will be logged out."
    >
      <div className="space-y-4">
        {errorMsg && <Toast variant="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <PasswordInput
            label="New Password"
            required
            showStrengthMeter
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            error={fieldErrors.newPassword}
          />
          <PasswordInput
            label="Confirm New Password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={fieldErrors.confirmPassword}
          />
          <Button type="submit" fullWidth loading={submitting} size="lg">
            Save New Password
          </Button>
        </form>

        <div className="text-center text-xs text-[#6B756B]">
          <Link href="/login" className="font-bold text-[#1E5336] hover:underline">
            Return to Log In
          </Link>
        </div>
      </div>
    </AuthPageShell>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F3F0EC] pt-32 text-center text-xs text-[#6B756B]">Loading reset page...</div>}>
      <ResetPasswordContent />
    </Suspense>
  )
}
