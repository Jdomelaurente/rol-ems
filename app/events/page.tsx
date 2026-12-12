'use client'

import React, { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import { Calendar, Clock, MapPin, Image as ImageIcon, Film, Loader2, Sparkles } from 'lucide-react'
import type { EventRecord, EventType } from '@/lib/events/service'

const INITIAL_VISIBLE = 6
const LOAD_MORE_STEP = 6

const MONTH_NAMES = [
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
]

function formatEventDate(ymd: string, endYmd?: string): string {
  if (!ymd) return ''
  const parse = (s: string) => {
    const [y, m, d] = s.split('-').map(Number)
    if (!y || !m || !d) return s
    return new Date(y, m - 1, d).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  }
  if (endYmd && endYmd !== ymd) {
    return `${parse(ymd)} – ${parse(endYmd)}`
  }
  return parse(ymd)
}

export default function PublicEventsPage() {
  const [events, setEvents] = useState<EventRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'upcoming' | 'past'>('upcoming')
  const [typeFilter, setTypeFilter] = useState<'all' | EventType>('all')
  const [yearFilter, setYearFilter] = useState<string>('all')
  const [monthFilter, setMonthFilter] = useState<string>('all')
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE)

  useEffect(() => {
    let active = true
    fetch('/api/events', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (!active) return
        const list: EventRecord[] = Array.isArray(data.events) ? data.events : []
        setEvents(list)
        // Default cleanly to Past Highlights if no upcoming events exist yet
        const hasUpcoming = list.some((e) => e.timelineCategory === 'upcoming')
        const hasPast = list.some((e) => e.timelineCategory === 'past')
        if (!hasUpcoming && hasPast) {
          setActiveTab('past')
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE)
  }, [activeTab, typeFilter, yearFilter, monthFilter])

  const availableYears = useMemo(() => {
    const set = new Set<string>()
    for (const ev of events) {
      if (ev.date && ev.date.length >= 4) set.add(ev.date.slice(0, 4))
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a))
  }, [events])

  const upcomingCount = useMemo(
    () => events.filter((e) => e.timelineCategory === 'upcoming').length,
    [events]
  )
  const pastCount = useMemo(
    () => events.filter((e) => e.timelineCategory === 'past').length,
    [events]
  )

  const filteredEvents = useMemo(() => {
    const filtered = events.filter((ev) => {
      if (ev.timelineCategory !== activeTab) return false
      if (typeFilter !== 'all' && ev.type !== typeFilter) return false
      if (yearFilter !== 'all' && !ev.date.startsWith(yearFilter)) return false
      if (monthFilter !== 'all' && ev.date.slice(5, 7) !== monthFilter) return false
      return true
    })

    // Upcoming events sorted soonest-first; Past events sorted most-recent-first
    return [...filtered].sort((a, b) =>
      activeTab === 'upcoming'
        ? a.date.localeCompare(b.date)
        : b.date.localeCompare(a.date)
    )
  }, [events, activeTab, typeFilter, yearFilter, monthFilter])

  const visibleEvents = filteredEvents.slice(0, visibleCount)
  const hasMore = visibleCount < filteredEvents.length

  const badgeStyles = (badge: EventRecord['badge']) => {
    if (badge === 'Today') return 'bg-emerald-600 text-white'
    if (badge === 'Upcoming') return 'bg-[#E1A728] text-[#1E5336]'
    return 'bg-[#222222]/80 text-[#FDFBF7]'
  }

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] flex flex-col">
      <Header />

      {/* Hero Section */}
      <section className="border-b border-[#222222]/10 bg-[#FDFBF7] px-6 pt-32 pb-12 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <div className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-[#E1A728]">
            <Sparkles size={13} /> ROL-EMS Resort &amp; Sports Center
          </div>
          <h1 className="mt-2 font-serif text-4xl tracking-tight text-[#1E5336] sm:text-5xl">
            Events &amp; Highlights
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6B756B]">
            Stay updated on upcoming resort gatherings and tournaments, or browse photo and video highlights from past matches.
          </p>

          {/* Tabs: Upcoming Events vs Past Events / Highlights */}
          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('upcoming')}
              className={`px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] border transition ${
                activeTab === 'upcoming'
                  ? 'border-[#1E5336] bg-[#1E5336] text-[#FDFBF7]'
                  : 'border-[#222222]/20 bg-white text-[#6B756B] hover:border-[#1E5336] hover:text-[#1E5336]'
              }`}
            >
              Upcoming Events ({upcomingCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('past')}
              className={`px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] border transition ${
                activeTab === 'past'
                  ? 'border-[#1E5336] bg-[#1E5336] text-[#FDFBF7]'
                  : 'border-[#222222]/20 bg-white text-[#6B756B] hover:border-[#1E5336] hover:text-[#1E5336]'
              }`}
            >
              Past Events / Highlights ({pastCount})
            </button>
          </div>
        </div>
      </section>

      {/* Filter Bar & Event Grid */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-10 lg:px-10">
        {/* Read-only Filter Controls (No user inputs / forms / reactions) */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border border-[#222222]/10 bg-[#FDFBF7] p-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'Event', 'Tournament'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`border px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] transition ${
                  typeFilter === t
                    ? 'border-[#1E5336] bg-[#1E5336] text-[#FDFBF7]'
                    : 'border-[#222222]/20 bg-white text-[#6B756B] hover:border-[#1E5336]'
                }`}
              >
                {t === 'all' ? 'All Types' : t}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by Year"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="border border-[#222222]/20 bg-white px-3 py-1.5 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
            >
              <option value="all">All Years</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by Month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="border border-[#222222]/20 bg-white px-3 py-1.5 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
            >
              <option value="all">All Months</option>
              {MONTH_NAMES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="border border-[#222222]/10 bg-[#FDFBF7] p-16 text-center text-xs text-[#6B756B]">
            <Loader2 className="mx-auto mb-3 animate-spin text-[#1E5336]" size={26} />
            Loading events...
          </div>
        ) : visibleEvents.length === 0 ? (
          <div className="border border-[#222222]/10 bg-[#FDFBF7] p-16 text-center">
            <Calendar className="mx-auto mb-3 text-[#1E5336]/50" size={34} />
            <p className="font-serif text-2xl text-[#1E5336]">No events yet. Check back soon!</p>
            <p className="mt-2 text-xs text-[#6B756B]">
              Try switching between Upcoming Events and Past Events / Highlights or clearing the date filters.
            </p>
          </div>
        ) : (
          <>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {visibleEvents.map((ev) => {
                const photoCount = ev.media.filter((m) => m.mediaType === 'photo').length
                const videoCount = ev.media.filter((m) => m.mediaType !== 'photo').length

                return (
                  <Link
                    key={ev.id}
                    href={`/events/${ev.id}`}
                    className="group flex flex-col overflow-hidden border border-[#222222]/10 bg-[#FDFBF7] transition hover:border-[#1E5336] hover:shadow-md"
                  >
                    <div className="relative h-52 w-full overflow-hidden bg-stone-200">
                      <img
                        src={ev.coverImageUrl}
                        alt={ev.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                      <div className="absolute top-3 left-3 flex items-center gap-1.5">
                        <span className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${badgeStyles(ev.badge)}`}>
                          {ev.badge}
                        </span>
                        <span className="bg-white/95 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#1E5336]">
                          {ev.type}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-[#6B756B]">
                          <span className="inline-flex items-center gap-1 text-[#1E5336]">
                            <Calendar size={12} /> {formatEventDate(ev.date, ev.endDate)}
                          </span>
                          {ev.time && (
                            <span className="inline-flex items-center gap-1">
                              <Clock size={12} /> {ev.time}
                            </span>
                          )}
                        </div>

                        <h2 className="mt-2.5 font-serif text-xl text-[#1E5336] group-hover:underline">
                          {ev.title}
                        </h2>

                        {ev.location && (
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#6B756B]">
                            <MapPin size={12} /> {ev.location}
                          </p>
                        )}

                        {ev.description && (
                          <p className="mt-3 line-clamp-3 text-xs leading-5 text-[#6B756B]">
                            {ev.description}
                          </p>
                        )}
                      </div>

                      <div className="mt-5 flex items-center justify-between border-t border-[#222222]/10 pt-3 text-[11px] font-bold text-[#1E5336]">
                        <span>View Details &amp; Gallery →</span>
                        {(photoCount > 0 || videoCount > 0) && (
                          <span className="flex items-center gap-2 text-[#6B756B]">
                            {photoCount > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <ImageIcon size={12} /> {photoCount}
                              </span>
                            )}
                            {videoCount > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <Film size={12} /> {videoCount}
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>

            {hasMore && (
              <div className="mt-10 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + LOAD_MORE_STEP)}
                  className="border border-[#1E5336] bg-[#FDFBF7] px-8 py-3 text-xs font-bold uppercase tracking-[0.16em] text-[#1E5336] transition hover:bg-[#1E5336] hover:text-[#FDFBF7]"
                >
                  Load More Events ({filteredEvents.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  )
}
