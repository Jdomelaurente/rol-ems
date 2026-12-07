'use client'

import { useMemo } from 'react'
import ChartCanvas, { chartColors, chartLegend, chartTooltip, commonScale } from '@/components/admin/Chart'

type BookingLike = {
  date: string
  amount: number
  payment: string
  paymentStatus?: string | null
  facility: string
}

type ReservationLike = {
  date: string
  total: number
  paymentStatus: string
}

const iso = (d: Date) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function lastNDays(n: number): { label: string; date: string }[] {
  const out: { label: string; date: string }[] = []
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(today.getDate() - i)
    out.push({ label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), date: iso(d) })
  }
  return out
}

function ChartCard({
  title,
  note,
  children,
  className,
}: {
  title: string
  note?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={`flex flex-col border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm ${className ?? ''}`}>
      <div className="mb-4 flex items-baseline justify-between gap-3 border-b border-[#222222]/10 pb-3">
        <h2 className="font-serif text-lg text-[#1E5336]">{title}</h2>
        {note && <span className="text-[9px] uppercase tracking-[0.14em] text-[#6B756B]">{note}</span>}
      </div>
      <div className="flex-1">{children}</div>
    </div>
  )
}

const paidSum = (list: BookingLike[]) =>
  list.filter((b) => b.paymentStatus === 'paid').reduce((s, b) => s + (b.amount || 0), 0)

