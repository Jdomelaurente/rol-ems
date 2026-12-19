'use client'

import React, { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronDown, LogOut, Settings, CalendarCheck, Shield, Sparkles, User as UserIcon } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Avatar } from '@/components/ui/Avatar'
import { TitleBadge } from '@/components/ui/Badge'

export function NavbarAccountMenu({ onNavigate }: { onNavigate?: () => void }) {
  const { user, loading, logout, guardAuthAction, openAuthPopup } = useAuth()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const handleMyBookings = () => {
    setOpen(false)
    onNavigate?.()
    guardAuthAction({
      actionLabel: 'view My Bookings',
      pendingActionKey: 'my_bookings',
      returnTo: '/my-bookings',
      onAuthenticated: () => router.push('/my-bookings'),
    })
  }

  if (loading) {
    return <span className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">...</span>
  }

  if (!user) {
    return (
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleMyBookings}
          className="whitespace-nowrap px-2 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B756B] hover:text-[#1E5336] transition cursor-pointer"
        >
          My Bookings
        </button>
        <button
          type="button"
          onClick={() => {
            onNavigate?.()
            openAuthPopup('login')
          }}
          className="whitespace-nowrap border border-[#1E5336]/35 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#1E5336] hover:bg-[#1E5336]/5 transition cursor-pointer"
        >
          Log In
        </button>
        <button
          type="button"
          onClick={() => {
            onNavigate?.()
            openAuthPopup('signup')
          }}
          className="whitespace-nowrap bg-[#1E5336] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#FDFBF7] hover:bg-[#153b26] transition cursor-pointer"
        >
          Sign Up
        </button>
      </div>
    )
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="true"
        aria-expanded={open}
        className="flex items-center gap-2 border border-[#222222]/15 bg-white px-2.5 py-1.5 text-left hover:border-[#1E5336] transition cursor-pointer"
      >
        <Avatar src={user.avatarUrl} name={user.displayName || user.username} size="sm" />
        <div className="hidden sm:block max-w-[140px]">
          <p className="truncate text-[11px] font-bold text-[#1E5336]">
            {user.displayName || user.username || 'Account'}
          </p>
        </div>
        <ChevronDown size={12} className="text-[#6B756B]" />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1.5 z-50 w-64 border border-[#222222]/15 bg-[#FDFBF7] p-2 shadow-xl text-xs">
          <div className="border-b border-[#222222]/10 px-3 py-2.5 space-y-1">
            <p className="font-bold text-[#1E5336] truncate">
              {user.displayName || user.username}
            </p>
            <p className="text-[11px] text-[#6B756B] truncate">{user.email || user.phone}</p>
            {user.activeTitle && (
              <div className="pt-1">
                <TitleBadge
                  name={user.activeTitle.name}
                  color={user.activeTitle.color}
                  icon={user.activeTitle.icon}
                  rarity={user.activeTitle.rarity}
                />
              </div>
            )}
          </div>

          <div className="py-1 space-y-0.5">
            <button
              type="button"
              onClick={handleMyBookings}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-[#222222] hover:bg-[#1E5336]/10"
            >
              <CalendarCheck size={14} className="text-[#1E5336]" />
              <span>My Bookings</span>
            </button>

            {user.username && (
              <Link
                href={`/u/${user.username}`}
                onClick={() => {
                  setOpen(false)
                  onNavigate?.()
                }}
                className="flex items-center gap-2 px-3 py-2 text-[#222222] hover:bg-[#1E5336]/10"
              >
                <UserIcon size={14} className="text-[#1E5336]" />
                <span>Public Profile</span>
              </Link>
            )}

            <Link
              href="/profile/settings"
              onClick={() => {
                setOpen(false)
                onNavigate?.()
              }}
              className="flex items-center gap-2 px-3 py-2 text-[#222222] hover:bg-[#1E5336]/10"
            >
              <Settings size={14} className="text-[#1E5336]" />
              <span>Profile Settings</span>
            </Link>

            {(user.role === 'creator' || user.role === 'admin') && (
              <Link
                href="/creator"
                onClick={() => {
                  setOpen(false)
                  onNavigate?.()
                }}
                className="flex items-center gap-2 px-3 py-2 text-sky-800 hover:bg-sky-50"
              >
                <Sparkles size={14} />
                <span>Creator Dashboard</span>
              </Link>
            )}

            {user.role === 'admin' && (
              <>
                <Link
                  href="/admin/dashboard"
                  onClick={() => {
                    setOpen(false)
                    onNavigate?.()
                  }}
                  className="flex items-center gap-2 px-3 py-2 text-[#8F6408] hover:bg-[#E1A728]/15"
                >
                  <Shield size={14} />
                  <span>Admin Dashboard</span>
                </Link>
                <Link
                  href="/admin/users"
                  onClick={() => {
                    setOpen(false)
                    onNavigate?.()
                  }}
                  className="flex items-center gap-2 px-3 py-2 text-[#8F6408] hover:bg-[#E1A728]/15"
                >
                  <Shield size={14} />
                  <span>Users &amp; RBAC Panel</span>
                </Link>
              </>
            )}
          </div>

          <div className="border-t border-[#222222]/10 pt-1">
            <button
              type="button"
              onClick={async () => {
                setOpen(false)
                onNavigate?.()
                await logout()
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-rose-700 hover:bg-rose-50"
            >
              <LogOut size={14} />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
