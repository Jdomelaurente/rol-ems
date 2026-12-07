'use client'

import { useMemo } from 'react'
import ChartCanvas, { chartColors, chartLegend, chartTooltip, commonScale } from '@/components/admin/Chart'

export type CottageEventBooking = {
  date: string
  amount: number
  payment: string
  paymentStatus?: string | null
  status: string
  itemName: string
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

function ChartCard({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
      <div className="mb-4 flex items-baseline justify-between gap-3 border-b border-[#222222]/10 pb-3">
        <h2 className="font-serif text-lg text-[#1E5336]">{title}</h2>
        {note && <span className="text-[9px] uppercase tracking-[0.14em] text-[#6B756B]">{note}</span>}
      </div>
      <div className="flex-1">{children}</div>
    </div>
  )
}

export default function CottageEventCharts({ bookings }: { bookings: CottageEventBooking[] }) {
  const trend = useMemo(() => {
    const days = lastNDays(30)
    const counts = days.map((d) => bookings.filter((b) => b.date === d.date).length)
    const revenue = days.map((d) =>
      bookings
        .filter((b) => b.date === d.date && b.paymentStatus === 'paid')
        .reduce((s, b) => s + (b.amount || 0), 0),
    )
    return { labels: days.map((d) => d.label), counts, revenue }
  }, [bookings])

  const payments = useMemo(() => {
    const paid = bookings.filter((b) => b.paymentStatus === 'paid')
    const unpaidVenue = bookings.filter((b) => b.payment === 'cash' && b.paymentStatus !== 'paid')
    const unpaidOnline = bookings.filter((b) => b.payment !== 'cash' && b.paymentStatus !== 'paid')
    return {
      labels: ['Paid', 'Unpaid at venue', 'Unpaid online'],
      counts: [paid.length, unpaidVenue.length, unpaidOnline.length],
      paidRevenue: paid.reduce((s, b) => s + (b.amount || 0), 0),
      unpaidAmount: [...unpaidVenue, ...unpaidOnline].reduce((s, b) => s + (b.amount || 0), 0),
      paidCount: paid.length,
    }
  }, [bookings])

  const byItem = useMemo(() => {
    const map = new Map<string, number>()
    bookings.forEach((b) => map.set(b.itemName, (map.get(b.itemName) || 0) + 1))
    const sorted = [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
    return { labels: sorted.map(([name]) => name), counts: sorted.map(([, n]) => n) }
  }, [bookings])

  const byStatus = useMemo(() => {
    const order: Array<{ id: string; label: string; color: string }> = [
      { id: 'confirmed', label: 'Confirmed', color: chartColors.emerald },
      { id: 'pending', label: 'Pending', color: chartColors.gold },
      { id: 'completed', label: 'Completed', color: chartColors.slate },
      { id: 'expired', label: 'Expired', color: chartColors.red },
      { id: 'cancelled', label: 'Cancelled', color: chartColors.red },
    ]
    const present = order.filter((s) => bookings.some((b) => b.status === s.id))
    return {
      labels: present.map((s) => s.label),
      counts: present.map((s) => bookings.filter((b) => b.status === s.id).length),
      colors: present.map((s) => s.color),
    }
  }, [bookings])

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

  const barOptions = {
    indexAxis: 'y' as const,
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false }, tooltip: chartTooltip },
    scales: {
      x: { ...commonScale, beginAtZero: true, ticks: { ...commonScale.ticks, precision: 0 } },
      y: { ...commonScale, grid: { display: false } },
    },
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

  const itemData = {
    labels: byItem.labels,
    datasets: [
      {
        data: byItem.counts,
        backgroundColor: chartColors.green,
        borderRadius: 2,
        barPercentage: 0.6,
      },
    ],
  }

  const statusData = {
    labels: byStatus.labels,
    datasets: [
      {
        data: byStatus.counts,
        backgroundColor: byStatus.colors,
        borderColor: chartColors.cream,
        borderWidth: 2,
      },
    ],
  }

  const isEmpty = bookings.length === 0
  const avgPaidBooking =
    payments.paidCount > 0 ? Math.round(payments.paidRevenue / payments.paidCount) : 0

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <ChartCard title="Bookings & Revenue" note="Last 30 days · by booking date">
          <div className="h-72 lg:h-80">
            {isEmpty ? (
              <EmptyState text="No cottage or event bookings yet — the trend will appear here." />
            ) : (
              <ChartCanvas type="bar" data={trendData as never} options={trendOptions as never} />
            )}
          </div>
        </ChartCard>
      </div>

      <ChartCard title="Payments" note={`${bookings.length} bookings`}>
        <div className="h-72 lg:h-80">
          {isEmpty ? (
            <EmptyState text="No payments recorded yet." />
          ) : (
            <ChartCanvas type="doughnut" data={paymentData as never} options={doughnutOptions as never} />
          )}
        </div>
      </ChartCard>

      <ChartCard title="Bookings by Cottage / Venue" note="Top items">
        <div className="h-64 lg:h-72">
          {byItem.labels.length === 0 ? (
            <EmptyState text="No bookings yet." />
          ) : (
            <ChartCanvas type="bar" data={itemData as never} options={barOptions as never} />
          )}
        </div>
      </ChartCard>

      <ChartCard title="Booking Status" note={`${bookings.length} total`}>
        <div className="h-64 lg:h-72">
          {isEmpty ? (
            <EmptyState text="No bookings yet." />
          ) : (
            <ChartCanvas type="doughnut" data={statusData as never} options={doughnutOptions as never} />
          )}
        </div>
      </ChartCard>

      <ChartCard title="At a glance" note="Quick reference">
        <div className="grid h-full grid-cols-2 gap-3">
          <MiniStat label="Total bookings" value={`${bookings.length}`} sub="cottage & events" />
          <MiniStat label="Paid revenue" value={`₱${payments.paidRevenue.toLocaleString()}`} sub="confirmed payments" />
          <MiniStat
            label="Avg. paid booking"
            value={payments.paidCount > 0 ? `₱${avgPaidBooking.toLocaleString()}` : '—'}
            sub="per paid booking"
          />
          <MiniStat label="Unpaid amount" value={`₱${payments.unpaidAmount.toLocaleString()}`} sub="still to collect" />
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
