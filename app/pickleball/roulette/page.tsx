'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Navbar from '@/components/layout/Navbar'
import { ShieldAlert, ArrowLeft, Lock } from 'lucide-react'

export default function RestrictedRoulettePage() {
  const router = useRouter()
  const [checked, setChecked] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/api/admin/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return
        if (data?.authenticated && (data.user?.role === 'super_admin' || data.user?.role === 'owner' || data.user?.role === 'pickleball_admin' || data.user?.role === 'pickleball_staff')) {
          setIsAdmin(true)
          router.replace('/admin/roulette')
        } else {
          setIsAdmin(false)
        }
        setChecked(true)
      })
      .catch(() => {
        if (active) setChecked(true)
      })
    return () => {
      active = false
    }
  }, [router])

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pt-[64px] pb-16">
      <Navbar />

      <div className="mx-auto max-w-xl px-6 py-20">
        <div className="border border-[#222222]/15 bg-[#FDFBF7] p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#1E5336]/10 text-[#1E5336]">
            {checked ? <ShieldAlert size={28} /> : <Lock size={28} />}
          </div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#E1A728]">
            Admin-Only Organization Tool
          </p>
          <h1 className="mt-2 font-serif text-3xl text-[#1E5336]">
            {isAdmin ? 'Redirecting to Admin Roulette...' : 'Roulette Restricted to Administrators'}
          </h1>
          <p className="mt-3 text-xs leading-relaxed text-[#6B756B]">
            Bracket and pair organization tools are managed exclusively inside the Admin Dashboard. Public players can view finalized brackets, match schedules, and standings on the Official Tournaments portal.
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/pickleball/tournaments"
              className="inline-flex items-center gap-2 bg-[#1E5336] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#FDFBF7] hover:bg-[#153d27] transition"
            >
              <ArrowLeft size={14} /> View Official Tournaments
            </Link>
            {isAdmin && (
              <Link
                href="/admin/roulette"
                className="inline-flex items-center gap-2 border border-[#1E5336] bg-white px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#1E5336] hover:bg-[#1E5336] hover:text-white transition"
              >
                Open Admin Roulette
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
