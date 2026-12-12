'use client'

import React, { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import {
  Calendar,
  Clock,
  MapPin,
  ArrowLeft,
  Image as ImageIcon,
  Film,
  ChevronLeft,
  ChevronRight,
  X,
  Loader2,
  Maximize2,
} from 'lucide-react'
import type { EventRecord } from '@/lib/events/service'

function formatEventDate(ymd: string, endYmd?: string): string {
  if (!ymd) return ''
  const parse = (s: string) => {
    const [y, m, d] = s.split('-').map(Number)
    if (!y || !m || !d) return s
    return new Date(y, m - 1, d).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
  }
  if (endYmd && endYmd !== ymd) {
    return `${parse(ymd)} – ${parse(endYmd)}`
  }
  return parse(ymd)
}

function resolveVideoEmbed(url: string): { kind: 'youtube' | 'facebook' | 'direct' | 'external'; src: string } {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.toLowerCase()

    if (host.includes('youtube.com') || host === 'youtu.be') {
      let videoId = ''
      if (host === 'youtu.be') {
        videoId = parsed.pathname.replace(/^\//, '').split('/')[0]
      } else if (parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/')[2] || ''
      } else if (parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.split('/')[2] || ''
      } else {
        videoId = parsed.searchParams.get('v') || ''
      }
      if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return { kind: 'youtube', src: `https://www.youtube.com/embed/${videoId}` }
      }
    }

    if (host.includes('facebook.com') || host === 'fb.watch') {
      return {
        kind: 'facebook',
        src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false`,
      }
    }

    if (/\.(mp4|webm)(\?.*)?$/i.test(parsed.pathname)) {
      return { kind: 'direct', src: url }
    }
  } catch {
    // Non-URL string falls back cleanly
  }
  return { kind: 'external', src: url }
}

export default function PublicEventDetailPage() {
  const params = useParams<{ id: string }>()
  const eventId = params?.id

  const [event, setEvent] = useState<EventRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  // Lightbox state for photo gallery
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const touchStartXRef = useRef<number | null>(null)

  useEffect(() => {
    if (!eventId) return
    let active = true
    fetch(`/api/events?id=${encodeURIComponent(eventId)}`, { cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error('Not found')
        return res.json()
      })
      .then((data) => {
        if (!active) return
        if (data?.event) {
          setEvent(data.event)
        } else {
          setNotFound(true)
        }
      })
      .catch(() => {
        if (active) setNotFound(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [eventId])

  const photos = (event?.media || []).filter((m) => m.mediaType === 'photo')
  const videos = (event?.media || []).filter((m) => m.mediaType !== 'photo')

  // Keyboard navigation in lightbox
  useEffect(() => {
    if (lightboxIndex === null || photos.length === 0) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null)
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((i) => (i === null ? null : (i + 1) % photos.length))
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((i) => (i === null ? null : (i - 1 + photos.length) % photos.length))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightboxIndex, photos.length])

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null
  }

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || photos.length === 0) return
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current
    const delta = endX - touchStartXRef.current
    if (Math.abs(delta) > 40) {
      if (delta < 0) {
        setLightboxIndex((i) => (i === null ? null : (i + 1) % photos.length))
      } else {
        setLightboxIndex((i) => (i === null ? null : (i - 1 + photos.length) % photos.length))
      }
    }
    touchStartXRef.current = null
  }

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] flex flex-col">
      <Header />

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 pt-28 pb-16 lg:px-10">
        <Link
          href="/events"
          className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#1E5336] hover:underline"
        >
          <ArrowLeft size={14} /> Back to All Events
        </Link>

        {loading ? (
          <div className="mt-8 border border-[#222222]/10 bg-[#FDFBF7] p-16 text-center text-xs text-[#6B756B]">
            <Loader2 className="mx-auto mb-3 animate-spin text-[#1E5336]" size={26} />
            Loading event details...
          </div>
        ) : notFound || !event ? (
          <div className="mt-8 border border-[#222222]/10 bg-[#FDFBF7] p-16 text-center">
            <p className="font-serif text-2xl text-[#1E5336]">Event not found</p>
            <p className="mt-2 text-xs text-[#6B756B]">
              This event may have been removed or is not yet published.
            </p>
            <Link
              href="/events"
              className="mt-5 inline-block bg-[#1E5336] px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-white"
            >
              Return to Events
            </Link>
          </div>
        ) : (
          <article className="mt-6 space-y-10">
            {/* Cover Banner & Event Header */}
            <div className="overflow-hidden border border-[#222222]/10 bg-[#FDFBF7] shadow-xs">
              <div className="relative h-64 sm:h-96 w-full bg-stone-200">
                <img
                  src={event.coverImageUrl}
                  alt={event.title}
                  className="h-full w-full object-cover"
                />
                <div className="absolute top-4 left-4 flex flex-wrap gap-2">
                  <span
                    className={`px-3 py-1 text-xs font-bold uppercase tracking-wider ${
                      event.badge === 'Today'
                        ? 'bg-emerald-600 text-white'
                        : event.badge === 'Upcoming'
                        ? 'bg-[#E1A728] text-[#1E5336]'
                        : 'bg-[#222222]/85 text-[#FDFBF7]'
                    }`}
                  >
                    {event.badge}
                  </span>
                  <span className="bg-white/95 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#1E5336]">
                    {event.type}
                  </span>
                </div>
              </div>

              <div className="p-6 sm:p-8">
                <h1 className="font-serif text-3xl text-[#1E5336] sm:text-4xl">{event.title}</h1>

                <div className="mt-4 flex flex-wrap gap-4 border-y border-[#222222]/10 py-4 text-xs text-[#6B756B]">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#1E5336]">
                    <Calendar size={14} /> {formatEventDate(event.date, event.endDate)}
                  </span>
                  {event.time && (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock size={14} /> {event.time}
                    </span>
                  )}
                  {event.location && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={14} /> {event.location}
                    </span>
                  )}
                </div>

                {event.description && (
                  <div className="mt-6 whitespace-pre-line text-sm leading-7 text-[#222222]/90">
                    {event.description}
                  </div>
                )}
              </div>
            </div>

            {/* Photo Gallery Section */}
            {photos.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
                  <h2 className="flex items-center gap-2 font-serif text-2xl text-[#1E5336]">
                    <ImageIcon size={20} className="text-[#E1A728]" /> Photo Gallery ({photos.length})
                  </h2>
                  <span className="text-[11px] text-[#6B756B]">Click any photo to view full screen</span>
                </div>

                <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                  {photos.map((photo, idx) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => setLightboxIndex(idx)}
                      className="group relative overflow-hidden border border-[#222222]/10 bg-[#FDFBF7] text-left focus:outline-none focus:ring-2 focus:ring-[#1E5336]"
                    >
                      <img
                        src={photo.url}
                        alt={photo.caption || `${event.title} photo ${idx + 1}`}
                        loading="lazy"
                        className="h-44 sm:h-52 w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                      <div className="absolute top-2 right-2 rounded bg-black/55 p-1.5 text-white opacity-0 transition group-hover:opacity-100">
                        <Maximize2 size={13} />
                      </div>
                      {photo.caption && (
                        <div className="p-2 text-[11px] text-[#6B756B] line-clamp-1">
                          {photo.caption}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Videos & Highlights Section */}
            {videos.length > 0 && (
              <section className="space-y-4">
                <div className="border-b border-[#222222]/10 pb-3">
                  <h2 className="flex items-center gap-2 font-serif text-2xl text-[#1E5336]">
                    <Film size={20} className="text-[#E1A728]" /> Videos &amp; Highlights ({videos.length})
                  </h2>
                </div>

                <div className="grid gap-6 md:grid-cols-2">
                  {videos.map((vid) => {
                    if (vid.mediaType === 'video_file') {
                      return (
                        <div
                          key={vid.id}
                          className="overflow-hidden border border-[#222222]/10 bg-[#FDFBF7]"
                        >
                          <video
                            src={vid.url}
                            controls
                            preload="metadata"
                            playsInline
                            className="aspect-video w-full bg-black"
                          />
                          {vid.caption && (
                            <p className="p-3 text-xs font-bold text-[#1E5336]">{vid.caption}</p>
                          )}
                        </div>
                      )
                    }

                    const embed = resolveVideoEmbed(vid.url)
                    return (
                      <div
                        key={vid.id}
                        className="overflow-hidden border border-[#222222]/10 bg-[#FDFBF7]"
                      >
                        {embed.kind === 'direct' ? (
                          <video
                            src={embed.src}
                            controls
                            preload="metadata"
                            playsInline
                            className="aspect-video w-full bg-black"
                          />
                        ) : embed.kind === 'youtube' || embed.kind === 'facebook' ? (
                          <div className="aspect-video w-full bg-black">
                            <iframe
                              src={embed.src}
                              title={vid.caption || `${event.title} video`}
                              className="h-full w-full"
                              loading="lazy"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                              allowFullScreen
                            />
                          </div>
                        ) : (
                          <div className="flex aspect-video flex-col items-center justify-center bg-stone-900 p-6 text-center text-white">
                            <Film size={28} className="text-[#E1A728]" />
                            <a
                              href={embed.src}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-3 border border-white/30 px-4 py-2 text-xs font-bold uppercase tracking-wider hover:bg-white hover:text-black"
                            >
                              Watch Video Clip
                            </a>
                          </div>
                        )}
                        {vid.caption && (
                          <p className="p-3 text-xs font-bold text-[#1E5336]">{vid.caption}</p>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>
            )}
          </article>
        )}
      </main>

      {/* Full-Screen Photo Lightbox Viewer (Swipe & Arrow Navigation) */}
      {lightboxIndex !== null && photos[lightboxIndex] && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/95 p-4 select-none"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div className="flex w-full max-w-6xl items-center justify-between text-white pb-3">
            <span className="text-xs font-bold tracking-wider text-white/80">
              {lightboxIndex + 1} / {photos.length}
            </span>
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              className="rounded-full bg-white/10 p-2 text-white hover:bg-white/25"
              aria-label="Close photo viewer"
            >
              <X size={20} />
            </button>
          </div>

          <div className="relative flex w-full max-w-6xl flex-1 items-center justify-center">
            {photos.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex((i) => (i === null ? null : (i - 1 + photos.length) % photos.length))
                }
                aria-label="Previous photo"
                className="absolute left-2 z-10 rounded-full bg-black/60 p-2.5 text-white hover:bg-black"
              >
                <ChevronLeft size={24} />
              </button>
            )}

            <img
              src={photos[lightboxIndex].url}
              alt={photos[lightboxIndex].caption || event?.title || 'Event Photo'}
              className="max-h-[78vh] max-w-full rounded object-contain"
            />

            {photos.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex((i) => (i === null ? null : (i + 1) % photos.length))
                }
                aria-label="Next photo"
                className="absolute right-2 z-10 rounded-full bg-black/60 p-2.5 text-white hover:bg-black"
              >
                <ChevronRight size={24} />
              </button>
            )}
          </div>

          {photos[lightboxIndex].caption && (
            <p className="mt-3 text-center text-xs text-white/90">{photos[lightboxIndex].caption}</p>
          )}
        </div>
      )}

      <Footer />
    </div>
  )
}
