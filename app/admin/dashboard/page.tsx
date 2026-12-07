'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { CheckCircle2, ChevronRight } from 'lucide-react'
import { usePickleball } from '@/context/PickleballContext'
import DashboardCharts from '@/components/admin/DashboardCharts'
import CottageEventCharts from '@/components/admin/CottageEventCharts'
import OverallCharts from '@/components/admin/OverallCharts'

type CottageBooking = {
  reference: string
  facility: string
  itemName: string
  date: string
  time: string
  guests: number
  name?: string | null
  contact?: string | null
  email?: string | null
  amount: number
  payment: string
  status: string
  paymentStatus?: string | null
  paidMethod?: string | null
  createdAt: string
}

const paidMethodLabel = (id?: string | null) => {
  if (!id) return ''
  if (id === 'gcash') return 'GCash'
  if (id === 'maya') return 'Maya'
  if (id === 'qrph') return 'QR Ph'
  if (id === 'card') return 'Card'
  if (id === 'bank') return 'Bank transfer'
  if (id === 'cash') return 'Cash'
  return id
}

const peso = (value: number) => `₱${value.toLocaleString('en-PH', { minimumFractionDigits: 2 })}`

type DashboardCategory = 'overall' | 'pickleball' | 'cottageEvent' | 'other'

const CATEGORIES: Array<{ id: DashboardCategory; label: string }> = [
  { id: 'overall', label: 'Overall' },
  { id: 'pickleball', label: 'Pickleball' },
  { id: 'cottageEvent', label: 'Cottage & Events' },
  { id: 'other', label: 'Other' },
]

const bookingCategory = (facility: string): Exclude<DashboardCategory, 'overall'> => {
  if (facility.startsWith('pickleball:')) return 'pickleball'
  if (facility.startsWith('cottage:') || facility.startsWith('event:')) return 'cottageEvent'
  return 'other'
}

