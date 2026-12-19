'use client'

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { Lock } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/ActionButton'
import { WelcomeAuthPopup } from '@/components/auth/WelcomeAuthPopup'

export type AuthUserProfileSummary = {
  id: string
  email: string | null
  emailVerified: boolean
  phone: string | null
  phoneVerified: boolean
  role: 'admin' | 'creator' | 'user'
  status: 'active' | 'suspended' | 'deleted'
  mustChangePassword: boolean
  twoFactorEnabled: boolean
  twoFactorMethod: string | null
  username: string | null
  displayName: string | null
  avatarUrl: string | null
  coverBannerUrl: string | null
  bio: string | null
  activeTitle: {
    id: string
    slug: string
    name: string
    color: string
    icon: string | null
    rarity: string
  } | null
  titles: {
    id: string
    slug: string
    name: string
    color: string
    icon: string | null
    rarity: string
  }[]
  providers: string[]
  hasPassword: boolean
}

type PendingGuardPrompt = {
  actionLabel: string
  returnTo: string
  pendingActionKey?: string
}

interface AuthContextType {
  user: AuthUserProfileSummary | null
  loading: boolean
  refreshAuth: () => Promise<AuthUserProfileSummary | null>
  logout: () => Promise<void>
  logoutAll: () => Promise<void>
  authPopupOpen: boolean
  authPopupMode: 'login' | 'signup'
  authPopupReason: string | null
  openAuthPopup: (mode?: 'login' | 'signup', reason?: string | null) => void
  closeAuthPopup: () => void
  completePopupAuth: () => void
  guardAuthAction: (params: {
    actionLabel: string
    pendingActionKey?: string
    returnTo?: string
    onAuthenticated: () => void
  }) => void
  consumePendingAction: (expectedKey: string) => boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

const PENDING_ACTION_STORAGE_KEY = 'rol_ems_pending_auth_action'

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()

  const [user, setUser] = useState<AuthUserProfileSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [guardPrompt, setGuardPrompt] = useState<PendingGuardPrompt | null>(null)

  const [authPopupOpen, setAuthPopupOpen] = useState(false)
  const [authPopupMode, setAuthPopupMode] = useState<'login' | 'signup'>('login')
  const [authPopupReason, setAuthPopupReason] = useState<string | null>(null)
  const pendingCallbackRef = useRef<(() => void) | null>(null)
  const pendingReturnToRef = useRef<string | null>(null)
  const refreshInFlightRef = useRef<Promise<AuthUserProfileSummary | null> | null>(null)

  const refreshAuth = useCallback(async (): Promise<AuthUserProfileSummary | null> => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current
    }

    const runRefresh = (async () => {
      try {
        let res = await fetch('/api/auth/me', { cache: 'no-store' })
        let data = await res.json().catch(() => null)

        if (res.status === 401 && data?.canRefresh) {
          const refRes = await fetch('/api/auth/refresh', { method: 'POST' })
          if (refRes.ok) {
            res = await fetch('/api/auth/me', { cache: 'no-store' })
            data = await res.json().catch(() => null)
          }
        }

        if (!res.ok) {
          setUser(null)
          return null
        }

        const nextUser = data?.user || null
        setUser(nextUser)
        return nextUser
      } catch {
        return null
      } finally {
        setLoading(false)
        refreshInFlightRef.current = null
      }
    })()

