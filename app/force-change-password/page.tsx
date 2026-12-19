'use client'

import React, { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { AuthPageShell } from '@/components/auth/AuthPageShell'
import { PasswordInput, evaluateClientPasswordStrength } from '@/components/ui/PasswordInput'
import { Button } from '@/components/ui/ActionButton'
import { Toast } from '@/components/ui/Toast'
import { useAuth } from '@/context/AuthContext'

function ForceChangeContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user, refreshAuth, logout } = useAuth()
  const nextRaw = searchParams.get('next')

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    const errs: Record<string, string> = {}

    if (!currentPassword) errs.currentPassword = 'Enter your temporary/current password.'
    const strength = evaluateClientPasswordStrength(newPassword)
    if (newPassword.length < 8 || strength.score < 2) {
      errs.newPassword = 'Use a strong password of at least 8 characters.'
    }
    if (newPassword === currentPassword) {
      errs.newPassword = 'New password must differ from your starter password.'
    }
    if (confirmPassword !== newPassword) {
      errs.confirmPassword = 'Passwords do not match.'
    }

    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) return

    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not update password.')
        return
      }

      const updated = await refreshAuth()
      if (nextRaw && nextRaw.startsWith('/') && !nextRaw.startsWith('//')) {
        router.push(nextRaw)
      } else if (updated?.role === 'admin') {
        router.push('/admin/users')
      } else if (updated?.role === 'creator') {
        router.push('/creator')
      } else {
        router.push('/home')
      }
    } catch {
      setErrorMsg('Network error updating password.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthPageShell
      eyebrow="First-Login Security Requirement"
      title="Choose Your New Password"
      subtitle={`Signed in as ${user?.email || 'Starter Account'}. You must replace your initial password before accessing protected areas.`}
    >
      <div className="space-y-4">
        {errorMsg && <Toast variant="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <PasswordInput
            label="Current / Initial Password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            error={fieldErrors.currentPassword}
          />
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

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <Button type="submit" fullWidth loading={submitting}>
              Update Password &amp; Continue
            </Button>
            <Button type="button" variant="outline" onClick={logout}>
              Log Out
            </Button>
          </div>
        </form>
      </div>
    </AuthPageShell>
  )
}

export default function ForceChangePasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F3F0EC] pt-32 text-center text-xs text-[#6B756B]">Loading...</div>}>
      <ForceChangeContent />
    </Suspense>
  )
}