export default function AdminDashboardPage() {
  const { reservations, paddles, paddleRentals, coaches, coachingBookings } = usePickleball()
  const [cottageBookings, setCottageBookings] = useState<CottageBooking[]>([])
  const [cottageLoading, setCottageLoading] = useState(true)
  const [category, setCategory] = useState<DashboardCategory>('overall')

  useEffect(() => {
    let cancelled = false
    fetch('/api/bookings', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (!cancelled) setCottageBookings(Array.isArray(data) ? data : [])
      })
      .catch(() => {
        if (!cancelled) setCottageBookings([])
      })
      .finally(() => {
        if (!cancelled) setCottageLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Deep link: /admin/dashboard?category=cottageEvent opens that area's
  // view (legacy ?category=cottage|event still work).
  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('category')
    const normalized = param === 'cottage' || param === 'event' ? 'cottageEvent' : param
    if (normalized && CATEGORIES.some((c) => c.id === normalized)) {
      setCategory(normalized as DashboardCategory)
    }
  }, [])

  const selectCategory = (id: DashboardCategory) => {
    setCategory(id)
    window.history.replaceState(
      null,
      '',
      id === 'overall' ? '/admin/dashboard' : `/admin/dashboard?category=${id}`,
    )
    window.scrollTo({ top: 0 })
  }

  const activeBookings = useMemo(
    () => cottageBookings.filter((b) => b.status !== 'cancelled'),
    [cottageBookings],
  )

  const categoryCounts = useMemo(() => {
    const counts: Record<Exclude<DashboardCategory, 'overall'>, number> = {
      pickleball: 0,
      cottageEvent: 0,
      other: 0,
    }
    for (const booking of activeBookings) counts[bookingCategory(booking.facility)] += 1
    return counts
  }, [activeBookings])

  const visibleBookings = useMemo(
    () =>
      category === 'overall'
        ? activeBookings
        : activeBookings.filter((b) => bookingCategory(b.facility) === category),
    [activeBookings, category],
  )
  const recentVisible = useMemo(
    () =>
      [...visibleBookings]
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .slice(0, 8),
    [visibleBookings],
  )
  const unpaidVisible = visibleBookings.filter((b) => b.paymentStatus !== 'paid').length
  const paidBookingRevenue = (list: CottageBooking[]) =>
    list.filter((b) => b.paymentStatus === 'paid').reduce((sum, b) => sum + (b.amount || 0), 0)
  const visibleRevenue = paidBookingRevenue(visibleBookings)
  const visiblePendingBookings = visibleBookings.filter((b) => b.status === 'pending').length

  const pendingPayments = reservations.filter((r) => r.paymentStatus === 'pending').length
  const paddleRevenue = paddleRentals.filter((r) => r.status === 'Active' || r.status === 'Returned').reduce((sum, r) => sum + (r.totalPrice ?? r.totalFee ?? 0), 0)
  const coachingRevenue = (coachingBookings || []).filter((b) => b.status === 'confirmed' || b.status === 'completed').reduce((sum, b) => sum + (b.totalPrice || 0), 0)
  const totalRevenue = reservations.filter((r) => r.paymentStatus === 'paid').reduce((sum, r) => sum + r.total, 0) + paddleRevenue + coachingRevenue
  const activeRentalsCount = paddleRentals.filter((r) => r.status === 'Active' || r.status === 'Reserved').length
  const activeCoachesCount = (coaches || []).length
  const confirmedLessonsCount = (coachingBookings || []).filter((b) => b.status === 'confirmed').length

  const categoryLabel = CATEGORIES.find((c) => c.id === category)?.label ?? 'Overall'
  const showPickleballOnly = category === 'pickleball'
  const overallRevenue = totalRevenue + paidBookingRevenue(activeBookings)
  const categoryLabelOf = (facility: string) =>
    CATEGORIES.find((c) => c.id === bookingCategory(facility))?.label ?? 'Other'

  const todayStr = (() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })()
  const todaysBookings = activeBookings.filter((b) => b.date === todayStr)
  const unpaidAllBookings = activeBookings.filter((b) => b.paymentStatus !== 'paid').length

  const attentionItems = [
    ...reservations
      .filter((r) => r.paymentStatus === 'pending')
      .map((r) => ({
        kind: 'Pickleball',
        title: 'Verify payment',
        detail: `${r.bookingId} · ${r.customerName} · ${peso(r.total)}`,
        href: '/admin/reservations',
      })),
    ...activeBookings
      .filter((b) => b.status === 'pending')
      .map((b) => ({
        kind: categoryLabelOf(b.facility),
        title: 'Confirm booking',
        detail: `${b.reference} · ${b.name || 'Guest'} · ${b.date} ${b.time} · ${peso(b.amount)}`,
        href: `/admin/bookings?ref=${encodeURIComponent(b.reference)}`,
      })),
    ...activeBookings
      .filter((b) => b.payment === 'cash' && b.paymentStatus !== 'paid')
      .map((b) => ({
        kind: categoryLabelOf(b.facility),
        title: 'Collect payment at venue',
        detail: `${b.reference} · ${b.name || 'Guest'} · ${peso(b.amount)}`,
        href: `/admin/bookings?ref=${encodeURIComponent(b.reference)}`,
      })),
    ...todaysBookings.map((b) => ({
      kind: categoryLabelOf(b.facility),
      title: 'Guest due today',
      detail: `${b.reference} · ${b.name || 'Guest'} · ${b.time} · ${b.itemName}`,
      href: `/admin/bookings?ref=${encodeURIComponent(b.reference)}`,
    })),
  ].slice(0, 8)

  const areaCards = (['pickleball', 'cottageEvent', 'other'] as const).map((id) => {
    const list = activeBookings.filter((b) => bookingCategory(b.facility) === id)
    const revenue =
      id === 'pickleball' ? totalRevenue + paidBookingRevenue(list) : paidBookingRevenue(list)
    return {
      id,
      label: CATEGORIES.find((c) => c.id === id)?.label ?? id,
      lines: [
        { label: 'Bookings', value: String(list.length) },
        { label: 'Paid revenue', value: `₱${revenue.toLocaleString()}` },
        {
          label: id === 'pickleball' ? 'Pending verifications' : 'Unpaid',
          value: String(
            id === 'pickleball'
              ? pendingPayments
              : list.filter((b) => b.paymentStatus !== 'paid').length,
          ),
        },
      ],
    }
  })

  const statCards: Array<{
    label: string
    value: ReactNode
    sub?: string
    tone: string
    small?: boolean
  }> =
    category === 'cottageEvent' || category === 'other'
      ? [
          {
            label: 'Confirmed Revenue',
            value: `₱${visibleRevenue.toLocaleString()}`,
            sub: `Paid ${categoryLabel.toLowerCase()} bookings`,
            tone: 'text-[#1E5336]',
          },
          {
            label: 'Bookings',
            value: visibleBookings.length,
            sub: `Active ${categoryLabel.toLowerCase()} bookings`,
            tone: 'text-[#1E5336]',
          },
          {
            label: 'Unpaid',
            value: unpaidVisible,
            sub: 'Not yet paid',
            tone: 'text-[#E1A728]',
          },
          {
            label: 'Pending Bookings',
            value: visiblePendingBookings,
            sub: 'Awaiting confirmation',
            tone: 'text-[#1E5336]',
          },
        ]
      : category === 'overall'
        ? [
            {
              label: "Today's Bookings",
              value: todaysBookings.length,
              sub: 'Across all areas',
              tone: 'text-[#1E5336]',
            },
            {
              label: 'Pending Verifications',
              value: pendingPayments,
              sub: 'Pickleball payments awaiting verification',
              tone: 'text-[#E1A728]',
            },
            {
              label: 'Unpaid Bookings',
              value: unpaidAllBookings,
              sub: 'Website bookings not yet paid',
              tone: 'text-rose-700',
            },
            {
              label: 'Confirmed Revenue',
              value: `₱${overallRevenue.toLocaleString()}`,
              sub: 'Pickleball + paid website bookings',
              tone: 'text-[#1E5336]',
            },
          ]
        : [
          {
            label: 'Confirmed Revenue',
            value: `₱${totalRevenue.toLocaleString()}`,
            sub: 'From paid pickleball reservations',
            tone: 'text-[#1E5336]',
          },
          {
            label: 'Pending Payments',
            value: pendingPayments,
            sub: 'Requires verification action',
            tone: 'text-[#E1A728]',
          },
          {
            label: 'Active Paddle Rentals',
            value: activeRentalsCount,
            sub: 'Currently rented or reserved',
            tone: 'text-emerald-700',
          },
          {
            label: 'Courts Operational',
            value: (
              <>
                <span>1 Available</span> · <span>1 Reserved</span> · <span>1 Open Play</span>
              </>
            ),
            tone: 'text-[#1E5336]',
            small: true,
          },
        ]

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pb-16">
      {/* Subheader */}
      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-6 py-8">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#E1A728]">ROL-EMS Management</p>
            <h1 className="mt-1 font-serif text-4xl text-[#1E5336]">Admin Dashboard</h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="border border-[#1E5336] px-3 py-1 text-[10px] uppercase tracking-[0.14em] font-bold text-[#1E5336]">
              System Online
            </span>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-8">
        {/* Category filter: Overall / Pickleball / Cottage / Events / Other */}
        <div
          className="mb-6 flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Dashboard category"
        >
          <span className="mr-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]">
            View:
          </span>
          {CATEGORIES.map((cat) => {
            const active = category === cat.id
            const count =
              cat.id === 'overall' ? activeBookings.length : categoryCounts[cat.id]
            return (
              <button
                key={cat.id}
                onClick={() => selectCategory(cat.id)}
                aria-pressed={active}
                className={`border px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.12em] transition ${
                  active
                    ? 'border-[#1E5336] bg-[#1E5336] text-[#FDFBF7]'
                    : 'border-[#222222]/15 bg-[#FDFBF7] text-[#6B756B] hover:border-[#1E5336] hover:text-[#1E5336]'
                }`}
              >
                {cat.label}
                <span className={`ml-1.5 ${active ? 'text-[#E1A728]' : 'text-[#6B756B]/70'}`}>
                  ({count})
                </span>
              </button>
            )
          })}
        </div>

        {/* Stat Cards */}
        <div className="mb-8 grid gap-4 sm:grid-cols-4">
          {statCards.map((card) => (
            <div
              key={card.label}
              className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm"
            >
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">{card.label}</p>
              <p
                className={`mt-2 ${card.small ? 'text-xs font-bold' : 'font-serif text-3xl'} ${card.tone}`}
              >
                {card.value}
              </p>
              {card.sub && <p className="mt-1 text-xs text-[#6B756B]">{card.sub}</p>}
            </div>
          ))}
        </div>

        {/* Cottage & Events insights: revenue trend, payments, top venues */}
        {category === 'cottageEvent' && (
          <div className="mb-8">
            <CottageEventCharts bookings={visibleBookings} />
          </div>
        )}

        {/* Overall command center: attention list + per-area summaries */}
        {category === 'overall' && (
          <>
            <div className="mb-8 border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#222222]/10 pb-3">
                <h2 className="font-serif text-2xl text-[#1E5336]">Needs Attention</h2>
                <span className="border border-[#E1A728]/50 bg-[#E1A728]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#8a6412]">
                  {attentionItems.length} item{attentionItems.length === 1 ? '' : 's'}
                </span>
              </div>
              {attentionItems.length === 0 ? (
                <p className="flex items-center gap-2 py-2 text-xs font-bold text-[#1E5336]">
                  <CheckCircle2 size={16} /> All caught up — no payments to verify and no guests due today.
                </p>
              ) : (
                <ul className="divide-y divide-[#222222]/10">
                  {attentionItems.map((item, index) => (
                    <li key={`${item.href}-${index}`} className="flex items-center gap-3 py-2.5 text-xs">
                      <span className="shrink-0 border border-[#1E5336]/30 bg-[#1E5336]/5 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-[#1E5336]">
                        {item.kind}
                      </span>
                      <span className="min-w-0">
                        <span className="font-bold text-[#222222]">{item.title}</span>
                        <span className="block truncate text-[#6B756B]">{item.detail}</span>
                      </span>
                      <Link
                        href={item.href}
                        className="ml-auto flex shrink-0 items-center gap-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#1E5336] hover:underline"
                      >
                        Manage <ChevronRight size={12} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {areaCards.map((area) => (
                <div
                  key={area.id}
                  className="flex flex-col border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm"
                >
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]">
                    {area.label}
                  </p>
                  <div className="mt-3 space-y-1.5">
                    {area.lines.map((line) => (
                      <p key={line.label} className="flex items-baseline justify-between text-xs">
                        <span className="text-[#6B756B]">{line.label}</span>
                        <span className="font-serif text-base font-bold text-[#1E5336]">
                          {line.value}
                        </span>
                      </p>
                    ))}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#222222]/10 pt-3 text-[10px] font-bold uppercase tracking-[0.1em]">
                    <button
                      onClick={() => selectCategory(area.id)}
                      className="text-[#1E5336] hover:underline"
                    >
                      View dashboard
                    </button>
                    <Link
                      href={`/admin/bookings?category=${area.id}`}
                      className="text-[#1E5336] hover:underline"
                    >
                      Manage bookings →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
            <div className="mb-8">
              <OverallCharts
                bookings={activeBookings}
                reservations={reservations}
                pickleballSuiteRevenue={totalRevenue}
              />
            </div>
          </>
        )}

        {/* Bookings, filtered by the selected category (per-area views) */}
        {category !== 'overall' && (
        <div className="mb-8 border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#222222]/10 pb-3">
            <div>
              <h2 className="font-serif text-2xl text-[#1E5336]">
                {categoryLabel} Bookings
              </h2>
              <p className="mt-1 text-xs text-[#6B756B]">
                {cottageLoading
                  ? 'Loading guests…'
                  : `${visibleBookings.length} booking${visibleBookings.length === 1 ? '' : 's'} · ${unpaidVisible} unpaid`}
              </p>
            </div>
            <Link
              href="/admin/bookings"
              className="text-xs font-bold uppercase tracking-[0.12em] text-[#1E5336] hover:underline"
            >
              View all guests →
            </Link>
          </div>

          {cottageLoading ? (
            <p className="py-6 text-center text-xs text-[#6B756B]">Loading bookings…</p>
          ) : recentVisible.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-xs text-[#6B756B]">
                {`No ${categoryLabel.toLowerCase()} bookings yet. They will appear here once guests reserve from the website or the venue QR.`}
              </p>
              <Link
                href="/admin/bookings"
                className="mt-2 inline-block text-[10px] font-bold uppercase tracking-[0.12em] text-[#1E5336] underline"
              >
                Open bookings &amp; walk-ins
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#222222]/10 bg-[#F3F0EC] font-bold uppercase tracking-wider text-[#6B756B]">
                  <tr>
                    <th className="p-3">Guest</th>
                    <th className="p-3">Facility / Item</th>
                    <th className="p-3">Date &amp; Time</th>
                    <th className="p-3">Amount</th>
                    <th className="p-3">Payment</th>
                    <th className="p-3">Status</th>
                    <th className="p-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222222]/10">
                  {recentVisible.map((b) => (
                    <tr key={b.reference} className="hover:bg-amber-50/30">
                      <td className="p-3">
                        <p className="font-bold text-[#222222]">{b.name || 'Guest'}</p>
                        {b.contact && (
                          <p className="mt-0.5 text-[10px] text-[#6B756B]">{b.contact}</p>
                        )}
                        {b.email && (
                          <p className="mt-0.5 break-all text-[10px] text-[#6B756B]">{b.email}</p>
                        )}
                      </td>
                      <td className="p-3 text-[#1E5336]">
                        {b.itemName}
                        <span className="mt-0.5 block font-mono text-[10px] text-[#6B756B]">
                          {b.reference}
                        </span>
                      </td>
                      <td className="p-3 text-[#6B756B]">
                        {b.date} · {b.time}
                      </td>
                      <td className="p-3 font-bold text-[#1E5336]">{peso(b.amount)}</td>
                      <td className="p-3">
                        <span
                          className={`inline-block px-2 py-0.5 text-[9px] font-bold uppercase ${
                            b.paymentStatus === 'paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-[#E1A728]/20 text-[#1E5336]'
                          }`}
                        >
                          {b.paymentStatus === 'paid'
                            ? `Paid · ${paidMethodLabel(b.paidMethod)}`
                            : b.payment === 'cash'
                              ? 'Unpaid at venue'
                              : 'Unpaid online'}
                        </span>
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 text-[9px] font-bold uppercase ${
                            b.status === 'confirmed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : b.status === 'cancelled'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <Link
                          href={`/admin/bookings?ref=${encodeURIComponent(b.reference)}`}
                          className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#1E5336] underline"
                        >
                          Manage
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        )}

        {/* Charts + pickleball reservations (Pickleball view only) */}
        {showPickleballOnly && (
          <>
        <div className="mb-8">
          <DashboardCharts
            reservations={reservations}
            paddles={paddles}
            paddleRentals={paddleRentals}
            coachingBookings={coachingBookings}
          />
        </div>

        {/* Reservations Table */}
        <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4 border-b border-[#222222]/10 pb-3">
            <h2 className="font-serif text-2xl text-[#1E5336]">Recent Reservations</h2>
            <Link href="/admin/reservations" className="text-xs text-[#1E5336] uppercase tracking-[0.12em] font-bold hover:underline">
              View All →
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#222222]/10 bg-[#F3F0EC] text-[#6B756B] uppercase font-bold tracking-wider">
                <tr>
                  <th className="p-3">Booking Reference</th>
                  <th className="p-3">Customer</th>
                  <th className="p-3">Court</th>
                  <th className="p-3">Date & Time</th>
                  <th className="p-3">Payment</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222222]/10">
                {reservations.slice(0, 5).map((r) => (
                  <tr key={r.id} className="hover:bg-amber-50/30">
                    <td className="p-3 font-mono font-bold text-[#1E5336]">{r.bookingId}</td>
                    <td className="p-3 font-bold text-[#222222]">
                      {r.customerName}
                      {r.paddleRentalName && (
                        <span className="block text-[10px] font-normal text-emerald-800 font-sans">
                          + {r.paddleRentalName} Rental
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-[#1E5336]">{r.court}</td>
                    <td className="p-3 text-[#6B756B]">{r.date} · {r.time}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 text-[9px] font-bold uppercase ${
                        r.paymentStatus === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-[#E1A728]/20 text-[#1E5336]'
                      }`}>
                        {r.paymentMethod} ({r.paymentStatus})
                      </span>
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 text-[9px] font-bold uppercase ${
                        r.bookingStatus === 'confirmed' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {r.bookingStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
          </>
        )}
      </div>
    </div>
  )
}
