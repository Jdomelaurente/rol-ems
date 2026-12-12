'use client'

import React, { useState, useEffect, useMemo, useCallback } from 'react'
import Link from 'next/link'
import {
  Calendar,
  Plus,
  Edit,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Search,
  Upload,
  X,
  ArrowLeft,
  Loader2,
  Film,
  Image as ImageIcon,
  GripVertical,
  Star,
  Link2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from 'lucide-react'
import type {
  EventRecord,
  EventMediaInput,
  EventType,
  EventStatus,
  EventTimelineOverride,
} from '@/lib/events/service'

const PAGE_SIZE = 8

type DraftMedia = EventMediaInput & { tempKey: string }

export default function AdminEventsManagerPage() {
  const [events, setEvents] = useState<EventRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploadingCover, setUploadingCover] = useState(false)
  const [uploadingGallery, setUploadingGallery] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // Search, Filter, Sort, Pagination
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | EventStatus>('all')
  const [typeFilter, setTypeFilter] = useState<'all' | EventType>('all')
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'title_asc'>('date_desc')
  const [currentPage, setCurrentPage] = useState(1)

  // Modal Form State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState<EventRecord | null>(null)
  const [modalError, setModalError] = useState<string | null>(null)

  const [title, setTitle] = useState('')
  const [type, setType] = useState<EventType>('Event')
  const [date, setDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [time, setTime] = useState('')
  const [location, setLocation] = useState('')
  const [description, setDescription] = useState('')
  const [coverImageUrl, setCoverImageUrl] = useState('')
  const [status, setStatus] = useState<EventStatus>('Published')
  const [timelineOverride, setTimelineOverride] = useState<EventTimelineOverride>('auto')
  const [gallery, setGallery] = useState<DraftMedia[]>([])
  const [videoLinkInput, setVideoLinkInput] = useState('')
  const [videoCaptionInput, setVideoCaptionInput] = useState('')
  const [dragIndex, setDragIndex] = useState<number | null>(null)

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<EventRecord | null>(null)

  const loadEvents = useCallback(async () => {
    try {
      const res = await fetch('/api/events?view=admin', { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'Failed to load events.' })
        return
      }
      setEvents(Array.isArray(data.events) ? data.events : [])
    } catch {
      setFeedback({ type: 'error', message: 'Network error loading events.' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadEvents()
  }, [loadEvents])

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, statusFilter, typeFilter, sortBy])

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const filtered = events.filter((ev) => {
      if (statusFilter !== 'all' && ev.status !== statusFilter) return false
      if (typeFilter !== 'all' && ev.type !== typeFilter) return false
      if (q) {
        const hit =
          ev.title.toLowerCase().includes(q) ||
          (ev.location || '').toLowerCase().includes(q) ||
          (ev.description || '').toLowerCase().includes(q)
        if (!hit) return false
      }
      return true
    })

    return [...filtered].sort((a, b) => {
      if (sortBy === 'date_asc') return a.date.localeCompare(b.date)
      if (sortBy === 'title_asc') return a.title.localeCompare(b.title)
      return b.date.localeCompare(a.date)
    })
  }, [events, searchQuery, statusFilter, typeFilter, sortBy])

  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / PAGE_SIZE))
  const paginatedEvents = filteredEvents.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  )

  const openCreateModal = () => {
    setEditingEvent(null)
    setTitle('')
    setType('Event')
    setDate(new Date().toISOString().slice(0, 10))
    setEndDate('')
    setTime('')
    setLocation('ROL-EMS Resort & Sports Center, Davao City')
    setDescription('')
    setCoverImageUrl('')
    setStatus('Published')
    setTimelineOverride('auto')
    setGallery([])
    setVideoLinkInput('')
    setVideoCaptionInput('')
    setModalError(null)
    setIsModalOpen(true)
  }

  const openEditModal = (ev: EventRecord) => {
    setEditingEvent(ev)
    setTitle(ev.title)
    setType(ev.type)
    setDate(ev.date)
    setEndDate(ev.endDate || '')
    setTime(ev.time || '')
    setLocation(ev.location || '')
    setDescription(ev.description || '')
    setCoverImageUrl(ev.coverImageUrl)
    setStatus(ev.status)
    setTimelineOverride(ev.timelineOverride)
    setGallery(
      (ev.media || []).map((m, idx) => ({
        id: m.id,
        mediaType: m.mediaType,
        url: m.url,
        caption: m.caption,
        sortOrder: idx,
        tempKey: `${m.id}-${idx}`,
      }))
    )
    setVideoLinkInput('')
    setVideoCaptionInput('')
    setModalError(null)
    setIsModalOpen(true)
  }

  const handleCoverUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const file = files[0]
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type.toLowerCase())) {
      setModalError('Cover image must be JPG, PNG, or WebP.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setModalError('Cover image exceeds 5MB limit.')
      return
    }

    setUploadingCover(true)
    setModalError(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch('/api/events/upload', { method: 'POST', body: formData })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setModalError(data.error || 'Failed to upload cover image.')
        return
      }
      setCoverImageUrl(data.url)
    } catch {
      setModalError('Network error uploading cover image.')
    } finally {
      setUploadingCover(false)
    }
  }

  const handleGalleryUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploadingGallery(true)
    setModalError(null)

    try {
      const formData = new FormData()
      Array.from(files).forEach((f) => formData.append('file', f))

      const res = await fetch('/api/events/upload', { method: 'POST', body: formData })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setModalError(data.error || 'Failed to upload gallery media.')
        return
      }

      const uploadedFiles: { url: string; mediaType: 'photo' | 'video_file' }[] = Array.isArray(data.files)
        ? data.files
        : [{ url: data.url, mediaType: data.mediaType || 'photo' }]

      const added: DraftMedia[] = uploadedFiles.map((item, i) => ({
        mediaType: item.mediaType,
        url: item.url,
        sortOrder: gallery.length + i,
        tempKey: `up-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      }))

      setGallery((prev) => [...prev, ...added])
      // Auto-fill cover image if none chosen yet and an image was uploaded
      if (!coverImageUrl) {
        const firstPhoto = added.find((a) => a.mediaType === 'photo')
        if (firstPhoto) setCoverImageUrl(firstPhoto.url)
      }
    } catch {
      setModalError('Network error uploading gallery media.')
    } finally {
      setUploadingGallery(false)
    }
  }

  const handleAddVideoLink = () => {
    const trimmed = videoLinkInput.trim()
    if (!trimmed) return
    if (!/^https?:\/\//i.test(trimmed)) {
      setModalError('Video link must start with https:// or http:// (YouTube, Facebook, or direct MP4).')
      return
    }

    setGallery((prev) => [
      ...prev,
      {
        mediaType: 'video_link',
        url: trimmed,
        caption: videoCaptionInput.trim() || undefined,
        sortOrder: prev.length,
        tempKey: `lnk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      },
    ])
    setVideoLinkInput('')
    setVideoCaptionInput('')
    setModalError(null)
  }

  const handleDropGalleryItem = (targetIdx: number) => {
    if (dragIndex === null || dragIndex === targetIdx) {
      setDragIndex(null)
      return
    }
    setGallery((prev) => {
      const next = [...prev]
      const [moved] = next.splice(dragIndex, 1)
      next.splice(targetIdx, 0, moved)
      return next.map((m, i) => ({ ...m, sortOrder: i }))
    })
    setDragIndex(null)
  }

  const moveGalleryItem = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= gallery.length) return
    setGallery((prev) => {
      const next = [...prev]
      const temp = next[index]
      next[index] = next[target]
      next[target] = temp
      return next.map((m, i) => ({ ...m, sortOrder: i }))
    })
  }

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault()
    setModalError(null)

    if (!title.trim()) {
      setModalError('Event title is required.')
      return
    }
    if (!date) {
      setModalError('Event date is required.')
      return
    }
    if (endDate && endDate < date) {
      setModalError('End date cannot be earlier than the start date.')
      return
    }
    if (!coverImageUrl.trim()) {
      setModalError('A cover image is required. Upload one or choose a photo from the gallery.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        title: title.trim(),
        type,
        date,
        endDate: endDate || '',
        time: time.trim(),
        location: location.trim(),
        description: description.trim(),
        coverImageUrl: coverImageUrl.trim(),
        status,
        timelineOverride,
        media: gallery.map((m, idx) => ({
          id: m.id,
          mediaType: m.mediaType,
          url: m.url,
          caption: m.caption,
          sortOrder: idx,
        })),
      }

      const res = await fetch('/api/events', {
        method: editingEvent ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingEvent ? { id: editingEvent.id, updates: payload } : payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setModalError(data.error || 'Could not save event.')
        return
      }

      setIsModalOpen(false)
      setFeedback({
        type: 'success',
        message: editingEvent
          ? `Event "${title.trim()}" updated successfully.`
          : `Event "${title.trim()}" created successfully.`,
      })
      await loadEvents()
    } catch {
      setModalError('Network error saving event.')
    } finally {
      setSaving(false)
    }
  }

  const handleQuickTimelineToggle = async (ev: EventRecord, nextOverride: EventTimelineOverride) => {
    setSaving(true)
    try {
      const res = await fetch('/api/events', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: ev.id, updates: { timelineOverride: nextOverride } }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || 'Failed to update event classification.' })
        return
      }
      setFeedback({ type: 'success', message: `Updated timeline classification for "${ev.title}".` })
      await loadEvents()
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setSaving(true)
    try {
      const res = await fetch(`/api/events?id=${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || 'Failed to delete event.' })
      } else {
        setFeedback({
          type: 'success',
          message: `Event "${deleteTarget.title}" and its media files were deleted.`,
        })
        await loadEvents()
      }
      setDeleteTarget(null)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pb-20">
      {/* Header */}
      <div className="border-b border-[#222222]/15 bg-[#FDFBF7] px-6 py-6">
        <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#1E5336]">
              <Calendar size={14} /> Events &amp; Highlights Manager
            </div>
            <h1 className="mt-1 font-serif text-3xl text-[#1E5336]">
              Events, Tournaments &amp; Photo/Video Highlights
            </h1>
            <p className="mt-1 text-xs text-[#6B756B]">
              Create upcoming announcements or upload photos &amp; videos of past events. Visitors have view-only access to Published events.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/events"
              target="_blank"
              className="flex items-center gap-1.5 border border-[#1E5336]/30 bg-white px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#1E5336] hover:bg-stone-50"
            >
              <ExternalLink size={13} /> View Public Events
            </Link>
            <Link
              href="/admin/dashboard"
              className="flex items-center gap-1.5 border border-[#222222]/20 bg-white px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#222222] hover:bg-stone-50"
            >
              <ArrowLeft size={13} /> Dashboard
            </Link>
            <button
              onClick={openCreateModal}
              className="flex items-center gap-2 bg-[#1E5336] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#FDFBF7] hover:bg-[#153b26] transition"
            >
              <Plus size={14} /> Create Event
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="mx-auto max-w-7xl px-6 py-6 space-y-5">
        {feedback && (
          <div
            className={`flex items-center justify-between p-4 text-xs font-bold border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-rose-50 border-rose-300 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
              <span>{feedback.message}</span>
            </div>
            <button onClick={() => setFeedback(null)} className="opacity-60 hover:opacity-100">
              <X size={15} />
            </button>
          </div>
        )}

        <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-xs space-y-4">
          {/* Search, Filter & Sort Controls */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-3 text-[#6B756B]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, location..."
                className="w-full border border-[#222222]/20 bg-white pl-9 pr-3 py-2 text-xs outline-none focus:border-[#1E5336]"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as any)}
              className="border border-[#222222]/20 bg-white px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
            >
              <option value="all">All Types</option>
              <option value="Event">Event</option>
              <option value="Tournament">Tournament</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="border border-[#222222]/20 bg-white px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
            >
              <option value="all">All Statuses</option>
              <option value="Published">Published</option>
              <option value="Draft">Draft (Hidden)</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="border border-[#222222]/20 bg-white px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
            >
              <option value="date_desc">Sort: Date Newest First</option>
              <option value="date_asc">Sort: Date Oldest First</option>
              <option value="title_asc">Sort: Title A → Z</option>
            </select>
          </div>

          {/* Events Table */}
          {loading ? (
            <div className="p-12 text-center text-xs text-[#6B756B]">
              <Loader2 className="mx-auto mb-2 animate-spin text-[#1E5336]" size={24} />
              Loading events...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#222222]/15 bg-[#F3F0EC] text-[10px] uppercase tracking-wider text-[#6B756B]">
                    <th className="p-3">Event</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Date &amp; Time</th>
                    <th className="p-3">Timeline</th>
                    <th className="p-3 text-center">Media</th>
                    <th className="p-3 text-center">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222222]/10">
                  {paginatedEvents.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-[#6B756B]">
                        No events found. Click <strong>Create Event</strong> to post your first event or highlight gallery.
                      </td>
                    </tr>
                  ) : (
                    paginatedEvents.map((ev) => (
                      <tr key={ev.id} className="hover:bg-white transition">
                        <td className="p-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={ev.coverImageUrl}
                              alt={ev.title}
                              className="h-12 w-16 rounded object-cover border border-[#222222]/15 shrink-0"
                            />
                            <div>
                              <div className="font-bold text-sm text-[#1E5336]">{ev.title}</div>
                              <div className="text-[11px] text-[#6B756B]">{ev.location || 'ROL-EMS Resort'}</div>
                            </div>
                          </div>
                        </td>
                        <td className="p-3">
                          <span className="border border-[#1E5336]/20 bg-[#F3F0EC] px-2 py-0.5 text-[10px] font-bold uppercase text-[#1E5336]">
                            {ev.type}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="font-mono font-bold text-[#222222]">
                            {ev.date}
                            {ev.endDate && ev.endDate !== ev.date ? ` → ${ev.endDate}` : ''}
                          </div>
                          {ev.time && <div className="text-[11px] text-[#6B756B]">{ev.time}</div>}
                        </td>
                        <td className="p-3">
                          <div className="flex flex-col gap-1">
                            <span
                              className={`inline-block w-fit border px-2 py-0.5 text-[9px] font-bold uppercase ${
                                ev.badge === 'Today'
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : ev.badge === 'Upcoming'
                                  ? 'bg-amber-100 text-amber-800 border-amber-300'
                                  : 'bg-stone-200 text-stone-700 border-stone-300'
                              }`}
                            >
                              {ev.badge}
                            </span>
                            <select
                              value={ev.timelineOverride}
                              disabled={saving}
                              onChange={(e) =>
                                handleQuickTimelineToggle(ev, e.target.value as EventTimelineOverride)
                              }
                              className="border border-[#222222]/15 bg-white px-1.5 py-0.5 text-[10px] outline-none"
                            >
                              <option value="auto">Auto by date</option>
                              <option value="upcoming">Force Upcoming</option>
                              <option value="past">Force Past</option>
                            </select>
                          </div>
                        </td>
                        <td className="p-3 text-center text-[11px] text-[#6B756B]">
                          <span className="font-bold text-[#1E5336]">{ev.media.length}</span> items
                        </td>
                        <td className="p-3 text-center">
                          <span
                            className={`inline-block border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              ev.status === 'Published'
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                : 'bg-stone-100 border-stone-300 text-stone-700'
                            }`}
                          >
                            {ev.status}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => openEditModal(ev)}
                              className="border border-[#222222]/20 p-1.5 text-[#1E5336] hover:bg-[#1E5336] hover:text-white transition"
                              title="Edit event & gallery"
                            >
                              <Edit size={14} />
                            </button>
                            <button
                              onClick={() => setDeleteTarget(ev)}
                              className="border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-600 hover:text-white transition"
                              title="Delete event"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#222222]/10 pt-3 text-xs text-[#6B756B]">
            <span>
              Showing {filteredEvents.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, filteredEvents.length)} of {filteredEvents.length} events
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="flex items-center gap-1 border border-[#222222]/20 bg-white px-2.5 py-1 disabled:opacity-40"
              >
                <ChevronLeft size={13} /> Prev
              </button>
              <span className="font-bold text-[#222222]">
                Page {currentPage} of {totalPages}
              </span>
              <button
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="flex items-center gap-1 border border-[#222222]/20 bg-white px-2.5 py-1 disabled:opacity-40"
              >
                Next <ChevronRight size={13} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* CREATE / EDIT EVENT MODAL                                             */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
          <div className="w-full max-w-3xl border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl my-8 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <h3 className="font-serif text-2xl text-[#1E5336]">
                {editingEvent ? `Edit Event: ${editingEvent.title}` : 'Create New Event / Highlight'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-[#6B756B] hover:text-black">
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 flex items-center gap-2 border border-rose-300 bg-rose-50 p-3 text-xs font-bold text-rose-900">
                <AlertTriangle size={15} /> {modalError}
              </div>
            )}

            <form onSubmit={handleSaveEvent} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Event Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. ROL-EMS Summer Pickleball Open 2026"
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Type *
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as EventType)}
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                  >
                    <option value="Event">Event</option>
                    <option value="Tournament">Tournament</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    End Date (optional)
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Time
                  </label>
                  <input
                    type="text"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    placeholder="e.g. 8:00 AM – 6:00 PM"
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="ROL-EMS Courts, Davao City"
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Timeline Placement
                  </label>
                  <select
                    value={timelineOverride}
                    onChange={(e) => setTimelineOverride(e.target.value as EventTimelineOverride)}
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                  >
                    <option value="auto">Automatic (from Date)</option>
                    <option value="upcoming">Mark as Upcoming</option>
                    <option value="past">Mark as Past / Highlights</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Visibility Status *
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as EventStatus)}
                    className="w-full border border-[#222222]/20 bg-white p-2.5 font-bold text-[#1E5336] outline-none"
                  >
                    <option value="Published">Published (Visible to Visitors)</option>
                    <option value="Draft">Draft (Admin Only)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                  Description / Results Summary
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Share schedule details, categories, winners, and highlights..."
                  className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                />
              </div>

              {/* Cover Image Upload (Required) */}
              <div className="border border-[#222222]/15 bg-[#F3F0EC] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold uppercase tracking-wider text-[#6B756B]">
                    Cover Image * (JPG, PNG, WebP · Max 5MB)
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 bg-[#1E5336] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#153b26]">
                    {uploadingCover ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                    {uploadingCover ? 'Uploading...' : 'Upload Cover Image'}
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      disabled={uploadingCover}
                      onChange={(e) => handleCoverUpload(e.target.files)}
                      className="hidden"
                    />
                  </label>
                </div>
                {coverImageUrl && (
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={coverImageUrl}
                      alt="Event Cover"
                      className="h-20 w-32 rounded object-cover border-2 border-[#1E5336]"
                    />
                    <span className="text-[11px] text-[#1E5336] font-bold">
                      Cover image selected. You can also click the star icon on any gallery photo below to make it the cover.
                    </span>
                  </div>
                )}
              </div>

              {/* Gallery Upload & Video Links + Drag Reorder */}
              <div className="border border-[#222222]/15 bg-[#F3F0EC] p-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold uppercase tracking-wider text-[#6B756B]">
                      Event Gallery (Photos max 5MB · Videos MP4/WebM max 100MB)
                    </span>
                    <p className="text-[10px] text-[#6B756B]">
                      Drag cards to reorder gallery items. Click the star on any photo to set it as cover.
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 bg-[#1E5336] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#153b26]">
                    {uploadingGallery ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                    {uploadingGallery ? 'Uploading...' : 'Upload Photos / Videos'}
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp,video/mp4,video/webm"
                      multiple
                      disabled={uploadingGallery}
                      onChange={(e) => handleGalleryUpload(e.target.files)}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Add YouTube / Facebook / Direct Video Link */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={videoLinkInput}
                    onChange={(e) => setVideoLinkInput(e.target.value)}
                    placeholder="Paste YouTube or Facebook video URL..."
                    className="md:col-span-2 border border-[#222222]/20 bg-white px-2.5 py-1.5 text-xs outline-none"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={videoCaptionInput}
                      onChange={(e) => setVideoCaptionInput(e.target.value)}
                      placeholder="Caption (optional)"
                      className="flex-1 min-w-0 border border-[#222222]/20 bg-white px-2 py-1.5 text-xs outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddVideoLink}
                      className="flex items-center gap-1 border border-[#1E5336] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#1E5336] shrink-0"
                    >
                      <Link2 size={12} /> Add Link
                    </button>
                  </div>
                </div>

                {/* Draggable Gallery Items */}
                {gallery.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 pt-1">
                    {gallery.map((item, idx) => {
                      const isCover = item.mediaType === 'photo' && coverImageUrl === item.url
                      return (
                        <div
                          key={item.tempKey}
                          draggable
                          onDragStart={() => setDragIndex(idx)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => handleDropGalleryItem(idx)}
                          className={`relative border bg-white p-1.5 cursor-grab active:cursor-grabbing ${
                            isCover ? 'border-2 border-[#E1A728]' : 'border-[#222222]/15'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] text-[#6B756B] mb-1">
                            <span className="inline-flex items-center gap-1 font-bold">
                              <GripVertical size={11} /> #{idx + 1}
                            </span>
                            <div className="flex items-center gap-1">
                              {item.mediaType === 'photo' && (
                                <button
                                  type="button"
                                  onClick={() => setCoverImageUrl(item.url)}
                                  title="Use as Cover Image"
                                  className={`p-0.5 ${isCover ? 'text-[#E1A728]' : 'text-[#6B756B] hover:text-[#E1A728]'}`}
                                >
                                  <Star size={12} fill={isCover ? 'currentColor' : 'none'} />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setGallery((prev) => prev.filter((g) => g.tempKey !== item.tempKey))}
                                title="Remove from gallery"
                                className="p-0.5 text-rose-600 hover:bg-rose-50"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          </div>

                          {item.mediaType === 'photo' ? (
                            <img src={item.url} alt="" className="h-24 w-full object-cover rounded-xs" />
                          ) : item.mediaType === 'video_file' ? (
                            <div className="flex h-24 w-full flex-col items-center justify-center bg-stone-900 text-white rounded-xs px-2 text-center">
                              <Film size={20} className="text-[#E1A728]" />
                              <span className="mt-1 text-[10px] font-bold">Uploaded Video</span>
                            </div>
                          ) : (
                            <div className="flex h-24 w-full flex-col items-center justify-center bg-[#1E5336] text-white rounded-xs px-2 text-center">
                              <Link2 size={18} className="text-[#E1A728]" />
                              <span className="mt-1 text-[10px] font-bold line-clamp-2 break-all">
                                {item.caption || 'Video Link'}
                              </span>
                            </div>
                          )}

                          <div className="mt-1 flex items-center justify-between text-[10px] text-[#6B756B]">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveGalleryItem(idx, -1)}
                              className="px-1 border border-[#222222]/15 disabled:opacity-30"
                              title="Move Left"
                            >
                              ←
                            </button>
                            <span className="inline-flex items-center gap-0.5 text-[9px] uppercase font-bold">
                              {item.mediaType === 'photo' ? (
                                <ImageIcon size={10} />
                              ) : (
                                <Film size={10} />
                              )}
                              {item.mediaType === 'photo' ? 'Photo' : 'Video'}
                            </span>
                            <button
                              type="button"
                              disabled={idx === gallery.length - 1}
                              onClick={() => moveGalleryItem(idx, 1)}
                              className="px-1 border border-[#222222]/15 disabled:opacity-30"
                              title="Move Right"
                            >
                              →
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-[#222222]/10 pt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="border border-[#222222]/20 px-4 py-2 font-bold uppercase text-[#6B756B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingCover || uploadingGallery}
                  className="bg-[#1E5336] px-5 py-2 font-bold uppercase tracking-wider text-white hover:bg-[#153b26] disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingEvent ? 'Save Event Changes' : 'Create Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* DELETE EVENT CONFIRMATION MODAL                                       */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl space-y-4">
            <h3 className="font-serif text-xl text-rose-800">Confirm Event Deletion</h3>
            <p className="text-xs text-[#222222]">
              Are you sure you want to delete <strong>{deleteTarget.title}</strong>? This will remove the event and delete all of its uploaded cover/gallery photos and videos.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteTarget(null)}
                className="border border-[#222222]/20 px-4 py-2 text-xs font-bold uppercase text-[#6B756B]"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={saving}
                className="bg-rose-600 px-4 py-2 text-xs font-bold uppercase text-white hover:bg-rose-700"
              >
                {saving ? 'Deleting...' : 'Yes, Delete Event'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
