'use client'

import React, { Suspense, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  User as UserIcon,
  KeyRound,
  ShieldCheck,
  SlidersHorizontal,
  Eye,
  AlertTriangle,
  Upload,
  Trash2,
  ExternalLink,
  Smartphone,
  Laptop,
  LogOut,
  CheckCircle2,
} from 'lucide-react'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import { useAuth } from '@/context/AuthContext'
import { Button } from '@/components/ui/ActionButton'
import { Input } from '@/components/ui/Input'
import { PasswordInput } from '@/components/ui/PasswordInput'
import { PhoneInput, toE164 } from '@/components/ui/PhoneInput'
import { OTPInput } from '@/components/ui/OTPInput'
import { Modal } from '@/components/ui/Modal'
import { Toast } from '@/components/ui/Toast'
import { SocialLoginButton } from '@/components/ui/SocialLoginButton'
import { Loader } from '@/components/ui/Loader'
import { Avatar } from '@/components/ui/Avatar'
import { Badge, RoleBadge, TitleBadge } from '@/components/ui/Badge'

type SettingsTab = 'profile' | 'account' | 'security' | 'preferences' | 'privacy' | 'danger'

interface SessionRow {
  id: string
  deviceInfo: string
  ipAddress: string | null
  lastActiveAt: string
  createdAt: string
  expiresAt: string
  isCurrent: boolean
}

interface LoginActivityRow {
  id: string
  method: string
  ipAddress: string | null
  userAgent: string | null
  success: boolean
  failureReason: string | null
  createdAt: string
}

interface ProviderInfo {
  hasPassword: boolean
  email: string | null
  phone: string | null
  loginMethodCount: number
  canUnlink: boolean
  providers: { id: string; provider: string; email: string | null; createdAt: string }[]
}

