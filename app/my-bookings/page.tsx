'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import { useAuth } from '@/context/AuthContext'
import { Loader } from '@/components/ui/Loader'
import { Toast } from '@/components/ui/Toast'
import { Badge, TitleBadge } from '@/components/ui/Badge'
import { CalendarCheck, ShoppingBag, Disc, ArrowRight } from 'lucide-react'

export default function MyBookingsPage() {
  const { user, loading: authLoading } = useAuth()
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [bookings, setBookings] = useState<any[]>([])
  const [reservations, setReservations] = useState<any[]>([])
  const [shopOrders, setShopOrders] = useState<any[]>([])

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      setLoading(false)
      return
    }
    let active = true
    fetch('/api/bookings/my', { cache: 'no-store' })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!active) return
        if (!ok) {
          setErrorMsg(data.error || 'Could not load your bookings.')
          return
        }
        setBookings(Array.isArray(data.bookings) ? data.bookings : [])
        setReservations(Array.isArray(data.reservations) ? data.reservations : [])
        setShopOrders(Array.isArray(data.shopOrders) ? data.shopOrders : [])
      })
      .catch(() => {
        if (active) setErrorMsg('Network error loading your bookings.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [authLoading, user])

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] flex flex-col">
      <Header />

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 pt-32 pb-16 lg:px-10 space-y-8">
        <div className="border-b border-[#222222]/15 pb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#E1A728]">
              Member Portal
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <h1 className="font-serif text-3xl text-[#1E5336] sm:text-4xl">My Bookings</h1>
              {user?.activeTitle && (
                <TitleBadge
                  name={user.activeTitle.name}
                  color={user.activeTitle.color}
                  icon={user.activeTitle.icon}
                  rarity={user.activeTitle.rarity}
                />
              )}
            </div>
            <p className="mt-1 text-xs text-[#6B756B]">
              Signed in as <strong className="text-[#1E5336]">{user?.displayName || user?.email}</strong>
            </p>
          </div>
          <Link
            href="/home#facilities"
            className="inline-flex items-center gap-2 bg-[#1E5336] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#153b26]"
          >
            New Booking <ArrowRight size={14} />
          </Link>
        </div>

        {errorMsg && <Toast variant="error" message={errorMsg} />}

        {authLoading || loading ? (
          <Loader label="Loading your reservations & orders..." />
        ) : bookings.length === 0 && reservations.length === 0 && shopOrders.length === 0 ? (
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-12 text-center space-y-3">
            <CalendarCheck className="mx-auto text-[#1E5336]/50" size={32} />
            <h2 className="font-serif text-2xl text-[#1E5336]">No bookings yet</h2>
            <p className="text-xs text-[#6B756B]">
              Reserve a cottage, badminton court, pickleball court, or Pro Shop item to see it here.
            </p>
            <div className="pt-2">
              <Link
                href="/home#facilities"
                className="inline-block bg-[#1E5336] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white"
              >
                Explore Facilities
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {bookings.length > 0 && (
              <section className="space-y-3">
                <h2 className="flex items-center gap-2 font-serif text-2xl text-[#1E5336]">
                  <CalendarCheck size={18} /> Resort &amp; Facility Bookings ({bookings.length})
                </h2>
                <div className="grid gap-4 md:grid-cols-2">
                  {bookings.map((b) => (
                    <div key={b.id} className="border border-[#222222]/15 bg-[#FDFBF7] p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-[#1E5336]">{b.reference}</span>
                        <Badge variant={b.status === 'confirmed' ? 'success' : 'warning'}>
                          {b.status}
                        </Badge>
                      </div>
                      <p className="font-serif text-lg text-[#222222]">{b.itemName}</p>
                      <p className="text-[#6B756B]">
                        {b.date} · {b.time} · ₱{Number(b.amount || 0).toLocaleString()}
                      </p>
                      <Link
                        href={`/booking/receipt?ref=${encodeURIComponent(b.reference)}`}
                        className="inline-block pt-1 font-bold underline text-[#1E5336]"
                      >
                        View Receipt →
                      </Link>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {reservations.length > 0 && (
              <section className="space-y-3">
                <h2 className="flex items-center gap-2 font-serif text-2xl text-[#1E5336]">
                  <Disc size={18} /> Pickleball Court Reservations ({reservations.length})
                </h2>
                <div className="grid gap-4 md:grid-cols-2">
                  {reservations.map((r) => (
                    <div key={r.id} className="border border-[#222222]/15 bg-[#FDFBF7] p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-[#1E5336]">{r.bookingReference || r.id}</span>
                        <Badge variant="success">{r.bookingStatus}</Badge>
                      </div>
                      <p className="font-serif text-lg text-[#222222]">{r.court}</p>
                      <p className="text-[#6B756B]">
                        {r.date} · {r.time} ({r.duration} hr) · ₱{Number(r.total || 0).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {shopOrders.length > 0 && (
              <section className="space-y-3">
                <h2 className="flex items-center gap-2 font-serif text-2xl text-[#1E5336]">
                  <ShoppingBag size={18} /> Pro Shop Orders ({shopOrders.length})
                </h2>
                <div className="grid gap-4 md:grid-cols-2">
                  {shopOrders.map((ord) => (
                    <div key={ord.id} className="border border-[#222222]/15 bg-[#FDFBF7] p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-[#1E5336]">{ord.orderNumber}</span>
                        <Badge variant={ord.status === 'Cancelled' ? 'danger' : 'user'}>
                          {ord.status}
                        </Badge>
                      </div>
                      <div className="space-y-0.5 text-[#222222]">
                        {(ord.items || []).map((l: any, idx: number) => (
                          <div key={idx}>
                            {l.quantity}× {l.productName} {l.variant ? `(${l.variant})` : ''}
                          </div>
                        ))}
                      </div>
                      <p className="font-bold text-[#1E5336]">
                        Total: ₱{Number(ord.totalAmount || 0).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      <Footer />
    </div>
  )
}