export default function OverallCharts({
  bookings,
  reservations,
  pickleballSuiteRevenue,
}: {
  bookings: BookingLike[]
  reservations: ReservationLike[]
  pickleballSuiteRevenue: number
}) {
  const trend = useMemo(() => {
    const days = lastNDays(30)
    const revenue = days.map(
      (d) =>
        reservations
          .filter((r) => r.date === d.date && r.paymentStatus === 'paid')
          .reduce((s, r) => s + (r.total || 0), 0) +
        bookings
          .filter((b) => b.date === d.date && b.paymentStatus === 'paid')
          .reduce((s, b) => s + (b.amount || 0), 0),
    )
    const counts = days.map(
      (d) =>
        reservations.filter((r) => r.date === d.date).length +
        bookings.filter((b) => b.date === d.date).length,
    )
    return { labels: days.map((d) => d.label), revenue, counts }
  }, [bookings, reservations])

  const byArea = useMemo(() => {
    const pickleballBookings = bookings.filter((b) => b.facility.startsWith('pickleball:'))
    const cottageEventBookings = bookings.filter(
      (b) => b.facility.startsWith('cottage:') || b.facility.startsWith('event:'),
    )
    const otherBookings = bookings.filter(
      (b) =>
        !b.facility.startsWith('pickleball:') &&
        !b.facility.startsWith('cottage:') &&
        !b.facility.startsWith('event:'),
    )
    return {
      labels: ['Pickleball', 'Cottage & Events', 'Other'],
      values: [
        pickleballSuiteRevenue + paidSum(pickleballBookings),
        paidSum(cottageEventBookings),
        paidSum(otherBookings),
      ],
    }
  }, [bookings, pickleballSuiteRevenue])

  const payments = useMemo(() => {
    const paidReservations = reservations.filter((r) => r.paymentStatus === 'paid')
    const pendingReservations = reservations.filter((r) => r.paymentStatus === 'pending')
    const paidBookings = bookings.filter((b) => b.paymentStatus === 'paid')
    const unpaidBookings = bookings.filter((b) => b.paymentStatus !== 'paid')
    return {
      labels: ['Paid', 'Pending verification', 'Unpaid bookings'],
      counts: [
        paidReservations.length + paidBookings.length,
        pendingReservations.length,
        unpaidBookings.length,
      ],
      revenueToday:
        paidReservations
          .filter((r) => r.date === iso(new Date()))
          .reduce((s, r) => s + (r.total || 0), 0) +
        paidBookings
          .filter((b) => b.date === iso(new Date()))
          .reduce((s, b) => s + (b.amount || 0), 0),
      unpaidAmount:
        pendingReservations.reduce((s, r) => s + (r.total || 0), 0) +
        unpaidBookings.reduce((s, b) => s + (b.amount || 0), 0),
    }
  }, [bookings, reservations])

  const thisMonth = useMemo(() => {
    const prefix = iso(new Date()).slice(0, 7)
    return (
      reservations.filter((r) => r.date.startsWith(prefix)).length +
      bookings.filter((b) => b.date.startsWith(prefix)).length
    )
  }, [bookings, reservations])

  const trendOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    plugins: { legend: chartLegend, tooltip: chartTooltip },
    scales: {
      x: { ...commonScale, grid: { display: false } },
      y: { ...commonScale, position: 'left' as const, ticks: { ...commonScale.ticks, maxTicksLimit: 6 } },
      y1: { ...commonScale, position: 'right' as const, grid: { display: false }, ticks: { ...commonScale.ticks, maxTicksLimit: 4 } },
    },
  }

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '68%',
    plugins: { legend: chartLegend, tooltip: chartTooltip },
  }

  const trendData = {
    labels: trend.labels,
    datasets: [
      {
        type: 'bar' as const,
        label: 'Revenue (₱)',
        data: trend.revenue,
        backgroundColor: chartColors.gold,
        borderRadius: 2,
        barPercentage: 0.55,
        yAxisID: 'y',
      },
      {
        type: 'line' as const,
        label: 'Bookings',
        data: trend.counts,
        borderColor: chartColors.green,
        backgroundColor: 'rgba(30,83,54,0.08)',
        borderWidth: 2,
        pointRadius: 2,
        pointBackgroundColor: chartColors.green,
        tension: 0.35,
        fill: true,
        yAxisID: 'y1',
      },
    ],
  }

  const areaData = {
    labels: byArea.labels,
    datasets: [
      {
        data: byArea.values,
        backgroundColor: [chartColors.green, chartColors.gold, chartColors.slate],
        borderColor: chartColors.cream,
        borderWidth: 2,
      },
    ],
  }

  const paymentData = {
    labels: payments.labels,
    datasets: [
      {
        data: payments.counts,
        backgroundColor: [chartColors.emerald, chartColors.gold, chartColors.slate],
        borderColor: chartColors.cream,
        borderWidth: 2,
      },
    ],
  }

  const isEmpty = bookings.length === 0 && reservations.length === 0
  const overallRevenue = byArea.values.reduce((s, v) => s + v, 0)

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <ChartCard title="Bookings & Revenue — All Areas" note="Last 30 days · by booking date">
          <div className="h-72 lg:h-80">
            {isEmpty ? (
              <EmptyState text="No bookings yet — the combined trend will appear here." />
            ) : (
              <ChartCanvas type="bar" data={trendData as never} options={trendOptions as never} />
            )}
          </div>
        </ChartCard>
      </div>

      <ChartCard title="Revenue by Area" note="Confirmed payments">
        <div className="h-72 lg:h-80">
          {isEmpty ? (
            <EmptyState text="No revenue recorded yet." />
          ) : (
            <ChartCanvas type="doughnut" data={areaData as never} options={doughnutOptions as never} />
          )}
        </div>
      </ChartCard>

      <ChartCard title="Payments — All Areas" note="Pickleball + website bookings">
        <div className="h-64 lg:h-72">
          {isEmpty ? (
            <EmptyState text="No payments recorded yet." />
          ) : (
            <ChartCanvas type="doughnut" data={paymentData as never} options={doughnutOptions as never} />
          )}
        </div>
      </ChartCard>

      <ChartCard title="At a glance" note="Quick reference" className="lg:col-span-2">
        <div className="grid h-full grid-cols-2 gap-3">
          <MiniStat label="Confirmed revenue" value={`₱${overallRevenue.toLocaleString()}`} sub="all areas" />
          <MiniStat label="Revenue today" value={`₱${payments.revenueToday.toLocaleString()}`} sub="paid bookings dated today" />
          <MiniStat label="Bookings this month" value={`${thisMonth}`} sub="all areas" />
          <MiniStat label="Unpaid / pending amount" value={`₱${payments.unpaidAmount.toLocaleString()}`} sub="still to collect or verify" />
        </div>
      </ChartCard>
    </div>
  )
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="flex h-full items-center justify-center">
      <p className="max-w-[200px] text-center text-xs leading-5 text-[#6B756B]">{text}</p>
    </div>
  )
}

function MiniStat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="flex flex-col justify-between border border-[#222222]/12 bg-[#F3F0EC]/50 p-4">
      <p className="text-[9px] uppercase tracking-[0.14em] text-[#6B756B]">{label}</p>
      <p className="mt-2 font-serif text-2xl text-[#1E5336]">{value}</p>
      <p className="mt-1 text-[10px] text-[#6B756B]">{sub}</p>
    </div>
  )
}
