'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import AdminSidebar from '@/components/admin/AdminSidebar'
import { ShieldAlert, ArrowLeft } from 'lucide-react'

const STORAGE_KEY = 'rolems-admin-sidebar-collapsed'

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [collapsed, setCollapsed] = useState(false)
  const [isVerifying, setIsVerifying] = useState(pathname !== '/admin/login')
  const [authError, setAuthError] = useState<string | null>(null)

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored === '1') setCollapsed(true)
  }, [])

  useEffect(() => {
    if (pathname === '/admin/login') {
      setIsVerifying(false)
      setAuthError(null)
      return
    }

    let isMounted = true
    const checkAuth = async () => {
      try {
        const res = await fetch('/api/admin/me', { cache: 'no-store' })
        if (!isMounted) return
        if (!res.ok) {
          router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`)
          return
        }
        const data = await res.json()
        const allowedRoles = ['owner', 'super_admin', 'pickleball_admin', 'pickleball_staff']
        if (!allowedRoles.includes(data.role)) {
          setAuthError('Access Denied. The Admin Dashboard is restricted to authorized owners and administrators only.')
          setIsVerifying(false)
          return
        }
        setIsVerifying(false)
      } catch {
        if (isMounted) {
          setIsVerifying(false)
        }
      }
    }

    checkAuth()
    return () => {
      isMounted = false
    }
  }, [pathname, router])

  const toggle = () => {
    setCollapsed((prev) => {
      const next = !prev
      window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
      return next
    })
  }

  if (pathname === '/admin/login') {
    return <div className="min-h-screen bg-[#F3F0EC]">{children}</div>
  }

  if (authError) {
    return (
      <div className="min-h-screen bg-[#F3F0EC] flex items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-[#FDFBF7] border border-rose-300 rounded-xl p-8 shadow-md space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-100 flex items-center justify-center mx-auto text-rose-700">
            <ShieldAlert size={26} />
          </div>
          <h2 className="font-serif text-2xl text-[#1E5336]">Restricted Access</h2>
          <p className="text-xs text-[#6B756B] leading-relaxed">
            {authError}
          </p>
          <div className="pt-4 border-t border-[#222222]/10 flex flex-col gap-2">
            <Link
              href="/pickleball/tournament/queue"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded bg-[#1E5336] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#153b26] transition"
            >
              <ArrowLeft size={14} /> Back to User Dashboard
            </Link>
            <Link
              href="/admin/login"
              className="w-full text-center text-xs font-semibold text-[#6B756B] hover:text-[#1E5336] underline py-1"
            >
              Sign in with Owner Account
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (isVerifying) {
    return (
      <div className="min-h-screen bg-[#F3F0EC] flex items-center justify-center">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#1E5336]">
          <span className="h-4 w-4 rounded-full border-2 border-[#1E5336] border-t-transparent animate-spin" />
          <span>Verifying Owner Credentials...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#F3F0EC]">
      <AdminSidebar collapsed={collapsed} onToggle={toggle} />
      <div
        className={`min-h-screen pt-14 transition-[padding] duration-300 md:pt-0 ${
          collapsed ? 'md:pl-16' : 'md:pl-64'
        }`}
      >
        {children}
      </div>
    </div>
  )
}
