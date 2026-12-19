'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Sparkles, Plus, Trash2, Calendar, DollarSign, Layers, CheckCircle2 } from 'lucide-react'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import { useAuth } from '@/context/AuthContext'
import { Button } from '@/components/ui/ActionButton'
import { Input } from '@/components/ui/Input'
import { Toast } from '@/components/ui/Toast'
import { Loader } from '@/components/ui/Loader'
import { Badge, RoleBadge, TitleBadge } from '@/components/ui/Badge'

interface CreatorListing {
  id: string
  title: string
  category: 'Clinic / Coaching' | 'Open Play Session' | 'Tournament' | 'Resort Package'
  scheduleDate: string
  pricePhp: number
  capacity: number
  status: 'Draft' | 'Published'
  description: string
}

export default function CreatorDashboardPage() {
  const { user, loading: authLoading } = useAuth()

  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)
  const [stats, setStats] = useState({ totalListings: 0, publishedListings: 0, totalBookings: 0, totalRevenue: 0 })
  const [listings, setListings] = useState<CreatorListing[]>([])
  const [bookings, setBookings] = useState<any[]>([])

  // Create listing form
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<CreatorListing['category']>('Clinic / Coaching')
  const [scheduleDate, setScheduleDate] = useState('')
  const [pricePhp, setPricePhp] = useState('500')
  const [capacity, setCapacity] = useState('12')
  const [status, setStatus] = useState<'Published' | 'Draft'>('Published')
  const [description, setDescription] = useState('')
  const [creating, setCreating] = useState(false)

  // Creator Application state (when a normal user visits /creator)
  const [allowApply, setAllowApply] = useState(true)
  const [appBio, setAppBio] = useState('')
  const [appPortfolio, setAppPortfolio] = useState('')
  const [myApps, setMyApps] = useState<any[]>([])
  const [submittingApp, setSubmittingApp] = useState(false)

  const isCreatorOrAdmin = user?.role === 'creator' || user?.role === 'admin'

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/creator/overview', { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.ok) {
        setStats(data.stats || { totalListings: 0, publishedListings: 0, totalBookings: 0, totalRevenue: 0 })
        setListings(Array.isArray(data.listings) ? data.listings : [])
        setBookings(Array.isArray(data.bookings) ? data.bookings : [])
      }
    } finally {
      setLoading(false)
    }
  }, [])

  const loadApplicationStatus = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/creator/apply', { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setAllowApply(Boolean(data.allowCreatorApplications))
        setMyApps(Array.isArray(data.applications) ? data.applications : [])
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      setLoading(false)
      return
    }
    if (isCreatorOrAdmin) {
      loadDashboard()
    } else {
      loadApplicationStatus()
    }
  }, [authLoading, user, isCreatorOrAdmin, loadDashboard, loadApplicationStatus])

  const handleCreateListing = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreating(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/creator/listings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          category,
          scheduleDate,
          pricePhp: Number(pricePhp),
          capacity: Number(capacity),
          status,
          description,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not create listing.' })
        return
      }
      setTitle('')
      setDescription('')
      setFeedback({ type: 'success', text: `Listing "${data.listing.title}" created.` })
      loadDashboard()
    } finally {
      setCreating(false)
    }
  }

  const handleToggleStatus = async (item: CreatorListing) => {
    const nextStatus = item.status === 'Published' ? 'Draft' : 'Published'
    const res = await fetch('/api/creator/listings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, status: nextStatus }),
    })
    if (res.ok) {
      loadDashboard()
      setFeedback({ type: 'info', text: `"${item.title}" moved to ${nextStatus}.` })
    }
  }

  const handleDeleteListing = async (item: CreatorListing) => {
    if (!confirm(`Delete listing "${item.title}"?`)) return
    const res = await fetch(`/api/creator/listings?id=${encodeURIComponent(item.id)}`, {
      method: 'DELETE',
    })
    if (res.ok) {
      loadDashboard()
      setFeedback({ type: 'info', text: `Listing "${item.title}" removed.` })
    }
  }

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmittingApp(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/creator/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bio: appBio, portfolioUrl: appPortfolio }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not submit application.' })
        return
      }
      setAppBio('')
      setAppPortfolio('')
      setFeedback({ type: 'success', text: 'Creator application submitted for admin review.' })
      loadApplicationStatus()
    } finally {
      setSubmittingApp(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] flex flex-col">
      <Header />

      <main className="flex-1 pt-28 pb-16 px-4 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-6xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222222]/15 pb-5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#E1A728]">
                Creator Studio
              </p>
              <div className="flex flex-wrap items-center gap-2.5 mt-1">
                <h1 className="font-serif text-3xl text-[#1E5336]">Creator Dashboard</h1>
                {user && <RoleBadge role={user.role} />}
                {user?.activeTitle && (
                  <TitleBadge
                    name={user.activeTitle.name}
                    color={user.activeTitle.color}
                    icon={user.activeTitle.icon}
                    rarity={user.activeTitle.rarity}
                  />
                )}
              </div>
              <p className="text-xs text-[#6B756B] mt-1">
                Create and manage your own sessions/listings, view attendee bookings, and track performance.
              </p>
            </div>
            {user?.role === 'admin' && (
              <Link
                href="/admin/users"
                className="border border-[#1E5336]/30 bg-white px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-[#1E5336]"
              >
                Open Admin Panel
              </Link>
            )}
          </div>

          {feedback && (
            <Toast variant={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />
          )}

          {authLoading || loading ? (
            <div className="border border-[#222222]/15 bg-[#FDFBF7] p-12 flex justify-center">
              <Loader label="Loading Creator Dashboard..." />
            </div>
          ) : !isCreatorOrAdmin ? (
            <div className="border border-[#222222]/15 bg-[#FDFBF7] p-8 space-y-5 max-w-2xl">
              <div className="flex items-center gap-2 text-[#1E5336]">
                <Sparkles size={20} />
                <h2 className="font-serif text-2xl">Become a Verified Creator</h2>
              </div>
              <p className="text-xs text-[#6B756B] leading-relaxed">
                Your current role is <strong>user</strong>. Creator Dashboard access requires the{' '}
                <strong>creator</strong> role approved by an administrator.
              </p>

              {myApps.some((a) => a.status === 'pending') ? (
                <Toast
                  variant="info"
                  message="Your creator application is currently pending admin approval."
                />
              ) : allowApply ? (
                <form onSubmit={handleSubmitApplication} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]">
                      What clinics, sessions, or events do you plan to host? *
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={appBio}
                      onChange={(e) => setAppBio(e.target.value)}
                      className="w-full border border-[#222222]/20 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#1E5336]"
                      placeholder="Describe your coaching background or event plans..."
                    />
                  </div>
                  <Input
                    label="Portfolio or Social Link (Optional)"
                    value={appPortfolio}
                    onChange={(e) => setAppPortfolio(e.target.value)}
                    placeholder="https://..."
                  />
                  <Button type="submit" loading={submittingApp}>
                    Submit Creator Application
                  </Button>
                </form>
              ) : (
                <Toast
                  variant="info"
                  message="Creator applications are currently paused by site administrators."
                />
              )}
            </div>
          ) : (
            <div className="space-y-8">
              {/* Stats Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 space-y-1">
                  <div className="flex items-center justify-between text-[#6B756B]">
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em]">Your Listings</span>
                    <Layers size={16} className="text-[#1E5336]" />
                  </div>
                  <p className="font-serif text-3xl font-bold text-[#1E5336]">{stats.totalListings}</p>
                  <p className="text-[11px] text-[#6B756B]">{stats.publishedListings} published</p>
                </div>

                <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 space-y-1">
                  <div className="flex items-center justify-between text-[#6B756B]">
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em]">Bookings</span>
                    <Calendar size={16} className="text-[#1E5336]" />
                  </div>
                  <p className="font-serif text-3xl font-bold text-[#1E5336]">{stats.totalBookings}</p>
                  <p className="text-[11px] text-[#6B756B]">Tracked reservations</p>
                </div>

                <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 space-y-1">
                  <div className="flex items-center justify-between text-[#6B756B]">
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em]">Confirmed Revenue</span>
                    <DollarSign size={16} className="text-[#E1A728]" />
                  </div>
                  <p className="font-serif text-3xl font-bold text-[#1E5336]">
                    ₱{Number(stats.totalRevenue || 0).toLocaleString()}
                  </p>
                  <p className="text-[11px] text-[#6B756B]">Paid / confirmed bookings</p>
                </div>
              </div>

              {/* Create Listing Form */}
              <form
                onSubmit={handleCreateListing}
                className="border border-[#222222]/15 bg-[#FDFBF7] p-6 space-y-4"
              >
                <h2 className="font-serif text-xl text-[#1E5336]">Create New Creator Listing</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <Input
                      label="Listing Title"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Saturday Beginner Pickleball Clinic"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as any)}
                      className="w-full border border-[#222222]/20 bg-white px-3 py-2.5 text-sm outline-none"
                    >
                      <option value="Clinic / Coaching">Clinic / Coaching</option>
                      <option value="Open Play Session">Open Play Session</option>
                      <option value="Tournament">Tournament</option>
                      <option value="Resort Package">Resort Package</option>
                    </select>
                  </div>
                  <Input
                    label="Schedule Date"
                    type="date"
                    required
                    value={scheduleDate}
                    onChange={(e) => setScheduleDate(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    label="Price (PHP)"
                    type="number"
                    min="0"
                    value={pricePhp}
                    onChange={(e) => setPricePhp(e.target.value)}
                  />
                  <Input
                    label="Player Capacity"
                    type="number"
                    min="1"
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                  />
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]">
                      Initial Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as any)}
                      className="w-full border border-[#222222]/20 bg-white px-3 py-2.5 text-sm outline-none"
                    >
                      <option value="Published">Published</option>
                      <option value="Draft">Draft</option>
                    </select>
                  </div>
                </div>

                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional details, equipment included, or skill requirements..."
                  className="w-full border border-[#222222]/20 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#1E5336]"
                />

                <Button type="submit" loading={creating}>
                  <Plus size={14} /> Publish Listing
                </Button>
              </form>

              {/* My Listings Table */}
              <section className="space-y-3">
                <h2 className="font-serif text-2xl text-[#1E5336]">Your Listings ({listings.length})</h2>
                {listings.length === 0 ? (
                  <div className="border border-[#222222]/15 bg-[#FDFBF7] p-8 text-center text-xs text-[#6B756B]">
                    No listings created yet. Use the form above to publish your first session or clinic.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {listings.map((item) => (
                      <div key={item.id} className="border border-[#222222]/15 bg-[#FDFBF7] p-4 space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-serif text-lg font-bold text-[#1E5336]">{item.title}</h3>
                            <p className="text-[11px] text-[#6B756B]">
                              {item.category} · {item.scheduleDate} · ₱{item.pricePhp.toLocaleString()} · Cap {item.capacity}
                            </p>
                          </div>
                          <Badge variant={item.status === 'Published' ? 'success' : 'warning'}>
                            {item.status}
                          </Badge>
                        </div>
                        {item.description && <p className="text-[#222222]/85">{item.description}</p>}
                        <div className="flex gap-2 pt-1">
                          <Button type="button" size="sm" variant="outline" onClick={() => handleToggleStatus(item)}>
                            <CheckCircle2 size={12} />{' '}
                            {item.status === 'Published' ? 'Move to Draft' : 'Publish'}
                          </Button>
                          <Button type="button" size="sm" variant="danger" onClick={() => handleDeleteListing(item)}>
                            <Trash2 size={12} /> Delete
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Bookings List */}
              <section className="space-y-3">
                <h2 className="font-serif text-2xl text-[#1E5336]">Attributed Bookings ({bookings.length})</h2>
                <div className="border border-[#222222]/15 bg-[#FDFBF7] divide-y divide-[#222222]/10">
                  {bookings.length === 0 ? (
                    <p className="p-6 text-center text-xs text-[#6B756B]">
                      No bookings attributed to your creator account yet.
                    </p>
                  ) : (
                    bookings.map((b) => (
                      <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                        <div>
                          <span className="font-mono font-bold text-[#1E5336]">{b.reference}</span>
                          <p className="text-[11px] text-[#6B756B]">
                            {b.facilityName} · {b.guestName} · {b.checkIn}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold">₱{Number(b.amount || 0).toLocaleString()}</span>
                          <Badge variant={b.status === 'confirmed' ? 'success' : 'default'}>{b.status}</Badge>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  )
}

