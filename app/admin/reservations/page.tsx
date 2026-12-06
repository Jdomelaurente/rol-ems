'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { Reservation } from '@/lib/data'
import { courts as defaultCourts } from '@/lib/data'
import { usePickleball } from '@/context/PickleballContext'
import { calculateEndTime, isCourtSlotOverlapping, toIso } from '@/lib/booking-overlap'
import {
  AlertCircle,
  CalendarCheck,
  CalendarDays,
  Check,
  CreditCard,
  ExternalLink,
  Filter,
  Pencil,
  Printer,
  QrCode,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'

const timeSlots = ['7:00 AM', '8:00 AM', '9:00 AM', '10:00 AM', '11:00 AM', '12:00 PM', '1:00 PM', '2:00 PM', '3:00 PM', '4:00 PM', '5:00 PM', '6:00 PM', '7:00 PM', '8:00 PM']

const paymentBadge = (status: Reservation['paymentStatus']) => {
  if (status === 'paid') return 'border-[#1E5336]/30 bg-[#1E5336]/10 text-[#1E5336]'
  if (status === 'cancelled') return 'border-rose-500/30 bg-rose-50 text-rose-700'
  return 'border-[#E1A728]/50 bg-[#E1A728]/10 text-[#8a6412]'
}

const bookingBadge = (status: Reservation['bookingStatus']) => {
  if (status === 'confirmed') return 'border-[#1E5336]/30 bg-[#1E5336]/10 text-[#1E5336]'
  if (status === 'cancelled') return 'border-rose-500/30 bg-rose-50 text-rose-700'
  if (status === 'in-progress') return 'border-blue-500/30 bg-blue-50 text-blue-700'
  return 'border-[#E1A728]/50 bg-[#E1A728]/10 text-[#8a6412]'
}

export default function AdminReservationsPage() {
  const { reservations, openPlaySessions, updateReservation, cancelReservation } = usePickleball()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('All')
  const [editingRes, setEditingRes] = useState<Reservation | null>(null)
  const [viewingIdRes, setViewingIdRes] = useState<Reservation | null>(null)
  const [editError, setEditError] = useState('')

  // Form states for modal
  const [editCourt, setEditCourt] = useState('')
  const [editDate, setEditDate] = useState('')
  const [editTime, setEditTime] = useState('')
  const [editDuration, setEditDuration] = useState(1)
  const [editCustomerName, setEditCustomerName] = useState('')
  const [editPaymentStatus, setEditPaymentStatus] = useState<'paid' | 'pending' | 'cancelled'>('pending')
  const [editBookingStatus, setEditBookingStatus] = useState<Reservation['bookingStatus']>('pending')

  const todayIso = toIso(new Date())
  const activeReservations = reservations.filter((r) => r.bookingStatus !== 'cancelled')
  const todayCount = activeReservations.filter((r) => r.date === todayIso).length
  const pendingCount = activeReservations.filter((r) => r.bookingStatus === 'pending').length
  const unpaidCount = activeReservations.filter((r) => r.paymentStatus !== 'paid').length
  const cancelledCount = reservations.filter(
    (r) => r.bookingStatus === 'cancelled' || r.paymentStatus === 'cancelled',
  ).length

  const filtered = reservations
    .filter((r) => {
      const matchesSearch =
        r.customerName.toLowerCase().includes(search.toLowerCase()) ||
        r.bookingId.toLowerCase().includes(search.toLowerCase()) ||
        r.court.toLowerCase().includes(search.toLowerCase())

      const matchesStatus =
        statusFilter === 'All' ||
        r.bookingStatus === statusFilter.toLowerCase() ||
        r.paymentStatus === statusFilter.toLowerCase()

      return matchesSearch && matchesStatus
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

  const openEditModal = (r: Reservation) => {
    setEditingRes(r)
    setEditCourt(r.court)
    setEditDate(r.date)
    setEditTime(r.time)
    setEditDuration(r.duration || 1)
    setEditCustomerName(r.customerName)
    setEditPaymentStatus(r.paymentStatus)
    setEditBookingStatus(r.bookingStatus)
    setEditError('')
  }

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingRes) return
    setEditError('')

    const newEndT = calculateEndTime(editTime, editDuration)
    const targetCourtClean = editCourt.toLowerCase().trim()

    // 1. Check double booking against other reservations
    const conflictingRes = reservations.find((r) => {
      if (r.id === editingRes.id || r.bookingStatus === 'cancelled') return false
      const rCourtClean = r.court.toLowerCase().trim()
      const sameCourt = rCourtClean === targetCourtClean || rCourtClean.includes(targetCourtClean) || targetCourtClean.includes(rCourtClean)
      if (!sameCourt) return false

      const existingEndT = calculateEndTime(r.time, r.duration || 1)
      return isCourtSlotOverlapping(editDate, editTime, newEndT, r.date, r.time, existingEndT)
    })

    if (conflictingRes && editBookingStatus !== 'cancelled') {
      setEditError(`Double booking conflict: ${editCourt} is already reserved by ${conflictingRes.customerName} on ${editDate} from ${conflictingRes.time} to ${calculateEndTime(conflictingRes.time, conflictingRes.duration)}.`)
      return
    }

    // 2. Check double booking against active Open Play sessions
    const conflictingOpenPlay = openPlaySessions.find((s) => {
      if (s.status === 'cancelled') return false
      const sCourtClean = s.court.toLowerCase().trim()
      const sameCourt = sCourtClean === targetCourtClean || sCourtClean.includes(targetCourtClean) || targetCourtClean.includes(sCourtClean)
      if (!sameCourt) return false

      return isCourtSlotOverlapping(editDate, editTime, newEndT, s.date, s.startTime, s.endTime)
    })

    if (conflictingOpenPlay && editBookingStatus !== 'cancelled') {
      setEditError(`Conflict with Open Play session on ${editCourt} (${editDate}, ${conflictingOpenPlay.startTime} – ${conflictingOpenPlay.endTime}).`)
      return
    }

    updateReservation(editingRes.id, {
      court: editCourt,
      date: editDate,
      time: editTime,
      duration: editDuration,
      customerName: editCustomerName,
      paymentStatus: editPaymentStatus,
      bookingStatus: editBookingStatus,
    })

    if (editingRes.bookingId) {
      fetch(`/api/bookings/${encodeURIComponent(editingRes.bookingId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: editBookingStatus === 'cancelled' ? 'cancelled' : editPaymentStatus === 'paid' ? 'confirmed' : editBookingStatus,
        }),
      }).catch((err) => console.warn('Sync booking table failed:', err))
    }

    setEditingRes(null)
  }

  const handleQuickConfirm = (r: Reservation) => {
    updateReservation(r.id, { bookingStatus: 'confirmed' })
    if (r.bookingId) {
      fetch(`/api/bookings/${encodeURIComponent(r.bookingId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'confirmed' }),
      }).catch(() => {})
    }
  }

  const handleQuickPay = (r: Reservation) => {
    updateReservation(r.id, { paymentStatus: 'paid', bookingStatus: 'confirmed' })
    if (r.bookingId) {
      fetch(`/api/bookings/${encodeURIComponent(r.bookingId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'confirmed' }),
      }).catch(() => {})
    }
  }

  const handleQuickCancel = (r: Reservation) => {
    cancelReservation(r.id)
    if (r.bookingId) {
      fetch(`/api/bookings/${encodeURIComponent(r.bookingId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'cancelled' }),
      }).catch(() => {})
    }
  }

  const printStandee = () => {
    const origin = window.location.origin
    const qr = `${origin}/api/pickleball/standee-qr`
    const page = window.open('', '_blank', 'width=640,height=900')
    if (!page) return
    page.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>ROL-EMS · Scan to book a court</title>
    <style>
      @page { size: A5 portrait; margin: 0; }
      * { box-sizing: border-box; }
      body {
        margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
        font-family: ui-serif, Georgia, "Times New Roman", serif; background: #FDFBF7; color: #1E5336;
      }
      .card { width: 100%; max-width: 420px; padding: 40px 32px; text-align: center; border: 2px solid #1E5336; }
      .eyebrow { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 10px; letter-spacing: .22em; text-transform: uppercase; color: #E1A728; }
      h1 { font-size: 40px; line-height: .95; margin: 10px 0 0; letter-spacing: -.04em; }
      .sub { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 12px; color: #6B756B; margin-top: 10px; line-height: 1.6; }
      img { width: 280px; height: 280px; margin: 26px auto 10px; display: block; }
      .url { font-family: ui-monospace, monospace; font-size: 10px; color: #6B756B; word-break: break-all; }
      .brand { margin-top: 22px; font-size: 11px; letter-spacing: .18em; text-transform: uppercase; font-family: ui-sans-serif, system-ui, sans-serif; }
      .brand span { color: #E1A728; }
    </style>
  </head>
  <body>
    <div class="card">
      <p class="eyebrow">Pickleball</p>
      <h1>Scan to book a court</h1>
      <p class="sub">Point your phone camera at the code.<br />Choose a court and time, then reserve it in minutes.</p>
      <img src="${qr}" alt="QR code to the pickleball booking page" />
      <p class="url">${origin}/pickleball/booking</p>
      <p class="brand">ROL-EMS <span>×</span> REBAR</p>
    </div>
  </body>
</html>`)
    page.document.close()
    page.focus()
    setTimeout(() => page.print(), 500)
  }

  return (
    <div className="min-h-screen bg-[#F3F0EC] pb-16 text-[#222222]">
      <section className="border-b border-[#222222]/10 bg-[#FDFBF7] px-6 py-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#E1A728]">Pickleball</p>
            <h1 className="mt-1 font-serif text-4xl text-[#1E5336]">Reservations &amp; court bookings</h1>
            <p className="mt-2 max-w-xl text-xs leading-5 text-[#6B756B]">
              Approve bookings, confirm payments, reassign courts and schedules, and manage
              reservation history.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/courts"
              className="flex items-center gap-2 border border-[#222222]/20 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B756B] transition hover:border-[#1E5336] hover:text-[#1E5336]"
            >
              <CalendarDays size={14} /> Court schedule
            </Link>
            <Link
              href="/pickleball/booking"
              target="_blank"
              className="flex items-center gap-2 border border-[#1E5336] px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#1E5336] transition hover:bg-[#1E5336] hover:text-[#FDFBF7]"
            >
              <ExternalLink size={14} /> Preview guest view
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-8">
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Arrivals today</p>
            <p className="mt-1 font-serif text-3xl text-[#1E5336]">{todayCount}</p>
          </div>
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Awaiting confirmation</p>
            <p className="mt-1 font-serif text-3xl text-[#E1A728]">{pendingCount}</p>
          </div>
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Unpaid</p>
            <p className="mt-1 font-serif text-3xl text-rose-700">{unpaidCount}</p>
          </div>
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Total reservations</p>
            <p className="mt-1 font-serif text-3xl text-[#222222]">{activeReservations.length}</p>
            <p className="mt-1 text-[10px] text-[#6B756B]">{cancelledCount} cancelled</p>
          </div>
        </div>

        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <Filter size={14} className="mr-1 text-[#6B756B]" />
            {['All', 'Confirmed', 'Pending', 'Paid', 'Cancelled'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`border px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.12em] transition ${
                  statusFilter === st
                    ? 'border-[#1E5336] bg-[#1E5336] text-[#FDFBF7]'
                    : 'border-[#222222]/15 bg-[#FDFBF7] text-[#6B756B] hover:border-[#1E5336] hover:text-[#1E5336]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <label className="flex w-full items-center gap-2 border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 lg:w-72">
            <Search size={14} className="text-[#6B756B]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reference, name, court"
              className="w-full bg-transparent text-xs outline-none placeholder:text-[#6B756B]/60"
            />
          </label>
        </div>

        <div className="overflow-x-auto border border-[#222222]/15 bg-[#FDFBF7]">
          <table className="w-full min-w-[980px] text-left text-xs">
            <thead className="border-b border-[#222222]/10 bg-[#F3F0EC]/60 text-[10px] uppercase tracking-[0.12em] text-[#6B756B]">
              <tr>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Guest</th>
                <th className="px-4 py-3">Court</th>
                <th className="px-4 py-3">Schedule</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#222222]/10">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-[#6B756B]">
                    <CalendarCheck size={22} className="mx-auto mb-2 text-[#E1A728]" />
                    No reservations match this view yet.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const endT = calculateEndTime(r.time, r.duration || 1)
                  const receiptUrl = r.paymentReceiptUrl || r.validIdUrl
                  return (
                    <tr key={r.id} className="align-top transition hover:bg-[#F3F0EC]/50">
                      <td className="px-4 py-3">
                        <p className="font-mono font-bold text-[#1E5336]">{r.bookingId}</p>
                        <p className="mt-0.5 text-[10px] text-[#6B756B]">
                          {r.players} player{r.players === 1 ? '' : 's'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#222222]">{r.customerName}</p>
                        {r.customerPhone && (
                          <p className="mt-0.5 text-[10px] text-[#6B756B]">{r.customerPhone}</p>
                        )}
                        {r.customerEmail && (
                          <p className="mt-0.5 break-all text-[10px] text-[#6B756B]">{r.customerEmail}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#1E5336]">{r.court}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#222222]">{r.date}</p>
                        <p className="mt-0.5 text-[10px] text-[#6B756B]">
                          {r.time} – {endT} ({r.duration || 1}h)
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-[#222222]">{r.paymentMethod}</p>
                        <span
                          className={`mt-1 inline-block border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] ${paymentBadge(
                            r.paymentStatus,
                          )}`}
                        >
                          {r.paymentStatus}
                        </span>
                        {receiptUrl && (
                          <button
                            type="button"
                            onClick={() => setViewingIdRes(r)}
                            className="mt-2 flex items-center gap-1 border border-[#1E5336]/30 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.1em] text-[#1E5336] transition hover:bg-[#1E5336] hover:text-[#FDFBF7]"
                          >
                            <CreditCard size={11} /> Receipt
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#1E5336]">₱{r.total.toLocaleString()}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block border px-2 py-1 text-[9px] font-bold uppercase tracking-[0.1em] ${bookingBadge(
                            r.bookingStatus,
                          )}`}
                        >
                          {r.bookingStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {r.bookingStatus !== 'confirmed' && (
                            <button
                              onClick={() => handleQuickConfirm(r)}
                              title="Confirm booking"
                              aria-label={`Confirm booking ${r.bookingId}`}
                              className="inline-flex h-7 w-7 items-center justify-center border border-[#1E5336]/30 text-[#1E5336] transition hover:bg-[#1E5336] hover:text-[#FDFBF7]"
                            >
                              <Check size={13} />
                            </button>
                          )}
                          {r.paymentStatus !== 'paid' && (
                            <button
                              onClick={() => handleQuickPay(r)}
                              title="Mark as paid"
                              aria-label={`Mark ${r.bookingId} as paid`}
                              className="inline-flex h-7 w-7 items-center justify-center border border-[#E1A728]/50 text-[#8a6412] transition hover:bg-[#E1A728] hover:text-white"
                            >
                              <CreditCard size={13} />
                            </button>
                          )}
                          <button
                            onClick={() => openEditModal(r)}
                            title="Edit reservation"
                            aria-label={`Edit reservation ${r.bookingId}`}
                            className="inline-flex h-7 w-7 items-center justify-center border border-[#1E5336]/30 text-[#1E5336] transition hover:bg-[#1E5336] hover:text-[#FDFBF7]"
                          >
                            <Pencil size={13} />
                          </button>
                          {r.bookingStatus !== 'cancelled' && (
                            <button
                              onClick={() => handleQuickCancel(r)}
                              title="Cancel reservation"
                              aria-label={`Cancel reservation ${r.bookingId}`}
                              className="inline-flex h-7 w-7 items-center justify-center border border-rose-500/40 text-rose-700 transition hover:bg-rose-700 hover:text-white"
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col items-center justify-between gap-3 border border-t-0 border-[#222222]/15 bg-[#FDFBF7] px-4 py-3 sm:flex-row">
          <p className="text-[10px] uppercase tracking-[0.12em] text-[#6B756B]">
            Showing {filtered.length} of {reservations.length} reservations
          </p>
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#1E5336]">
            {activeReservations.length} active · {cancelledCount} cancelled
          </p>
        </div>

        <div className="mt-8 grid gap-4 border border-[#222222]/15 bg-[#FDFBF7] p-5 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#1E5336]/20 bg-[#1E5336]/5 text-[#1E5336]">
              <QrCode size={20} />
            </div>
            <div>
              <p className="font-serif text-xl text-[#1E5336]">Venue QR standee</p>
              <p className="mt-1 max-w-xl text-xs leading-5 text-[#6B756B]">
                Print this code and place it at the counter and court entrance. Guests scan it,
                pick a court and time, and the booking appears in this list.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <img
              src="/api/pickleball/standee-qr"
              alt="Scan to book a pickleball court QR code"
              className="h-24 w-24 border border-[#222222]/10 bg-white p-1"
            />
            <div className="flex flex-col gap-2">
              <Link
                href="/pickleball/booking?src=qr"
                target="_blank"
                className="flex items-center gap-2 border border-[#1E5336] px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#1E5336] transition hover:bg-[#1E5336] hover:text-[#FDFBF7]"
              >
                <ExternalLink size={13} /> Preview guest view
              </Link>
              <button
                onClick={printStandee}
                className="flex items-center gap-2 bg-[#1E5336] px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#FDFBF7] transition hover:bg-[#153d27]"
              >
                <Printer size={13} /> Print standee
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Admin Edit Reservation Modal */}
      {editingRes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#E1A728]">Admin controls</p>
                <h3 className="font-serif text-2xl font-bold text-[#1E5336]">
                  Edit reservation {editingRes.bookingId}
                </h3>
              </div>
              <button
                onClick={() => setEditingRes(null)}
                className="text-[#6B756B] transition hover:text-[#222222]"
                aria-label="Close edit modal"
              >
                <X size={20} />
              </button>
            </div>

            {editError && (
              <div className="mb-4 flex items-center gap-2 border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertCircle size={16} className="shrink-0 text-rose-600" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-[#6B756B]">Customer name</label>
                <input
                  type="text"
                  value={editCustomerName}
                  onChange={(e) => setEditCustomerName(e.target.value)}
                  required
                  className="w-full border border-[#222222]/20 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-[#1E5336]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-[#6B756B]">Assigned court</label>
                  <select
                    value={editCourt}
                    onChange={(e) => setEditCourt(e.target.value)}
                    className="w-full border border-[#222222]/20 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-[#1E5336]"
                  >
                    {defaultCourts.map((c) => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-[#6B756B]">Reservation date</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    required
                    className="w-full border border-[#222222]/20 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-[#1E5336]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-[#6B756B]">Start time</label>
                  <select
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                    className="w-full border border-[#222222]/20 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-[#1E5336]"
                  >
                    {timeSlots.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-[#6B756B]">Duration (hours)</label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={editDuration}
                    onChange={(e) => setEditDuration(parseInt(e.target.value, 10) || 1)}
                    required
                    className="w-full border border-[#222222]/20 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-[#1E5336]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between border border-[#222222]/10 bg-[#F3F0EC] p-2.5 font-bold text-[#1E5336]">
                <span>Calculated end time:</span>
                <span>{calculateEndTime(editTime, editDuration)}</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-[#6B756B]">Payment status</label>
                  <select
                    value={editPaymentStatus}
                    onChange={(e) => setEditPaymentStatus(e.target.value as 'paid' | 'pending' | 'cancelled')}
                    className="w-full border border-[#222222]/20 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-[#1E5336]"
                  >
                    <option value="pending">Pending</option>
                    <option value="paid">Paid</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase text-[#6B756B]">Booking status</label>
                  <select
                    value={editBookingStatus}
                    onChange={(e) => setEditBookingStatus(e.target.value as Reservation['bookingStatus'])}
                    className="w-full border border-[#222222]/20 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-[#1E5336]"
                  >
                    <option value="pending">Pending</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-2 border-t border-[#222222]/10 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingRes(null)}
                  className="border border-[#222222]/20 px-4 py-2 font-semibold text-[#6B756B] transition hover:bg-[#F3F0EC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-[#1E5336] px-5 py-2 font-bold text-white transition hover:bg-[#153d27]"
                >
                  Save changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Payment Receipt Modal */}
      {viewingIdRes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-2xl border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck size={20} className="text-[#1E5336]" />
                <div>
                  <h3 className="font-serif text-xl font-bold text-[#1E5336]">
                    Booking payment receipt
                  </h3>
                  <p className="text-xs text-[#6B756B]">
                    Customer: <strong className="text-[#222222]">{viewingIdRes.customerName}</strong> ({viewingIdRes.bookingId})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingIdRes(null)}
                className="p-1 text-[#6B756B] transition hover:bg-[#F3F0EC] hover:text-[#222222]"
                aria-label="Close receipt modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2 border border-[#222222]/10 bg-white p-3 text-xs">
                <div>
                  <span className="block text-[10px] font-bold uppercase text-[#6B756B]">Court</span>
                  <span className="font-bold text-[#1E5336]">{viewingIdRes.court}</span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold uppercase text-[#6B756B]">Date &amp; time</span>
                  <span className="font-semibold">{viewingIdRes.date} ({viewingIdRes.time})</span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold uppercase text-[#6B756B]">Status</span>
                  <span className="font-bold uppercase text-emerald-700">{viewingIdRes.bookingStatus}</span>
                </div>
              </div>

              <div className="flex max-h-[60vh] items-center justify-center overflow-hidden border border-[#222222]/10 bg-black/5 p-2">
                <img
                  src={viewingIdRes.paymentReceiptUrl || viewingIdRes.validIdUrl}
                  alt={`Payment receipt of ${viewingIdRes.customerName}`}
                  className="max-h-[55vh] max-w-full object-contain shadow-sm"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <a
                  href={viewingIdRes.paymentReceiptUrl || viewingIdRes.validIdUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E5336] hover:underline"
                >
                  <ExternalLink size={14} /> Open full size in new tab
                </a>

                <button
                  type="button"
                  onClick={() => setViewingIdRes(null)}
                  className="bg-[#1E5336] px-5 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#153d27]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