    refreshInFlightRef.current = runRefresh
    return runRefresh
  }, [])

  useEffect(() => {
    void refreshAuth()
  }, [refreshAuth])

  const logout = useCallback(async () => {
    await Promise.allSettled([
      fetch('/api/auth/logout', { method: 'POST' }),
      fetch('/api/admin/logout', { method: 'POST' }),
    ])
    setUser(null)
    router.refresh()
  }, [router])

  const logoutAll = useCallback(async () => {
    await fetch('/api/auth/logout-all', { method: 'POST' }).catch(() => {})
    setUser(null)
    router.push('/login')
  }, [router])

  const openAuthPopup = useCallback(
    (mode: 'login' | 'signup' = 'login', reason: string | null = null) => {
      setAuthPopupMode(mode)
      if (reason !== undefined) setAuthPopupReason(reason)
      setAuthPopupOpen(true)
    },
    []
  )

  const closeAuthPopup = useCallback(() => {
    setAuthPopupOpen(false)
    setAuthPopupReason(null)
    pendingCallbackRef.current = null
    pendingReturnToRef.current = null
  }, [])

  const completePopupAuth = useCallback(() => {
    const cb = pendingCallbackRef.current
    const ret = pendingReturnToRef.current
    setAuthPopupOpen(false)
    setAuthPopupReason(null)
    pendingCallbackRef.current = null
    pendingReturnToRef.current = null
    if (cb) {
      cb()
    } else if (ret && ret.startsWith('/') && !ret.startsWith('//')) {
      router.push(ret)
    }
  }, [router])

  const guardAuthAction = useCallback(
    (params: {
      actionLabel: string
      pendingActionKey?: string
      returnTo?: string
      onAuthenticated: () => void
    }) => {
      const currentPath =
        params.returnTo ||
        (typeof window !== 'undefined'
          ? window.location.pathname + window.location.search
          : pathname || '/home')

      if (user) {
        if (user.mustChangePassword) {
          router.push(`/force-change-password?next=${encodeURIComponent(currentPath)}`)
          return
        }
        params.onAuthenticated()
        return
      }

      pendingCallbackRef.current = params.onAuthenticated
      pendingReturnToRef.current = currentPath

      if (typeof window !== 'undefined') {
        try {
          sessionStorage.setItem(
            PENDING_ACTION_STORAGE_KEY,
            JSON.stringify({
              returnTo: currentPath,
              action: params.pendingActionKey || '',
              ts: Date.now(),
            })
          )
        } catch {
          // ignore
        }
      }

      // Open the transparent Log In / Sign Up popup directly ("Please log in to continue")
      setAuthPopupMode('login')
      setAuthPopupReason(params.actionLabel)
      setAuthPopupOpen(true)
    },
    [user, pathname, router]
  )

  const consumePendingAction = useCallback((expectedKey: string): boolean => {
    if (typeof window === 'undefined') return false
    try {
      const urlParams = new URLSearchParams(window.location.search)
      if (urlParams.get('resumeAction') === expectedKey) {
        sessionStorage.removeItem(PENDING_ACTION_STORAGE_KEY)
        return true
      }
      const raw = sessionStorage.getItem(PENDING_ACTION_STORAGE_KEY)
      if (!raw) return false
      const parsed = JSON.parse(raw)
      if (parsed?.action === expectedKey && Date.now() - Number(parsed.ts || 0) < 30 * 60 * 1000) {
        sessionStorage.removeItem(PENDING_ACTION_STORAGE_KEY)
        return true
      }
    } catch {
      // ignore
    }
    return false
  }, [])

  const contextValue = useMemo(
    () => ({
      user,
      loading,
      refreshAuth,
      logout,
      logoutAll,
      authPopupOpen,
      authPopupMode,
      authPopupReason,
      openAuthPopup,
      closeAuthPopup,
      completePopupAuth,
      guardAuthAction,
      consumePendingAction,
    }),
    [
      user,
      loading,
      refreshAuth,
      logout,
      logoutAll,
      authPopupOpen,
      authPopupMode,
      authPopupReason,
      openAuthPopup,
      closeAuthPopup,
      completePopupAuth,
      guardAuthAction,
      consumePendingAction,
    ]
  )

  return (
    <AuthContext.Provider value={contextValue}>
      {children}

      <WelcomeAuthPopup />

      {/* Global "Please log in to continue" Guard Modal */}
      <Modal
        open={Boolean(guardPrompt)}
        onClose={() => {
          setGuardPrompt(null)
          pendingCallbackRef.current = null
          pendingReturnToRef.current = null
        }}
        title="Please log in to continue"
        subtitle="Account Required"
      >
        <div className="space-y-4 text-xs text-[#222222]">
          <div className="flex items-start gap-3 rounded-lg border border-[#1E5336]/20 bg-white/75 p-3.5">
            <Lock size={18} className="mt-0.5 shrink-0 text-[#1E5336]" />
            <p className="leading-5 text-[#222222]">
              You can browse all listings and prices freely as a guest, but signing in is required to{' '}
              <strong className="text-[#1E5336]">{guardPrompt?.actionLabel}</strong>. After logging in, you&apos;ll continue right where you left off.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <Button
              type="button"
              fullWidth
              className="rounded-lg"
              onClick={() => {
                if (!guardPrompt) return
                const reason = guardPrompt.actionLabel
                setGuardPrompt(null)
                openAuthPopup('login', reason)
              }}
            >
              Log In to Continue
            </Button>
            <Button
              type="button"
              variant="outline"
              fullWidth
              className="rounded-lg"
              onClick={() => {
                if (!guardPrompt) return
                const reason = guardPrompt.actionLabel
                setGuardPrompt(null)
                openAuthPopup('signup', reason)
              }}
            >
              Create Account
            </Button>
          </div>
        </div>
      </Modal>
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}