const TAB_ITEMS: { id: SettingsTab; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { id: 'profile', label: 'Profile', icon: UserIcon },
  { id: 'account', label: 'Account', icon: KeyRound },
  { id: 'security', label: 'Security', icon: ShieldCheck },
  { id: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
  { id: 'privacy', label: 'Privacy', icon: Eye },
  { id: 'danger', label: 'Danger Zone', icon: AlertTriangle },
]

function ProfileSettingsContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user, loading: authLoading, refreshAuth, logout } = useAuth()

  const tabParam = (searchParams.get('tab') || 'profile') as SettingsTab
  const oauthLinked = searchParams.get('oauthLinked')
  const oauthError = searchParams.get('error')

  const [activeTab, setActiveTab] = useState<SettingsTab>(
    TAB_ITEMS.some((t) => t.id === tabParam) ? tabParam : 'profile'
  )

  const [loadingData, setLoadingData] = useState(true)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(
    oauthLinked
      ? { type: 'success', text: `Successfully linked your ${oauthLinked} account.` }
      : oauthError
      ? { type: 'error', text: decodeURIComponent(oauthError) }
      : null
  )

  // Profile fields
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [bio, setBio] = useState('')
  const [activeTitleId, setActiveTitleId] = useState<string | null>(null)
  const [savingProfile, setSavingProfile] = useState(false)
  const [uploadingMedia, setUploadingMedia] = useState<'avatar' | 'banner' | null>(null)

  // Account fields
  const [providerInfo, setProviderInfo] = useState<ProviderInfo | null>(null)
  const [newEmail, setNewEmail] = useState('')
  const [emailPassword, setEmailPassword] = useState('')
  const [devEmailVerifyUrl, setDevEmailVerifyUrl] = useState<string | null>(null)
  const [savingEmail, setSavingEmail] = useState(false)

  const [phoneCode, setPhoneCode] = useState('+63')
  const [phoneDigits, setPhoneDigits] = useState('')
  const [phoneOtpSentTo, setPhoneOtpSentTo] = useState('')
  const [phoneOtpCode, setPhoneOtpCode] = useState('')
  const [phoneCooldown, setPhoneCooldown] = useState(0)
  const [phoneDevOtp, setPhoneDevOtp] = useState<string | null>(null)
  const [sendingPhoneOtp, setSendingPhoneOtp] = useState(false)
  const [verifyingPhoneOtp, setVerifyingPhoneOtp] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  // Security fields
  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [loginActivity, setLoginActivity] = useState<LoginActivityRow[]>([])
  const [totpSetup, setTotpSetup] = useState<{ secret: string; qrDataUrl: string } | null>(null)
  const [totpCode, setTotpCode] = useState('')
  const [twoFactorConfirmPw, setTwoFactorConfirmPw] = useState('')
  const [saving2fa, setSaving2fa] = useState(false)

  // Preferences & Privacy
  const [language, setLanguage] = useState('en')
  const [timezone, setTimezone] = useState('Asia/Manila')
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [notifyEmail, setNotifyEmail] = useState(true)
  const [notifySms, setNotifySms] = useState(false)
  const [profileVisibility, setProfileVisibility] = useState<'public' | 'members' | 'private'>('public')
  const [showEmail, setShowEmail] = useState(false)
  const [showPhone, setShowPhone] = useState(false)
  const [savingSettings, setSavingSettings] = useState(false)

  // Danger zone
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deleteConfirmPassword, setDeleteConfirmPassword] = useState('')
  const [deleteOtpCode, setDeleteOtpCode] = useState('')
  const [deleteDevOtp, setDeleteDevOtp] = useState<string | null>(null)
  const [deletingAccount, setDeletingAccount] = useState(false)

  // Creator Application (for 'user' role)
  const [allowCreatorApply, setAllowCreatorApply] = useState(true)
  const [creatorAppStatus, setCreatorAppStatus] = useState<string | null>(null)
  const [creatorAppBio, setCreatorAppBio] = useState('')
  const [submittingCreatorApp, setSubmittingCreatorApp] = useState(false)

  useEffect(() => {
    if (phoneCooldown <= 0) return
    const timer = setTimeout(() => setPhoneCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => clearTimeout(timer)
  }, [phoneCooldown])

  const loadSettingsData = useCallback(async () => {
    setLoadingData(true)
    try {
      const [profRes, provRes, appRes] = await Promise.all([
        fetch('/api/profile', { cache: 'no-store' }),
        fetch('/api/account/providers', { cache: 'no-store' }),
        fetch('/api/creator/apply', { cache: 'no-store' }),
      ])
      const profData = await profRes.json().catch(() => ({}))
      const provData = await provRes.json().catch(() => ({}))
      const appData = await appRes.json().catch(() => ({}))

      if (profRes.ok && profData.user) {
        setDisplayName(profData.user.displayName || '')
        setUsername(profData.user.username || '')
        setBio(profData.user.bio || '')
        setActiveTitleId(profData.user.activeTitle?.id || null)
        setSessions(Array.isArray(profData.sessions) ? profData.sessions : [])
        setLoginActivity(Array.isArray(profData.loginActivity) ? profData.loginActivity : [])

        const s = profData.settings || {}
        setLanguage(s.language || 'en')
        setTimezone(s.timezone || 'Asia/Manila')
        setTheme(s.theme === 'dark' ? 'dark' : 'light')
        setNotifyEmail(typeof s.notifyEmail === 'boolean' ? s.notifyEmail : true)
        setNotifySms(typeof s.notifySms === 'boolean' ? s.notifySms : false)
        setProfileVisibility(s.profileVisibility || 'public')
        setShowEmail(Boolean(s.showEmail))
        setShowPhone(Boolean(s.showPhone))
      }

      if (provRes.ok && provData.ok) {
        setProviderInfo(provData)
      }
      if (appRes.ok && appData.ok) {
        setAllowCreatorApply(Boolean(appData.allowCreatorApplications))
        const pending = (appData.applications || []).find((a: any) => a.status === 'pending')
        setCreatorAppStatus(pending ? 'pending' : null)
      }
    } catch {
      setFeedback({ type: 'error', text: 'Failed to load profile settings.' })
    } finally {
      setLoadingData(false)
    }
  }, [])

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      setLoadingData(false)
      return
    }
    loadSettingsData()
  }, [authLoading, user, loadSettingsData])

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    setSavingProfile(true)
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName,
          username,
          bio,
          activeTitleId,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not update profile.' })
        return
      }
      await refreshAuth()
      setFeedback({ type: 'success', text: 'Profile and active title updated.' })
    } catch {
      setFeedback({ type: 'error', text: 'Network error updating profile.' })
    } finally {
      setSavingProfile(false)
    }
  }

  const handleUploadImage = async (kind: 'avatar' | 'banner', file: File | null) => {
    if (!file) return
    setFeedback(null)
    setUploadingMedia(kind)
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('kind', kind)
      const res = await fetch('/api/profile/avatar', { method: 'POST', body: form })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || `Failed to upload ${kind}.` })
        return
      }
      await refreshAuth()
      setFeedback({
        type: 'success',
        text: kind === 'avatar' ? 'Avatar uploaded and resized cleanly.' : 'Cover banner updated.',
      })
    } catch {
      setFeedback({ type: 'error', text: `Network error uploading ${kind}.` })
    } finally {
      setUploadingMedia(null)
    }
  }

  const handleRemoveImage = async (kind: 'avatar' | 'banner') => {
    setFeedback(null)
    setUploadingMedia(kind)
    try {
      const res = await fetch(`/api/profile/avatar?kind=${kind}`, { method: 'DELETE' })
      if (res.ok) {
        await refreshAuth()
        setFeedback({ type: 'info', text: kind === 'avatar' ? 'Avatar removed.' : 'Cover banner removed.' })
      }
    } finally {
      setUploadingMedia(null)
    }
  }

  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    setDevEmailVerifyUrl(null)
    setSavingEmail(true)
    try {
      const res = await fetch('/api/profile/change-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newEmail, currentPassword: emailPassword }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not update email.' })
        return
      }
      setNewEmail('')
      setEmailPassword('')
      if (data.devVerificationUrl) setDevEmailVerifyUrl(data.devVerificationUrl)
      await refreshAuth()
      await loadSettingsData()
      setFeedback({ type: 'success', text: data.message || 'Email updated. Verify your new email address.' })
    } catch {
      setFeedback({ type: 'error', text: 'Network error changing email.' })
    } finally {
      setSavingEmail(false)
    }
  }

  const handleSendPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    const e164 = toE164(phoneCode, phoneDigits)
    if (!e164 || e164.length < 10) {
      setFeedback({ type: 'error', text: 'Enter a valid mobile number.' })
      return
    }
    setSendingPhoneOtp(true)
    setPhoneDevOtp(null)
    try {
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: e164, purpose: 'verify_phone' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (data.retryAfterSeconds) setPhoneCooldown(Number(data.retryAfterSeconds))
        setFeedback({ type: 'error', text: data.error || 'Failed to send verification code.' })
        return
      }
      setPhoneOtpSentTo(e164)
      setPhoneCooldown(Number(data.cooldownSeconds || 60))
      if (data.devOtpCode) setPhoneDevOtp(String(data.devOtpCode))
      setFeedback({ type: 'success', text: `6-digit SMS code sent to ${e164}.` })
    } finally {
      setSendingPhoneOtp(false)
    }
  }

  const handleVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!phoneOtpSentTo || phoneOtpCode.length !== 6) return
    setVerifyingPhoneOtp(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phoneOtpSentTo, code: phoneOtpCode, purpose: 'verify_phone' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Invalid OTP code.' })
        return
      }
      setPhoneOtpSentTo('')
      setPhoneOtpCode('')
      setPhoneDigits('')
      setPhoneDevOtp(null)
      await refreshAuth()
      await loadSettingsData()
      setFeedback({ type: 'success', text: 'Mobile number verified and linked to your account.' })
    } finally {
      setVerifyingPhoneOtp(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    if (newPassword !== confirmNewPassword) {
      setFeedback({ type: 'error', text: 'New passwords do not match.' })
      return
    }
    setSavingPassword(true)
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not change password.' })
        return
      }
      setCurrentPassword('')
      setNewPassword('')
      setConfirmNewPassword('')
      await refreshAuth()
      await loadSettingsData()
      setFeedback({ type: 'success', text: 'Password saved and other sessions rotated securely.' })
    } finally {
      setSavingPassword(false)
    }
  }

  const handleUnlinkProvider = async (provider: string) => {
    setFeedback(null)
    const res = await fetch(`/api/account/providers/${encodeURIComponent(provider)}`, {
      method: 'DELETE',
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.error || `Cannot unlink ${provider}.` })
      return
    }
    await refreshAuth()
    await loadSettingsData()
    setFeedback({ type: 'success', text: data.message || `${provider} unlinked cleanly.` })
  }

  const handleRevokeSession = async (id: string) => {
    setFeedback(null)
    const res = await fetch(`/api/profile/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.error || 'Could not revoke session.' })
      return
    }
    if (data.revokedCurrent) {
      await refreshAuth()
      router.push('/login')
      return
    }
    await loadSettingsData()
    setFeedback({ type: 'info', text: 'Device session logged out.' })
  }

  const handleLogoutAll = async () => {
    setFeedback(null)
    const res = await fetch('/api/auth/logout-all', { method: 'POST' })
    if (res.ok) {
      await logout()
      router.push('/login')
    }
  }

  const handleStartTotp = async () => {
    setSaving2fa(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/profile/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'setup_totp' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not start authenticator setup.' })
        return
      }
      setTotpSetup({ secret: data.secret, qrDataUrl: data.qrDataUrl })
    } finally {
      setSaving2fa(false)
    }
  }

  const handleVerifyTotp = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving2fa(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/profile/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify_totp', code: totpCode }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Invalid authenticator code.' })
        return
      }
      setTotpSetup(null)
      setTotpCode('')
      await refreshAuth()
      setFeedback({ type: 'success', text: 'Authenticator App 2FA enabled.' })
    } finally {
      setSaving2fa(false)
    }
  }

  const handleEnableSms2fa = async () => {
    setSaving2fa(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/profile/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'enable_otp' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not enable SMS 2FA.' })
        return
      }
      await refreshAuth()
      setFeedback({ type: 'success', text: 'SMS OTP 2FA enabled.' })
    } finally {
      setSaving2fa(false)
    }
  }

  const handleDisable2fa = async () => {
    setSaving2fa(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/profile/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'disable', password: twoFactorConfirmPw }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not disable 2FA.' })
        return
      }
      setTwoFactorConfirmPw('')
      await refreshAuth()
      setFeedback({ type: 'info', text: 'Two-factor authentication disabled.' })
    } finally {
      setSaving2fa(false)
    }
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingSettings(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          settings: {
            language,
            timezone,
            theme,
            notifyEmail,
            notifySms,
            profileVisibility,
            showEmail,
            showPhone,
          },
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not save settings.' })
        return
      }
      setFeedback({ type: 'success', text: 'Settings saved successfully.' })
    } finally {
      setSavingSettings(false)
    }
  }

  const handleSendDeleteOtp = async () => {
    if (!user?.phone) return
    const res = await fetch('/api/auth/otp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: user.phone, purpose: 'delete_account' }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.error || 'Could not send deletion confirmation OTP.' })
      return
    }
    if (data.devOtpCode) setDeleteDevOtp(String(data.devOtpCode))
  }

  const handleConfirmDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault()
    setDeletingAccount(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/profile/delete-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: deleteConfirmPassword,
          otpCode: deleteOtpCode,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not delete account.' })
        return
      }
      setDeleteModalOpen(false)
      await refreshAuth()
      router.push('/home?accountDeleted=1')
    } finally {
      setDeletingAccount(false)
    }
  }

  const isGoogleLinked = Boolean(providerInfo?.providers.some((p) => p.provider === 'google'))
  const isFacebookLinked = Boolean(providerInfo?.providers.some((p) => p.provider === 'facebook'))
  const isPhoneLinked = Boolean(user?.phone)

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] flex flex-col">
      <Header />
      <main className="flex-1 pt-28 pb-16 px-4 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-6xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#222222]/15 pb-5">
            <div className="flex items-center gap-4">
              <Avatar src={user?.avatarUrl} name={user?.displayName || user?.username} size="lg" />
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#6B756B]">
                  Account Management
                </p>
                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                  <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#1E5336]">
                    Profile Settings
                  </h1>
                  {user && <RoleBadge role={user.role} />}
                  {user?.activeTitle && (
                    <TitleBadge
                      name={user.activeTitle.name}
                      color={user.activeTitle.color}
                      icon={user.activeTitle.icon}
                      rarity={user.activeTitle.rarity}
                    />
                  )}
                </div>
              </div>
            </div>

            {user?.username && (
              <Link
                href={`/u/${encodeURIComponent(user.username)}`}
                className="inline-flex items-center gap-2 border border-[#1E5336]/30 bg-white px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-[#1E5336] hover:bg-[#1E5336]/5 transition"
              >
                <span>View Public Profile</span>
                <ExternalLink size={13} />
              </Link>
            )}
          </div>

          {feedback && (
            <Toast
              variant={feedback.type}
              message={feedback.text}
              onDismiss={() => setFeedback(null)}
            />
          )}

          {authLoading || loadingData ? (
            <div className="border border-[#222222]/15 bg-[#FDFBF7] p-12 flex justify-center">
              <Loader label="Loading your account settings..." />
            </div>
          ) : !user ? (
            <div className="border border-[#222222]/15 bg-[#FDFBF7] p-8 text-center space-y-3">
              <p className="text-sm text-[#6B756B]">Please sign in to manage your profile settings.</p>
              <Link
                href="/login?next=/profile/settings"
                className="inline-block bg-[#1E5336] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.16em] text-[#FDFBF7]"
              >
                Go to Login
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              {/* Responsive Navigation Sidebar */}
              <aside className="md:col-span-3 border border-[#222222]/15 bg-[#FDFBF7] p-2">
                <nav aria-label="Profile settings sections" className="flex md:flex-col gap-1 overflow-x-auto">
                  {TAB_ITEMS.map((tab) => {
                    const Icon = tab.icon
                    const active = activeTab === tab.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(tab.id)
                          setFeedback(null)
                        }}
                        className={`flex items-center gap-2.5 whitespace-nowrap px-3.5 py-2.5 text-xs font-bold uppercase tracking-[0.12em] transition cursor-pointer ${
                          active
                            ? tab.id === 'danger'
                              ? 'bg-rose-700 text-white'
                              : 'bg-[#1E5336] text-[#FDFBF7]'
                            : tab.id === 'danger'
                            ? 'text-rose-700 hover:bg-rose-50'
                            : 'text-[#6B756B] hover:bg-[#1E5336]/5 hover:text-[#1E5336]'
                        }`}
                      >
                        <Icon size={14} />
                        <span>{tab.label}</span>
                      </button>
                    )
                  })}
                </nav>
              </aside>

              {/* Main Tab Content */}
              <section className="md:col-span-9 border border-[#222222]/15 bg-[#FDFBF7] p-5 sm:p-8 shadow-sm">
                {/* 1. PROFILE TAB */}
                {activeTab === 'profile' && (
                  <form onSubmit={handleSaveProfile} className="space-y-6">
                    <div>
                      <h2 className="font-serif text-xl font-bold text-[#1E5336]">Public Profile &amp; Active Title</h2>
                      <p className="text-xs text-[#6B756B] mt-0.5">
                        Customize how your name, avatar, banner, bio, and display title appear across the platform.
                      </p>
                    </div>

                    {/* Cover Banner */}
                    <div className="space-y-2">
                      <label className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]">
                        Cover Banner (Optional)
                      </label>
                      <div className="relative h-28 sm:h-36 w-full overflow-hidden border border-[#222222]/15 bg-gradient-to-r from-[#1E5336] via-[#276844] to-[#E1A728]/80">
                        {user.coverBannerUrl && (
                          <img
                            src={user.coverBannerUrl}
                            alt="Profile cover banner"
                            className="h-full w-full object-cover"
                          />
                        )}
                        <div className="absolute bottom-2 right-2 flex gap-2">
                          <label className="inline-flex items-center gap-1.5 bg-white/95 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#1E5336] shadow cursor-pointer hover:bg-white">
                            <Upload size={12} />
                            <span>{uploadingMedia === 'banner' ? 'Uploading...' : 'Upload Banner'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              className="hidden"
                              onChange={(e) => handleUploadImage('banner', e.target.files?.[0] || null)}
                            />
                          </label>
                          {user.coverBannerUrl && (
                            <button
                              type="button"
                              onClick={() => handleRemoveImage('banner')}
                              className="inline-flex items-center gap-1 bg-rose-700/90 px-2.5 py-1.5 text-[10px] font-bold uppercase text-white cursor-pointer hover:bg-rose-800"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Avatar Upload */}
                    <div className="flex flex-wrap items-center gap-4 border border-[#222222]/10 bg-[#F3F0EC]/60 p-4">
                      <Avatar src={user.avatarUrl} name={displayName || username} size="xl" />
                      <div className="space-y-2">
                        <p className="text-xs font-bold text-[#1E5336]">Profile Avatar</p>
                        <p className="text-[11px] text-[#6B756B]">
                          JPG, PNG, WebP, or GIF up to 4 MB. Automatically cropped &amp; resized cleanly.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <label className="inline-flex items-center gap-1.5 border border-[#1E5336]/30 bg-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#1E5336] cursor-pointer hover:bg-[#1E5336]/5">
                            <Upload size={12} />
                            <span>{uploadingMedia === 'avatar' ? 'Uploading...' : 'Upload New Avatar'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              className="hidden"
                              onChange={(e) => handleUploadImage('avatar', e.target.files?.[0] || null)}
                            />
                          </label>
                          {user.avatarUrl && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveImage('avatar')}
                            >
                              Remove
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input
                        label="Display Name"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                      />
                      <Input
                        label="Unique Username"
                        required
                        value={username}
                        onChange={(e) =>
                          setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase())
                        }
                        helperText="3–32 chars (letters, numbers, underscores)"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]">
                        Bio
                      </label>
                      <textarea
                        rows={3}
                        maxLength={500}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder="Tell players and members a bit about yourself..."
                        className="w-full border border-[#222222]/20 bg-white px-3.5 py-2.5 text-sm text-[#222222] outline-none focus:border-[#1E5336]"
                      />
                      <p className="text-[11px] text-[#6B756B] text-right">{bio.length}/500</p>
                    </div>

                    {/* Active Title Picker */}
                    <div className="space-y-2.5 border-t border-[#222222]/10 pt-5">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]">
                          Active Displayed Title
                        </p>
                        <p className="text-[11px] text-[#6B756B] mt-0.5">
                          Choose one cosmetic title badge to display next to your name on your profile, bookings, and listings.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setActiveTitleId(null)}
                          className={`flex items-center justify-between border p-3 text-left text-xs transition cursor-pointer ${
                            activeTitleId === null
                              ? 'border-[#1E5336] bg-[#1E5336]/5 font-bold'
                              : 'border-[#222222]/15 bg-white hover:border-[#1E5336]/40'
                          }`}
                        >
                          <span>No Title Displayed</span>
                          {activeTitleId === null && <CheckCircle2 size={15} className="text-[#1E5336]" />}
                        </button>

                        {(user.titles || []).map((t) => {
                          const selected = activeTitleId === t.id
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setActiveTitleId(t.id)}
                              className={`flex items-center justify-between border p-3 text-left transition cursor-pointer ${
                                selected
                                  ? 'border-[#1E5336] bg-[#1E5336]/5'
                                  : 'border-[#222222]/15 bg-white hover:border-[#1E5336]/40'
                              }`}
                            >
                              <div className="space-y-1">
                                <TitleBadge name={t.name} color={t.color} icon={t.icon} rarity={t.rarity} />
                                <p className="text-[10px] uppercase tracking-[0.12em] text-[#6B756B]">
                                  {t.rarity} Title
                                </p>
                              </div>
                              {selected && <CheckCircle2 size={16} className="text-[#1E5336] shrink-0" />}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button type="submit" loading={savingProfile}>
                        Save Profile Changes
                      </Button>
                    </div>
                  </form>
                )}

                {activeTab === 'profile' && user.role === 'user' && allowCreatorApply && (
                  <div className="mt-8 border-t border-[#222222]/10 pt-6 space-y-3">
                    <h3 className="font-serif text-lg font-bold text-[#1E5336]">
                      Apply for Creator Dashboard Access
                    </h3>
                    <p className="text-xs text-[#6B756B]">
                      Want to host coaching clinics, tournaments, or open-play listings? Apply for a Creator role below.
                    </p>
                    {creatorAppStatus === 'pending' ? (
                      <Toast
                        variant="info"
                        message="Your creator application is pending administrator approval."
                      />
                    ) : (
                      <div className="space-y-2.5">
                        <textarea
                          rows={2}
                          value={creatorAppBio}
                          onChange={(e) => setCreatorAppBio(e.target.value)}
                          placeholder="Tell admins what events or clinics you want to host (min 10 characters)..."
                          className="w-full border border-[#222222]/20 bg-white px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          loading={submittingCreatorApp}
                          onClick={async () => {
                            setSubmittingCreatorApp(true)
                            setFeedback(null)
                            try {
                              const r = await fetch('/api/creator/apply', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ bio: creatorAppBio }),
                              })
                              const d = await r.json().catch(() => ({}))
                              if (!r.ok) {
                                setFeedback({ type: 'error', text: d.error || 'Could not submit application.' })
                                return
                              }
                              setCreatorAppBio('')
                              setCreatorAppStatus('pending')
                              setFeedback({ type: 'success', text: 'Creator application submitted for admin review.' })
                            } finally {
                              setSubmittingCreatorApp(false)
                            }
                          }}
                        >
                          Submit Creator Application
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {/* 2. ACCOUNT TAB */}
                {activeTab === 'account' && (
                  <div className="space-y-8">
                    <div>
                      <h2 className="font-serif text-xl font-bold text-[#1E5336]">Account &amp; Sign-In Methods</h2>
                      <p className="text-xs text-[#6B756B] mt-0.5">
                        Manage your verified email, mobile number, password, and linked social accounts.
                      </p>
                    </div>

                    {/* Change Email */}
                    <form onSubmit={handleChangeEmail} className="space-y-3 border border-[#222222]/10 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E5336]">
                            Email Address
                          </h3>
                          <p className="text-xs text-[#6B756B] mt-0.5">
                            Current: <strong className="text-[#222222]">{user.email || 'Not set'}</strong>
                          </p>
                        </div>
                        {user.email && (
                          <Badge variant={user.emailVerified ? 'success' : 'warning'}>
                            {user.emailVerified ? 'Verified' : 'Unverified'}
                          </Badge>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                          label="New Email Address"
                          type="email"
                          required
                          value={newEmail}
                          onChange={(e) => setNewEmail(e.target.value)}
                          placeholder="new-email@example.com"
                        />
                        {providerInfo?.hasPassword && (
                          <PasswordInput
                            label="Current Password"
                            required
                            value={emailPassword}
                            onChange={(e) => setEmailPassword(e.target.value)}
                            placeholder="Confirm password"
                          />
                        )}
                      </div>

                      {devEmailVerifyUrl && (
                        <div className="border border-[#E1A728]/50 bg-[#E1A728]/10 p-3 text-xs space-y-1">
                          <p className="font-bold text-[#8F6408]">Development Email Verification Link:</p>
                          <a href={devEmailVerifyUrl} className="block break-all underline text-[#1E5336]">
                            {devEmailVerifyUrl}
                          </a>
                        </div>
                      )}

                      <Button type="submit" size="sm" loading={savingEmail}>
                        Update &amp; Re-Verify Email
                      </Button>
                    </form>

                    {/* Change / Verify Phone via OTP */}
                    <div className="space-y-3 border border-[#222222]/10 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E5336]">
                            Mobile Number (SMS OTP)
                          </h3>
                          <p className="text-xs text-[#6B756B] mt-0.5">
                            Current: <strong className="text-[#222222]">{user.phone || 'Not linked'}</strong>
                          </p>
                        </div>
                        {user.phone && (
                          <Badge variant={user.phoneVerified ? 'success' : 'warning'}>
                            {user.phoneVerified ? 'OTP Verified' : 'Unverified'}
                          </Badge>
                        )}
                      </div>

                      <form onSubmit={handleSendPhoneOtp} className="space-y-3">
                        <PhoneInput
                          label={user.phone ? 'Change Mobile Number' : 'Link Mobile Number'}
                          countryCode={phoneCode}
                          onCountryCodeChange={setPhoneCode}
                          value={phoneDigits}
                          onChange={setPhoneDigits}
                        />
                        <Button
                          type="submit"
                          size="sm"
                          variant="outline"
                          loading={sendingPhoneOtp}
                          disabled={phoneCooldown > 0}
                        >
                          {phoneCooldown > 0 ? `Resend Code in ${phoneCooldown}s` : 'Send 6-Digit SMS Code'}
                        </Button>
                      </form>

                      {phoneDevOtp && (
                        <div className="border border-[#E1A728]/50 bg-[#E1A728]/10 p-2.5 text-xs text-[#8F6408]">
                          <strong>Development SMS Code:</strong> <span className="font-mono font-bold">{phoneDevOtp}</span>
                        </div>
                      )}

                      {phoneOtpSentTo && (
                        <form onSubmit={handleVerifyPhoneOtp} className="space-y-3 border-t border-[#222222]/10 pt-3">
                          <OTPInput value={phoneOtpCode} onChange={setPhoneOtpCode} disabled={verifyingPhoneOtp} />
                          <Button
                            type="submit"
                            size="sm"
                            loading={verifyingPhoneOtp}
                            disabled={phoneOtpCode.length !== 6}
                          >
                            Verify &amp; Save Phone Number
                          </Button>
                        </form>
                      )}
                    </div>

                    {/* Change / Set Password */}
                    <form onSubmit={handleChangePassword} className="space-y-3 border border-[#222222]/10 bg-white p-4">
                      <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E5336]">
                        {providerInfo?.hasPassword ? 'Change Password' : 'Set Account Password'}
                      </h3>
                      {providerInfo?.hasPassword && (
                        <PasswordInput
                          label="Current Password"
                          required
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                        />
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <PasswordInput
                          label="New Password"
                          required
                          showStrengthMeter
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                        />
                        <PasswordInput
                          label="Confirm New Password"
                          required
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                        />
                      </div>
                      <Button type="submit" size="sm" loading={savingPassword}>
                        {providerInfo?.hasPassword ? 'Update Password' : 'Set Password'}
                      </Button>
                    </form>

                    {/* Linked Providers */}
                    <div className="space-y-3 border border-[#222222]/10 bg-white p-4">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E5336]">
                          Linked Login Providers
                        </h3>
                        <p className="text-[11px] text-[#6B756B] mt-0.5">
                          Active login methods: <strong>{providerInfo?.loginMethodCount ?? 1}</strong>.{' '}
                          {!providerInfo?.canUnlink &&
                            'Add a password or another provider before unlinking your only sign-in method.'}
                        </p>
                      </div>

                      <div className="space-y-2.5">
                        {/* Google */}
                        <div className="flex flex-wrap items-center justify-between gap-3 border border-[#222222]/10 p-3">
                          <div>
                            <p className="text-xs font-bold text-[#222222]">Google</p>
                            <p className="text-[11px] text-[#6B756B]">
                              {isGoogleLinked ? 'Connected for 1-click sign-in' : 'Not linked'}
                            </p>
                          </div>
                          {isGoogleLinked ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={!providerInfo?.canUnlink}
                              onClick={() => handleUnlinkProvider('google')}
                            >
                              Unlink Google
                            </Button>
                          ) : (
                            <div className="w-44">
                              <SocialLoginButton
                                provider="google"
                                label="Link Google"
                                onClick={() => {
                                  window.location.href =
                                    '/api/auth/oauth/google?next=' +
                                    encodeURIComponent('/profile/settings?tab=account')
                                }}
                              />
                            </div>
                          )}
                        </div>

                        {/* Facebook */}
                        <div className="flex flex-wrap items-center justify-between gap-3 border border-[#222222]/10 p-3">
                          <div>
                            <p className="text-xs font-bold text-[#222222]">Facebook</p>
                            <p className="text-[11px] text-[#6B756B]">
                              {isFacebookLinked ? 'Connected for 1-click sign-in' : 'Not linked'}
                            </p>
                          </div>
                          {isFacebookLinked ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={!providerInfo?.canUnlink}
                              onClick={() => handleUnlinkProvider('facebook')}
                            >
                              Unlink Facebook
                            </Button>
                          ) : (
                            <div className="w-44">
                              <SocialLoginButton
                                provider="facebook"
                                label="Link Facebook"
                                onClick={() => {
                                  window.location.href =
                                    '/api/auth/oauth/facebook?next=' +
                                    encodeURIComponent('/profile/settings?tab=account')
                                }}
                              />
                            </div>
                          )}
                        </div>

                        {/* Phone */}
                        <div className="flex flex-wrap items-center justify-between gap-3 border border-[#222222]/10 p-3">
                          <div>
                            <p className="text-xs font-bold text-[#222222]">Phone + SMS OTP</p>
                            <p className="text-[11px] text-[#6B756B]">
                              {isPhoneLinked ? `Linked to ${user.phone}` : 'Not linked — use form above to link'}
                            </p>
                          </div>
                          {isPhoneLinked && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={!providerInfo?.canUnlink}
                              onClick={() => handleUnlinkProvider('phone')}
                            >
                              Unlink Phone
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. SECURITY TAB */}
                {activeTab === 'security' && (
                  <div className="space-y-8">
                    <div>
                      <h2 className="font-serif text-xl font-bold text-[#1E5336]">Security &amp; Sessions</h2>
                      <p className="text-xs text-[#6B756B] mt-0.5">
                        Review signed-in devices, enable two-factor authentication, and audit recent login activity.
                      </p>
                    </div>

                    {/* Two-Factor Authentication */}
                    <div className="space-y-4 border border-[#222222]/10 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E5336]">
                            Two-Factor Authentication (2FA)
                          </h3>
                          <p className="text-xs text-[#6B756B] mt-0.5">
                            Add a second verification step using an Authenticator App (TOTP) or SMS OTP.
                          </p>
                        </div>
                        <Badge variant={user.twoFactorEnabled ? 'success' : 'default'}>
                          {user.twoFactorEnabled
                            ? `Enabled (${(user.twoFactorMethod || 'totp').toUpperCase()})`
                            : 'Disabled'}
                        </Badge>
                      </div>

                      {!user.twoFactorEnabled ? (
                        <div className="space-y-4">
                          <div className="flex flex-wrap gap-2">
                            <Button type="button" size="sm" loading={saving2fa} onClick={handleStartTotp}>
                              Set Up Authenticator App (TOTP)
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              loading={saving2fa}
                              disabled={!user.phone || !user.phoneVerified}
                              onClick={handleEnableSms2fa}
                            >
                              Use Verified Phone (SMS OTP)
                            </Button>
                          </div>

                          {totpSetup && (
                            <form
                              onSubmit={handleVerifyTotp}
                              className="space-y-3 border border-[#1E5336]/20 bg-[#F3F0EC] p-4"
                            >
                              <p className="text-xs font-bold text-[#1E5336]">
                                Scan this QR code in Google Authenticator / Authy, then enter the 6-digit code:
                              </p>
                              <div className="flex flex-col sm:flex-row items-center gap-4">
                                <img
                                  src={totpSetup.qrDataUrl}
                                  alt="TOTP QR code"
                                  className="h-36 w-36 border border-[#222222]/15 bg-white p-1"
                                />
                                <div className="space-y-2 text-xs">
                                  <p className="text-[#6B756B]">Manual secret key:</p>
                                  <code className="block break-all bg-white px-2.5 py-1.5 font-mono text-[11px] border border-[#222222]/15">
                                    {totpSetup.secret}
                                  </code>
                                </div>
                              </div>
                              <OTPInput value={totpCode} onChange={setTotpCode} />
                              <Button type="submit" size="sm" loading={saving2fa} disabled={totpCode.length !== 6}>
                                Confirm &amp; Activate TOTP 2FA
                              </Button>
                            </form>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-end gap-3 border-t border-[#222222]/10 pt-3">
                          {providerInfo?.hasPassword && (
                            <div className="w-60">
                              <PasswordInput
                                label="Confirm Password to Disable"
                                value={twoFactorConfirmPw}
                                onChange={(e) => setTwoFactorConfirmPw(e.target.value)}
                              />
                            </div>
                          )}
                          <Button type="button" variant="danger" size="sm" loading={saving2fa} onClick={handleDisable2fa}>
                            Disable 2FA
                          </Button>
                        </div>
                      )}
                    </div>

                    {/* Active Sessions */}
                    <div className="space-y-3 border border-[#222222]/10 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E5336]">
                            Active Sessions &amp; Devices ({sessions.length})
                          </h3>
                          <p className="text-[11px] text-[#6B756B]">
                            Sign out individual devices or end every active session everywhere.
                          </p>
                        </div>
                        <Button type="button" variant="danger" size="sm" onClick={handleLogoutAll}>
                          <LogOut size={13} />
                          <span>Log Out All Devices</span>
                        </Button>
                      </div>

                      <div className="divide-y divide-[#222222]/10 border border-[#222222]/10">
                        {sessions.length === 0 ? (
                          <p className="p-3 text-xs text-[#6B756B]">No active refresh sessions recorded.</p>
                        ) : (
                          sessions.map((s) => (
                            <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-xs">
                              <div className="flex items-center gap-3">
                                {s.deviceInfo.toLowerCase().includes('mobile') ? (
                                  <Smartphone size={16} className="text-[#1E5336]" />
                                ) : (
                                  <Laptop size={16} className="text-[#1E5336]" />
                                )}
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-[#222222]">{s.deviceInfo}</span>
                                    {s.isCurrent && <Badge variant="success">Current Device</Badge>}
                                  </div>
                                  <p className="text-[11px] text-[#6B756B]">
                                    IP: {s.ipAddress || 'Local'} · Last active {new Date(s.lastActiveAt).toLocaleString()}
                                  </p>
                                </div>
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleRevokeSession(s.id)}
                              >
                                Log Out This Device
                              </Button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Recent Login Activity */}
                    <div className="space-y-3 border border-[#222222]/10 bg-white p-4">
                      <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E5336]">
                        Recent Login Activity
                      </h3>
                      <div className="divide-y divide-[#222222]/10 border border-[#222222]/10">
                        {loginActivity.length === 0 ? (
                          <p className="p-3 text-xs text-[#6B756B]">No recent login events yet.</p>
                        ) : (
                          loginActivity.map((act) => (
                            <div key={act.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                              <div>
                                <p className="font-bold text-[#222222] uppercase tracking-[0.06em]">
                                  {act.method} Sign-In
                                </p>
                                <p className="text-[11px] text-[#6B756B]">
                                  IP: {act.ipAddress || 'Local'} · {new Date(act.createdAt).toLocaleString()}
                                </p>
                              </div>
                              <Badge variant={act.success ? 'success' : 'danger'}>
                                {act.success ? 'Success' : act.failureReason || 'Failed'}
                              </Badge>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. PREFERENCES TAB */}
                {activeTab === 'preferences' && (
                  <form onSubmit={handleSaveSettings} className="space-y-5">
                    <div>
                      <h2 className="font-serif text-xl font-bold text-[#1E5336]">Preferences &amp; Notifications</h2>
                      <p className="text-xs text-[#6B756B] mt-0.5">
                        Configure regional formatting, theme preference, and booking notification channels.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]">
                          Language
                        </label>
                        <select
                          value={language}
                          onChange={(e) => setLanguage(e.target.value)}
                          className="w-full border border-[#222222]/20 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#1E5336]"
                        >
                          <option value="en">English (EN)</option>
                          <option value="fil">Filipino / Tagalog (FIL)</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]">
                          Time Zone
                        </label>
                        <select
                          value={timezone}
                          onChange={(e) => setTimezone(e.target.value)}
                          className="w-full border border-[#222222]/20 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#1E5336]"
                        >
                          <option value="Asia/Manila">Asia/Manila (GMT+8 · Davao)</option>
                          <option value="UTC">UTC (GMT+0)</option>
                          <option value="Asia/Singapore">Asia/Singapore (GMT+8)</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]">
                        Interface Theme
                      </label>
                      <div className="grid grid-cols-2 gap-3 max-w-sm">
                        {(['light', 'dark'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setTheme(mode)}
                            className={`border px-4 py-2.5 text-xs font-bold uppercase tracking-[0.14em] cursor-pointer ${
                              theme === mode
                                ? 'border-[#1E5336] bg-[#1E5336] text-[#FDFBF7]'
                                : 'border-[#222222]/20 bg-white text-[#222222]'
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2.5 border-t border-[#222222]/10 pt-4">
                      <label className="flex items-center justify-between border border-[#222222]/10 bg-white p-3.5 cursor-pointer">
                        <div>
                          <p className="text-xs font-bold text-[#222222]">Email Notifications</p>
                          <p className="text-[11px] text-[#6B756B]">Booking confirmations, receipts, and security alerts.</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={notifyEmail}
                          onChange={(e) => setNotifyEmail(e.target.checked)}
                          className="h-4 w-4 accent-[#1E5336]"
                        />
                      </label>

                      <label className="flex items-center justify-between border border-[#222222]/10 bg-white p-3.5 cursor-pointer">
                        <div>
                          <p className="text-xs font-bold text-[#222222]">SMS Notifications</p>
                          <p className="text-[11px] text-[#6B756B]">Match schedules and reservation reminders via SMS.</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={notifySms}
                          onChange={(e) => setNotifySms(e.target.checked)}
                          className="h-4 w-4 accent-[#1E5336]"
                        />
                      </label>
                    </div>

                    <div className="flex justify-end">
                      <Button type="submit" loading={savingSettings}>
                        Save Preferences
                      </Button>
                    </div>
                  </form>
                )}

                {/* 5. PRIVACY TAB */}
                {activeTab === 'privacy' && (
                  <form onSubmit={handleSaveSettings} className="space-y-5">
                    <div>
                      <h2 className="font-serif text-xl font-bold text-[#1E5336]">Privacy Controls</h2>
                      <p className="text-xs text-[#6B756B] mt-0.5">
                        Control who can view your public profile and whether your contact info is displayed.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]">
                        Who Can View My Profile
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {(
                          [
                            { id: 'public', label: 'Public', desc: 'Anyone visiting your link' },
                            { id: 'members', label: 'Members Only', desc: 'Signed-in users only' },
                            { id: 'private', label: 'Private', desc: 'Hidden from others' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setProfileVisibility(opt.id)}
                            className={`border p-3 text-left transition cursor-pointer ${
                              profileVisibility === opt.id
                                ? 'border-[#1E5336] bg-[#1E5336]/5'
                                : 'border-[#222222]/15 bg-white'
                            }`}
                          >
                            <p className="text-xs font-bold text-[#1E5336]">{opt.label}</p>
                            <p className="text-[11px] text-[#6B756B] mt-0.5">{opt.desc}</p>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2.5 border-t border-[#222222]/10 pt-4">
                      <label className="flex items-center justify-between border border-[#222222]/10 bg-white p-3.5 cursor-pointer">
                        <div>
                          <p className="text-xs font-bold text-[#222222]">Show Email on Public Profile</p>
                          <p className="text-[11px] text-[#6B756B]">Off by default for privacy protection.</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={showEmail}
                          onChange={(e) => setShowEmail(e.target.checked)}
                          className="h-4 w-4 accent-[#1E5336]"
                        />
                      </label>

                      <label className="flex items-center justify-between border border-[#222222]/10 bg-white p-3.5 cursor-pointer">
                        <div>
                          <p className="text-xs font-bold text-[#222222]">Show Mobile Number on Public Profile</p>
                          <p className="text-[11px] text-[#6B756B]">Off by default for privacy protection.</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={showPhone}
                          onChange={(e) => setShowPhone(e.target.checked)}
                          className="h-4 w-4 accent-[#1E5336]"
                        />
                      </label>
                    </div>

                    <div className="flex justify-end">
                      <Button type="submit" loading={savingSettings}>
                        Save Privacy Settings
                      </Button>
                    </div>
                  </form>
                )}

                {/* 6. DANGER ZONE TAB */}
                {activeTab === 'danger' && (
                  <div className="space-y-5">
                    <div>
                      <h2 className="font-serif text-xl font-bold text-rose-800">Danger Zone</h2>
                      <p className="text-xs text-[#6B756B] mt-0.5">
                        Permanent account actions with strict confirmation safeguards.
                      </p>
                    </div>

                    <div className="border border-rose-300 bg-rose-50/70 p-5 space-y-3">
                      <h3 className="text-sm font-bold text-rose-900">Delete Account (14-Day Grace Period)</h3>
                      <p className="text-xs text-rose-800 leading-relaxed">
                        Deleting your account immediately logs out all active sessions and schedules your profile for
                        permanent removal after a <strong>14-day soft-delete grace period</strong>. You must confirm
                        with your password or a verified phone OTP code.
                      </p>
                      <Button
                        type="button"
                        variant="danger"
                        onClick={() => setDeleteModalOpen(true)}
                      >
                        Request Account Deletion
                      </Button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </main>

      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Confirm Account Deletion"
        subtitle="14-Day Soft-Delete Grace Period"
      >
        <form onSubmit={handleConfirmDeleteAccount} className="space-y-4">
          <p className="text-xs text-[#6B756B]">
            Your account enters a 14-day soft-delete grace period before permanent removal.
          </p>
          {providerInfo?.hasPassword ? (
            <PasswordInput
              label="Enter Current Password"
              required
              value={deleteConfirmPassword}
              onChange={(e) => setDeleteConfirmPassword(e.target.value)}
            />
          ) : user?.phone ? (
            <div className="space-y-3">
              <Button type="button" variant="outline" size="sm" onClick={handleSendDeleteOtp}>
                Send Deletion OTP to {user.phone}
              </Button>
              {deleteDevOtp && (
                <p className="text-xs font-mono text-[#8F6408]">Dev OTP: {deleteDevOtp}</p>
              )}
              <OTPInput value={deleteOtpCode} onChange={setDeleteOtpCode} />
            </div>
          ) : (
            <p className="text-xs text-rose-700">
              Set a password or link a phone number first so we can securely confirm account ownership.
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setDeleteModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={deletingAccount}>
              Soft-Delete Account (14 Days)
            </Button>
          </div>
        </form>
      </Modal>

      <Footer />
    </div>
  )
}

export default function ProfileSettingsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F3F0EC] pt-32 text-center text-xs text-[#6B756B]">Loading settings...</div>}>
      <ProfileSettingsContent />
    </Suspense>
  )
}
