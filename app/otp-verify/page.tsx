'use client'

import React, { Suspense, useState, useEffect, useRef, useCallback } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AuthPageShell } from '@/components/auth/AuthPageShell'
import { PhoneInput, toE164 } from '@/components/ui/PhoneInput'
import { OTPInput } from '@/components/ui/OTPInput'
import { Button } from '@/components/ui/ActionButton'
import { Toast } from '@/components/ui/Toast'
import { useAuth } from '@/context/AuthContext'

const SUPPORTED_PREFIXES = ['+63', '+65', '+81', '+61', '+44', '+82', '+1']

function splitPhoneE164(raw: string): { countryCode: string; national: string } {
  const clean = raw.replace(/[\s()-]/g, '').trim()
  for (const prefix of SUPPORTED_PREFIXES) {
    if (clean.startsWith(prefix)) {
      return { countryCode: prefix, national: clean.slice(prefix.length) }
    }
  }
  return { countryCode: '+63', national: clean.replace(/^\+/, '') }
}

function getSafeNextUrl(rawNext: string | null, action: string | null): string {
  const base = rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/home'
  if (!action) return base
  const sep = base.includes('?') ? '&' : '?'
  return `${base}${sep}resumeAction=${encodeURIComponent(action)}`
}

function OtpVerifyContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { refreshAuth } = useAuth()

  const initialPhone = searchParams.get('phone') || ''
  const purpose = (searchParams.get('purpose') || 'login') as 'login' | 'signup' | 'verify_phone'
  const autoSend = searchParams.get('autoSend') === '1'
  const nextRaw = searchParams.get('next')
  const actionParam = searchParams.get('action')

  const parsedInitial = splitPhoneE164(initialPhone)
  const [countryCode, setCountryCode] = useState(parsedInitial.countryCode)
  const [nationalNumber, setNationalNumber] = useState(parsedInitial.national)
  const [sentPhone, setSentPhone] = useState(initialPhone)
  const [code, setCode] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [sending, setSending] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null)
  const autoSentRef = useRef(false)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const dispatchOtp = useCallback(
    async (targetPhone: string) => {
      if (!targetPhone || targetPhone.length < 10) {
        setStatusMsg({ type: 'error', text: 'Enter a valid mobile number in international format.' })
        return
      }

      setSending(true)
      setStatusMsg(null)
      setDevOtpHint(null)
      try {
        const res = await fetch('/api/auth/otp/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: targetPhone, purpose }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          if (data.retryAfterSeconds) setCooldown(Number(data.retryAfterSeconds))
          setStatusMsg({ type: 'error', text: data.error || 'Could not send OTP.' })
          return
        }
        setSentPhone(targetPhone)
        setCooldown(Number(data.cooldownSeconds || 60))
        if (data.devOtpCode) setDevOtpHint(String(data.devOtpCode))
        setStatusMsg({ type: 'success', text: `6-digit verification code sent to ${targetPhone}. Expires in 5 minutes.` })
      } catch {
        setStatusMsg({ type: 'error', text: 'Network error sending OTP.' })
      } finally {
        setSending(false)
      }
    },
    [purpose]
  )

  useEffect(() => {
    if (autoSend && initialPhone && !autoSentRef.current) {
      autoSentRef.current = true
      dispatchOtp(initialPhone)
    }
  }, [autoSend, initialPhone, dispatchOtp])

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const targetPhone = sentPhone || toE164(countryCode, nationalNumber)
    await dispatchOtp(targetPhone)
  }

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    const targetPhone = sentPhone || toE164(countryCode, nationalNumber)
    if (code.length !== 6) {
      setStatusMsg({ type: 'error', text: 'Enter all 6 digits of your SMS code.' })
      return
    }

    setVerifying(true)
    setStatusMsg(null)
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: targetPhone, code, purpose }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (data.locked) setCode('')
        setStatusMsg({ type: 'error', text: data.error || 'Invalid or expired OTP code.' })
        return
      }

      const loggedUser = await refreshAuth()
      const destination =
        purpose === 'verify_phone' && !nextRaw
          ? '/profile/settings?tab=account'
          : getSafeNextUrl(nextRaw, actionParam)

      if (data.mustChangePassword || loggedUser?.mustChangePassword) {
        router.push(`/force-change-password?next=${encodeURIComponent(destination)}`)
        return
      }

      if (!nextRaw && purpose !== 'verify_phone') {
        if (loggedUser?.role === 'admin') {
          router.push('/admin/users')
          return
        }
        if (loggedUser?.role === 'creator') {
          router.push('/creator')
          return
        }
      }

      router.push(destination)
    } catch {
      setStatusMsg({ type: 'error', text: 'Network error verifying OTP.' })
    } finally {
      setVerifying(false)
    }
  }

  return (
    <AuthPageShell
      eyebrow="SMS Verification"
      title="Phone & OTP Verification"
      subtitle="Verify your 6-digit SMS code. Codes expire after 5 minutes and allow up to 5 attempts."
    >
      <div className="space-y-5">
        {statusMsg && (
          <Toast
            variant={statusMsg.type}
            message={statusMsg.text}
            onDismiss={() => setStatusMsg(null)}
          />
        )}

        {devOtpHint && (
          <div className="border border-[#E1A728]/50 bg-[#E1A728]/10 p-3 text-xs text-[#8F6408]">
            <strong>Development SMS Code:</strong> <span className="font-mono font-bold">{devOtpHint}</span>
          </div>
        )}

        <form onSubmit={handleSendOtp} className="space-y-3">
          <PhoneInput
            label="Phone Number"
            countryCode={countryCode}
            onCountryCodeChange={setCountryCode}
            value={nationalNumber}
            onChange={(val) => {
              setNationalNumber(val)
              setSentPhone('')
            }}
          />
          <Button
            type="submit"
            variant="outline"
            fullWidth
            loading={sending}
            disabled={cooldown > 0}
          >
            {cooldown > 0 ? `Resend Code in ${cooldown}s` : sentPhone ? 'Resend 6-Digit Code' : 'Send 6-Digit Code'}
          </Button>
        </form>

        <form onSubmit={handleVerify} className="space-y-4 border-t border-[#222222]/10 pt-4">
          <OTPInput value={code} onChange={setCode} disabled={verifying} />

          <Button type="submit" fullWidth loading={verifying} disabled={code.length !== 6} size="lg">
            Verify &amp; Continue
          </Button>
        </form>

        <div className="text-center text-xs text-[#6B756B]">
          <Link href="/login" className="font-bold text-[#1E5336] hover:underline">
            Back to Log In
          </Link>
        </div>
      </div>
    </AuthPageShell>
  )
}

export default function OtpVerifyPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F3F0EC] pt-32 text-center text-xs text-[#6B756B]">Loading OTP verification...</div>}>
      <OtpVerifyContent />
    </Suspense>
  )
}
