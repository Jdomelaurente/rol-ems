'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { usePickleball } from '@/context/PickleballContext'
import { Coach, CoachingBooking, TrainingPackage } from '@/lib/data'
import {
  GraduationCap,
  Users,
  Calendar,
  Clock,
  Plus,
  Edit,
  Trash2,
  CheckCircle2,
  XCircle,
  Trophy,
  Star,
  Search,
  Filter,
  ArrowLeft,
  ExternalLink,
  Award,
  DollarSign,
  Phone,
  BookOpen,
  Check,
  AlertCircle,
  ChevronDown,
} from 'lucide-react'

const ALL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const COMMON_TIME_SLOTS = [
  '6:00 AM',
  '7:00 AM',
  '8:00 AM',
  '9:00 AM',
  '10:00 AM',
  '11:00 AM',
  '1:00 PM',
  '2:00 PM',
  '3:00 PM',
  '4:00 PM',
  '5:00 PM',
  '6:00 PM',
]

export default function AdminCoachingPage() {
  const {
    coaches = [],
    coachingBookings = [],
    addCoach,
    updateCoach,
    deleteCoach,
    bookCoachingSession,
    updateCoachingBookingStatus,
    deleteCoachingBooking,
  } = usePickleball()

  const [activeTab, setActiveTab] = useState<'bookings' | 'coaches'>('bookings')

  // Search & Filters for Bookings
  const [searchQuery, setSearchQuery] = useState('')
  const [coachFilter, setCoachFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState<'All' | 'confirmed' | 'completed' | 'cancelled'>('All')

  // Modal States
  const [isCoachModalOpen, setIsCoachModalOpen] = useState(false)
  const [editingCoach, setEditingCoach] = useState<Coach | null>(null)
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false)

  // Delete Confirmation State
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'coach' | 'booking'
    id: string
    title: string
    subtitle?: string
  } | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isSavingCoach, setIsSavingCoach] = useState(false)
  const [isSavingBooking, setIsSavingBooking] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error'
    message: string
  } | null>(null)

  // Coach Form State
  const [coachName, setCoachName] = useState('')
  const [coachTitle, setCoachTitle] = useState('')
  const [coachAvatar, setCoachAvatar] = useState('')
  const [coachSport, setCoachSport] = useState<'Pickleball'>('Pickleball')
  const [coachBio, setCoachBio] = useState('')
  const [coachHourlyRate, setCoachHourlyRate] = useState(450)
  const [coachExpYears, setCoachExpYears] = useState(5)
  const [coachRating, setCoachRating] = useState(4.8)
  const [coachDays, setCoachDays] = useState<string[]>([
    'Monday',
    'Wednesday',
    'Friday',
  ])
  const [coachTimeSlots, setCoachTimeSlots] = useState<string[]>([
    '7:00 AM',
    '9:00 AM',
    '11:00 AM',
    '2:00 PM',
    '4:00 PM',
  ])
  const [coachPackages, setCoachPackages] = useState<TrainingPackage[]>([])

  // Temporary package state for adding to coach
  const [newPkgName, setNewPkgName] = useState('')
  const [newPkgSessions, setNewPkgSessions] = useState(4)
  const [newPkgPrice, setNewPkgPrice] = useState(1800)
  const [newPkgDesc, setNewPkgDesc] = useState('')

  // Manual Booking Form State
  const [bookStudentName, setBookStudentName] = useState('')
  const [bookStudentContact, setBookStudentContact] = useState('')
  const [bookCoachId, setBookCoachId] = useState(coaches[0]?.id || '')
  const [bookDate, setBookDate] = useState(() => new Date().toISOString().split('T')[0])
  const [bookTimeSlot, setBookTimeSlot] = useState('')
  const [bookPackageName, setBookPackageName] = useState('Standard 1-Hour Session')
  const [bookNotes, setBookNotes] = useState('')

  // Metrics Calculations
  const totalCoachesCount = coaches.length
  const confirmedBookings = coachingBookings.filter((b) => b.status === 'confirmed')
  const completedBookings = coachingBookings.filter((b) => b.status === 'completed')
  const totalCoachingRevenue = coachingBookings
    .filter((b) => b.status === 'confirmed' || b.status === 'completed')
    .reduce((sum, b) => sum + (b.totalPrice || 0), 0)

  // Filtered Bookings
  const filteredBookings = coachingBookings.filter((b) => {
    const q = searchQuery.toLowerCase().trim()
    const matchesSearch =
      !q ||
      b.playerName.toLowerCase().includes(q) ||
      b.coachName.toLowerCase().includes(q) ||
      b.playerContact.toLowerCase().includes(q)

    const matchesCoach = coachFilter === 'All' || b.coachId === coachFilter
    const matchesStatus = statusFilter === 'All' || b.status === statusFilter

    return matchesSearch && matchesCoach && matchesStatus
  })

  // Open Coach Modal
  const handleOpenAddCoach = () => {
    setEditingCoach(null)
    setCoachName('')
    setCoachTitle('IPTPA / PPR Certified Coach')
    setCoachAvatar('')
    setCoachBio('')
    setCoachHourlyRate(450)
    setCoachExpYears(5)
    setCoachRating(4.8)
    setCoachDays(['Monday', 'Wednesday', 'Friday', 'Saturday'])
    setCoachTimeSlots(['7:00 AM', '9:00 AM', '11:00 AM', '2:00 PM', '4:00 PM'])
    setCoachPackages([
      {
        id: `pkg-${Date.now()}-1`,
        name: 'Foundation Masterclass',
        sessionsCount: 4,
        price: 1800,
        description: 'Fundamentals of dinking, footwork, and 3rd shot drops.',
      },
    ])
    setIsCoachModalOpen(true)
  }

  const handleOpenEditCoach = (coach: Coach) => {
    setEditingCoach(coach)
    setCoachName(coach.name)
    setCoachTitle(coach.title)
    setCoachAvatar(coach.avatar)
    setCoachBio(coach.bio)
    setCoachHourlyRate(coach.hourlyRate)
    setCoachExpYears(coach.experienceYears)
    setCoachRating(coach.rating)
    setCoachDays(coach.availableDays || [])
    setCoachTimeSlots(coach.timeSlots || [])
    setCoachPackages(coach.packages || [])
    setIsCoachModalOpen(true)
  }

  const handleToggleDay = (day: string) => {
    setCoachDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    )
  }

  const handleToggleTimeSlot = (slot: string) => {
    setCoachTimeSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
    )
  }

  const handleAddPackage = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newPkgName.trim()) return
    const pkg: TrainingPackage = {
      id: `pkg-${Date.now()}`,
      name: newPkgName.trim(),
      sessionsCount: newPkgSessions,
      price: newPkgPrice,
      description: newPkgDesc.trim(),
    }
    setCoachPackages((prev) => [...prev, pkg])
    setNewPkgName('')
    setNewPkgDesc('')
    setNewPkgSessions(4)
    setNewPkgPrice(1800)
  }

  const handleRemovePackage = (pkgId: string) => {
    setCoachPackages((prev) => prev.filter((p) => p.id !== pkgId))
  }

  const handleSaveCoach = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!coachName.trim() || !coachTitle.trim()) {
      alert('Coach name and title are required.')
      return
    }

    setIsSavingCoach(true)
    try {
      const avatar =
        coachAvatar.trim() ||
        coachName
          .split(' ')
          .map((n) => n[0])
          .join('')
          .slice(0, 2)
          .toUpperCase()

      if (editingCoach) {
        await updateCoach(editingCoach.id, {
          name: coachName.trim(),
          title: coachTitle.trim(),
          avatar,
          sport: coachSport,
          bio: coachBio.trim(),
          hourlyRate: Number(coachHourlyRate),
          experienceYears: Number(coachExpYears),
          rating: Number(coachRating),
          availableDays: coachDays,
          timeSlots: coachTimeSlots,
          packages: coachPackages,
        })
        setFeedback({
          type: 'success',
          message: `Coach "${coachName.trim()}" successfully updated in Supabase!`,
        })
      } else {
        await addCoach({
          name: coachName.trim(),
          title: coachTitle.trim(),
          avatar,
          sport: coachSport,
          bio: coachBio.trim(),
          hourlyRate: Number(coachHourlyRate),
          experienceYears: Number(coachExpYears),
          rating: Number(coachRating),
          availableDays: coachDays,
          timeSlots: coachTimeSlots,
          packages: coachPackages,
        })
        setFeedback({
          type: 'success',
          message: `Coach "${coachName.trim()}" successfully created and saved in Supabase!`,
        })
      }

      setIsCoachModalOpen(false)
      setTimeout(() => {
        setFeedback((curr) => (curr?.type === 'success' ? null : curr))
      }, 4000)
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to save coach to database.',
      })
    } finally {
      setIsSavingCoach(false)
    }
  }

  const requestDeleteCoach = (id: string, name: string) => {
    setDeleteTarget({
      type: 'coach',
      id,
      title: `Delete Coach "${name}"`,
      subtitle:
        'This will permanently delete this coach from the Supabase database. Any client lesson bookings assigned to this coach will also be removed via cascade.',
    })
  }

  const requestDeleteBooking = (id: string, playerName: string, date: string, time: string) => {
    setDeleteTarget({
      type: 'booking',
      id,
      title: `Delete Lesson for ${playerName}`,
      subtitle: `Scheduled for ${date} at ${time}. This record will be permanently deleted from the database.`,
    })
  }

  const handleExecuteDelete = async () => {
    if (!deleteTarget) return
    setIsDeleting(true)
    setFeedback(null)
    try {
      if (deleteTarget.type === 'coach') {
        await deleteCoach(deleteTarget.id)
        setFeedback({
          type: 'success',
          message: `Successfully deleted coach from Supabase database.`,
        })
      } else {
        await deleteCoachingBooking(deleteTarget.id)
        setFeedback({
          type: 'success',
          message: `Successfully deleted lesson booking from Supabase database.`,
        })
      }
      setDeleteTarget(null)
      setTimeout(() => {
        setFeedback((curr) => (curr?.type === 'success' ? null : curr))
      }, 4000)
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to delete record from database.',
      })
    } finally {
      setIsDeleting(false)
    }
  }

  // Open Manual Booking Modal
  const handleOpenNewBooking = () => {
    setBookStudentName('')
    setBookStudentContact('')
    const defaultCoach = coaches[0]
    setBookCoachId(defaultCoach ? defaultCoach.id : '')
    setBookTimeSlot(defaultCoach?.timeSlots[0] || '7:00 AM')
    setBookPackageName(`Standard 1-Hour Session (₱${defaultCoach ? defaultCoach.hourlyRate : 450})`)
    setBookNotes('')
    setIsBookingModalOpen(true)
  }

  const handleSaveManualBooking = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bookStudentName.trim() || !bookCoachId || !bookDate || !bookTimeSlot) {
      alert('Please fill out student name, coach, date, and time slot.')
      return
    }

    const chosenCoach = coaches.find((c) => c.id === bookCoachId)
    if (!chosenCoach) {
      alert('Selected coach not found.')
      return
    }

    const chosenPackage = chosenCoach.packages?.find((p) => p.name === bookPackageName)
    const price = chosenPackage ? chosenPackage.price : chosenCoach.hourlyRate

    setIsSavingBooking(true)
    try {
      await bookCoachingSession({
        coachId: chosenCoach.id,
        coachName: chosenCoach.name,
        playerName: bookStudentName.trim(),
        playerContact: bookStudentContact.trim(),
        sport: 'Pickleball',
        date: bookDate,
        time: bookTimeSlot,
        packageName: bookPackageName,
        totalPrice: price,
        status: 'confirmed',
        notes: bookNotes.trim() || undefined,
      })

      setFeedback({
        type: 'success',
        message: `Lesson for "${bookStudentName.trim()}" scheduled and saved to Supabase!`,
      })
      setIsBookingModalOpen(false)
      setTimeout(() => {
        setFeedback((curr) => (curr?.type === 'success' ? null : curr))
      }, 4000)
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to save lesson booking to database.',
      })
    } finally {
      setIsSavingBooking(false)
    }
  }

  const selectedCoachForBooking = coaches.find((c) => c.id === bookCoachId)

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pb-16">
      {/* Page Header */}
      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-6 py-8">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <Link
                href="/admin/dashboard"
                className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#1E5336] hover:underline mb-2"
              >
                <ArrowLeft size={14} /> Back to Dashboard
              </Link>
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-[0.18em] text-[#E1A728] font-bold">
                  Pickleball Suite
                </span>
                <span className="text-xs text-[#6B756B]">·</span>
                <span className="text-xs font-semibold text-[#1E5336]">Coaching & Academy</span>
              </div>
              <h1 className="mt-1 font-serif text-3xl sm:text-4xl text-[#1E5336]">
                Coaching & Lessons Management
              </h1>
              <p className="mt-1 text-xs text-[#6B756B]">
                Oversee certified coaches, schedule client lessons, and monitor coaching revenue.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/pickleball/coaching"
                className="flex items-center gap-1.5 border border-[#1E5336] bg-white px-3.5 py-2 text-xs uppercase tracking-wider font-bold text-[#1E5336] hover:bg-[#1E5336] hover:text-white transition shadow-2xs"
              >
                <ExternalLink size={14} />
                <span>Public Page</span>
              </Link>
              <button
                type="button"
                onClick={handleOpenNewBooking}
                className="flex items-center gap-1.5 border border-[#1E5336] bg-white px-3.5 py-2 text-xs uppercase tracking-wider font-bold text-[#1E5336] hover:bg-[#1E5336] hover:text-white transition shadow-2xs"
              >
                <Calendar size={14} />
                <span>+ Book Client Lesson</span>
              </button>
              <button
                type="button"
                onClick={handleOpenAddCoach}
                className="flex items-center gap-1.5 bg-[#1E5336] px-4 py-2 text-xs uppercase tracking-wider font-bold text-white hover:bg-[#153d27] transition shadow-xs"
              >
                <Plus size={14} />
                <span>Add Master Coach</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-8">
        {/* Feedback Alert Banner */}
        {feedback && (
          <div
            className={`mb-6 flex items-start justify-between gap-3 rounded-lg border p-4 text-xs shadow-sm ${
              feedback.type === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-rose-300 bg-rose-50 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 size={16} className="text-emerald-700 shrink-0" />
              ) : (
                <AlertCircle size={16} className="text-rose-700 shrink-0" />
              )}
              <span className="font-semibold">{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="font-bold text-gray-500 hover:text-black"
            >
              ✕
            </button>
          </div>
        )}

        {/* Metric Cards */}
        <div className="mb-8 grid gap-4 grid-cols-2 lg:grid-cols-4">
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
            <div className="flex items-center justify-between text-[#6B756B]">
              <p className="text-[10px] uppercase tracking-[0.14em] font-bold">Certified Coaches</p>
              <Award size={18} className="text-[#1E5336]" />
            </div>
            <p className="mt-2 font-serif text-3xl text-[#1E5336]">{totalCoachesCount}</p>
            <p className="mt-1 text-xs text-[#6B756B]">Active teaching roster</p>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
            <div className="flex items-center justify-between text-[#6B756B]">
              <p className="text-[10px] uppercase tracking-[0.14em] font-bold">Confirmed Lessons</p>
              <Calendar size={18} className="text-emerald-700" />
            </div>
            <p className="mt-2 font-serif text-3xl text-emerald-700">{confirmedBookings.length}</p>
            <p className="mt-1 text-xs text-[#6B756B]">Upcoming scheduled lessons</p>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
            <div className="flex items-center justify-between text-[#6B756B]">
              <p className="text-[10px] uppercase tracking-[0.14em] font-bold">Completed Lessons</p>
              <Trophy size={18} className="text-blue-700" />
            </div>
            <p className="mt-2 font-serif text-3xl text-blue-700">{completedBookings.length}</p>
            <p className="mt-1 text-xs text-[#6B756B]">Past sessions delivered</p>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
            <div className="flex items-center justify-between text-[#6B756B]">
              <p className="text-[10px] uppercase tracking-[0.14em] font-bold">Coaching Revenue</p>
              <DollarSign size={18} className="text-[#E1A728]" />
            </div>
            <p className="mt-2 font-serif text-3xl text-[#1E5336]">
              ₱{totalCoachingRevenue.toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-[#6B756B]">From confirmed & completed sessions</p>
          </div>
        </div>

        {/* Tabs Bar */}
        <div className="mb-6 flex border-b border-[#222222]/15 bg-[#FDFBF7] p-1.5 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveTab('bookings')}
            className={`flex items-center gap-2 px-5 py-2.5 text-xs font-bold uppercase tracking-wider transition ${
              activeTab === 'bookings'
                ? 'bg-[#1E5336] text-white shadow-xs'
                : 'text-[#6B756B] hover:text-[#1E5336]'
            }`}
          >
            <Calendar size={15} />
            <span>Lesson Bookings ({coachingBookings.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('coaches')}
            className={`flex items-center gap-2 px-5 py-2.5 text-xs font-bold uppercase tracking-wider transition ${
              activeTab === 'coaches'
                ? 'bg-[#1E5336] text-white shadow-xs'
                : 'text-[#6B756B] hover:text-[#1E5336]'
            }`}
          >
            <Award size={15} />
            <span>Master Coaches Directory ({coaches.length})</span>
          </button>
        </div>

        {/* =========================================================================
            TAB 1: LESSON BOOKINGS & SCHEDULE
            ========================================================================= */}
        {activeTab === 'bookings' && (
          <div className="space-y-4">
            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[#222222]/15 bg-[#FDFBF7] p-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B756B]" />
                  <input
                    type="text"
                    placeholder="Search athlete, coach, contact..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-64 rounded-md border border-[#222222]/20 bg-white py-1.5 pl-8 pr-3 text-xs outline-none focus:border-[#1E5336]"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase text-[#6B756B]">Coach:</span>
                  <select
                    value={coachFilter}
                    onChange={(e) => setCoachFilter(e.target.value)}
                    className="rounded-md border border-[#222222]/20 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#1E5336]"
                  >
                    <option value="All">All Coaches</option>
                    {coaches.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase text-[#6B756B]">Status:</span>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as any)}
                    className="rounded-md border border-[#222222]/20 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#1E5336]"
                  >
                    <option value="All">All Statuses</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              <div className="text-xs text-[#6B756B]">
                Showing <span className="font-bold text-[#1E5336]">{filteredBookings.length}</span> of {coachingBookings.length} bookings
              </div>
            </div>

            {/* Bookings Table */}
            <div className="overflow-hidden border border-[#222222]/15 bg-[#FDFBF7] shadow-sm">
              {filteredBookings.length === 0 ? (
                <div className="p-12 text-center">
                  <Calendar size={36} className="mx-auto text-[#6B756B]/50 mb-3" />
                  <p className="font-serif text-xl text-[#1E5336]">No Coaching Bookings Found</p>
                  <p className="text-xs text-[#6B756B] mt-1 max-w-md mx-auto">
                    {searchQuery || coachFilter !== 'All' || statusFilter !== 'All'
                      ? 'No lesson bookings match your current search criteria.'
                      : 'Students can book training on the public coaching page, or you can register a booking using the button above.'}
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenNewBooking}
                    className="mt-4 inline-flex items-center gap-1.5 bg-[#1E5336] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#153d27] transition shadow-xs"
                  >
                    <Plus size={14} /> Book First Lesson
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#222222]/10 bg-[#F3F0EC] text-[#6B756B] uppercase font-bold tracking-wider">
                      <tr>
                        <th className="p-4">Schedule</th>
                        <th className="p-4">Student Athlete</th>
                        <th className="p-4">Assigned Coach</th>
                        <th className="p-4">Package / Lesson</th>
                        <th className="p-4 text-right">Fee</th>
                        <th className="p-4 text-center">Status</th>
                        <th className="p-4 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222222]/10">
                      {filteredBookings.map((b) => (
                        <tr key={b.id} className="hover:bg-amber-50/20">
                          <td className="p-4 whitespace-nowrap">
                            <div className="font-bold text-[#1E5336]">{b.date}</div>
                            <div className="text-[11px] text-[#6B756B] flex items-center gap-1 mt-0.5">
                              <Clock size={11} /> {b.time}
                            </div>
                          </td>
                          <td className="p-4">
                            <div className="font-bold text-[#222222]">{b.playerName}</div>
                            {b.playerContact ? (
                              <div className="text-[11px] text-[#6B756B] flex items-center gap-1 mt-0.5">
                                <Phone size={10} /> {b.playerContact}
                              </div>
                            ) : (
                              <div className="text-[10px] text-gray-400 italic">No contact provided</div>
                            )}
                            {b.notes && (
                              <div className="text-[10px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded mt-1 border border-amber-200">
                                Note: {b.notes}
                              </div>
                            )}
                          </td>
                          <td className="p-4">
                            <div className="flex items-center gap-2">
                              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1E5336] text-[10px] font-bold text-white shadow-2xs">
                                {b.coachName
                                  .split(' ')
                                  .map((n) => n[0])
                                  .join('')
                                  .slice(0, 2)}
                              </span>
                              <div>
                                <p className="font-bold text-[#1E5336]">{b.coachName}</p>
                                <p className="text-[10px] text-[#6B756B]">Pickleball Specialist</p>
                              </div>
                            </div>
                          </td>
                          <td className="p-4">
                            <span className="font-medium text-[#222222]">{b.packageName}</span>
                          </td>
                          <td className="p-4 text-right font-serif font-bold text-sm text-[#1E5336]">
                            ₱{(b.totalPrice || 0).toLocaleString()}
                          </td>
                          <td className="p-4 text-center whitespace-nowrap">
                            {b.status === 'confirmed' && (
                              <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                                <CheckCircle2 size={11} /> Confirmed
                              </span>
                            )}
                            {b.status === 'completed' && (
                              <span className="inline-flex items-center gap-1 rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-800">
                                <Trophy size={11} /> Completed
                              </span>
                            )}
                            {b.status === 'cancelled' && (
                              <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-800">
                                <XCircle size={11} /> Cancelled
                              </span>
                            )}
                          </td>
                          <td className="p-4 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              {b.status !== 'confirmed' && (
                                <button
                                  type="button"
                                  onClick={() => updateCoachingBookingStatus(b.id, 'confirmed')}
                                  className="rounded bg-emerald-100 p-1.5 text-emerald-800 hover:bg-emerald-200 transition"
                                  title="Mark as Confirmed"
                                >
                                  <Check size={13} />
                                </button>
                              )}
                              {b.status !== 'completed' && (
                                <button
                                  type="button"
                                  onClick={() => updateCoachingBookingStatus(b.id, 'completed')}
                                  className="rounded bg-blue-100 p-1.5 text-blue-800 hover:bg-blue-200 transition"
                                  title="Mark as Completed"
                                >
                                  <Trophy size={13} />
                                </button>
                              )}
                              {b.status !== 'cancelled' && (
                                <button
                                  type="button"
                                  onClick={() => updateCoachingBookingStatus(b.id, 'cancelled')}
                                  className="rounded bg-amber-100 p-1.5 text-amber-800 hover:bg-amber-200 transition"
                                  title="Cancel Booking"
                                >
                                  <XCircle size={13} />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => requestDeleteBooking(b.id, b.playerName, b.date, b.time)}
                                className="rounded bg-rose-100 p-1.5 text-rose-800 hover:bg-rose-200 transition"
                                title="Delete Record"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 2: MASTER COACHES DIRECTORY
            ========================================================================= */}
        {activeTab === 'coaches' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border border-[#222222]/15 bg-[#FDFBF7] p-4 shadow-sm">
              <div>
                <h3 className="font-serif text-xl text-[#1E5336]">Teaching Faculty & Master Coaches</h3>
                <p className="text-xs text-[#6B756B]">
                  Manage hourly rates, specialty packages, and court availability schedules.
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenAddCoach}
                className="flex items-center gap-1.5 bg-[#1E5336] px-4 py-2 text-xs uppercase tracking-wider font-bold text-white hover:bg-[#153d27] transition shadow-xs"
              >
                <Plus size={14} /> Add Master Coach
              </button>
            </div>

            {coaches.length === 0 ? (
              <div className="border border-[#222222]/15 bg-[#FDFBF7] p-12 text-center shadow-sm">
                <Award size={36} className="mx-auto text-[#6B756B]/50 mb-3" />
                <p className="font-serif text-xl text-[#1E5336]">No Coaches Registered</p>
                <p className="text-xs text-[#6B756B] mt-1">
                  Add master coaches to offer private and group training packages to players.
                </p>
                <button
                  type="button"
                  onClick={handleOpenAddCoach}
                  className="mt-4 inline-flex items-center gap-1.5 bg-[#1E5336] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#153d27] transition"
                >
                  <Plus size={14} /> Add First Coach
                </button>
              </div>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {coaches.map((coach) => (
                  <div
                    key={coach.id}
                    className="border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm flex flex-col justify-between"
                  >
                    <div>
                      {/* Card Top */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#1E5336]/30 bg-[#1E5336] text-white font-serif font-bold text-lg shadow-xs">
                            {coach.avatar ||
                              coach.name
                                .split(' ')
                                .map((n) => n[0])
                                .join('')
                                .slice(0, 2)}
                          </div>
                          <div>
                            <h4 className="font-serif text-lg text-[#1E5336] leading-tight">{coach.name}</h4>
                            <p className="text-[11px] text-[#6B756B] font-medium">{coach.title}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 rounded bg-amber-50 border border-[#E1A728]/40 px-2 py-0.5 text-xs font-bold text-[#E1A728]">
                          <Star size={11} fill="#E1A728" />
                          <span>{coach.rating}</span>
                        </div>
                      </div>

                      {/* Bio */}
                      <p className="mt-3 text-xs leading-relaxed text-[#6B756B] line-clamp-3">
                        {coach.bio || 'Professional pickleball coach certified in technique, match tactics, and player skill development.'}
                      </p>

                      {/* Stats & Rates */}
                      <div className="mt-4 grid grid-cols-2 gap-2 border-y border-[#222222]/10 py-3 text-center">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-[#6B756B]">Hourly Rate</p>
                          <p className="font-serif text-xl text-[#1E5336] font-bold">₱{coach.hourlyRate}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-[#6B756B]">Experience</p>
                          <p className="font-serif text-xl text-[#1E5336] font-bold">{coach.experienceYears} Yrs</p>
                        </div>
                      </div>

                      {/* Days & Hours */}
                      <div className="mt-3 space-y-2">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider font-bold text-[#6B756B] mb-1">
                            Available Days:
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {(coach.availableDays || []).map((day) => (
                              <span
                                key={day}
                                className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800"
                              >
                                {day.slice(0, 3)}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div>
                          <p className="text-[10px] uppercase tracking-wider font-bold text-[#6B756B] mb-1">
                            Time Slots:
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {(coach.timeSlots || []).slice(0, 4).map((slot) => (
                              <span
                                key={slot}
                                className="rounded bg-stone-100 px-1.5 py-0.5 text-[9px] text-[#6B756B]"
                              >
                                {slot}
                              </span>
                            ))}
                            {(coach.timeSlots || []).length > 4 && (
                              <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[9px] text-[#6B756B]">
                                +{(coach.timeSlots || []).length - 4} more
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Packages */}
                        {coach.packages && coach.packages.length > 0 && (
                          <div className="pt-2">
                            <p className="text-[10px] uppercase tracking-wider font-bold text-[#6B756B] mb-1">
                              Featured Packages ({coach.packages.length}):
                            </p>
                            <div className="space-y-1">
                              {coach.packages.map((pkg) => (
                                <div
                                  key={pkg.id || pkg.name}
                                  className="flex items-center justify-between rounded bg-white border border-[#222222]/10 p-2 text-xs"
                                >
                                  <div>
                                    <p className="font-bold text-[#222222]">{pkg.name}</p>
                                    <p className="text-[10px] text-[#6B756B]">{pkg.sessionsCount} sessions</p>
                                  </div>
                                  <span className="font-bold text-[#1E5336]">₱{pkg.price.toLocaleString()}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Card Actions */}
                    <div className="mt-6 flex items-center justify-between border-t border-[#222222]/10 pt-4">
                      <button
                        type="button"
                        onClick={() => handleOpenEditCoach(coach)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#1E5336] bg-white px-3 py-1.5 text-xs font-bold text-[#1E5336] hover:bg-[#1E5336] hover:text-white transition shadow-2xs"
                      >
                        <Edit size={13} /> Edit Profile
                      </button>

                      <button
                        type="button"
                        onClick={() => requestDeleteCoach(coach.id, coach.name)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 transition shadow-2xs"
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* =========================================================================
          MODAL: ADD / EDIT COACH
          ========================================================================= */}
      {isCoachModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-2xl rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-6 sm:p-8 shadow-2xl my-8">
            <button
              onClick={() => setIsCoachModalOpen(false)}
              className="absolute right-4 top-4 text-[#6B756B] hover:text-[#222222]"
            >
              ✕
            </button>

            <div className="flex items-center gap-2 mb-1">
              <Award size={18} className="text-[#1E5336]" />
              <p className="text-xs uppercase tracking-wider font-bold text-[#E1A728]">
                {editingCoach ? 'Update Profile' : 'New Faculty Member'}
              </p>
            </div>
            <h2 className="font-serif text-2xl text-[#1E5336]">
              {editingCoach ? `Edit: ${editingCoach.name}` : 'Register Master Coach'}
            </h2>
            <p className="text-xs text-[#6B756B] mb-6">
              Configure credentials, hourly lesson rates, training packages, and available days.
            </p>

            <form onSubmit={handleSaveCoach} className="space-y-4 text-xs">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">
                    Coach Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Coach Carlos Medina"
                    value={coachName}
                    onChange={(e) => setCoachName(e.target.value)}
                    className="w-full rounded-md border border-[#222222]/20 bg-white p-2.5 focus:border-[#1E5336] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">
                    Title & Certification *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Head Coach · IPTPA Certified"
                    value={coachTitle}
                    onChange={(e) => setCoachTitle(e.target.value)}
                    className="w-full rounded-md border border-[#222222]/20 bg-white p-2.5 focus:border-[#1E5336] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">
                    Hourly Rate (₱) *
                  </label>
                  <input
                    type="number"
                    required
                    min={100}
                    step={50}
                    value={coachHourlyRate}
                    onChange={(e) => setCoachHourlyRate(Number(e.target.value))}
                    className="w-full rounded-md border border-[#222222]/20 bg-white p-2.5 focus:border-[#1E5336] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">
                    Experience (Years)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={coachExpYears}
                    onChange={(e) => setCoachExpYears(Number(e.target.value))}
                    className="w-full rounded-md border border-[#222222]/20 bg-white p-2.5 focus:border-[#1E5336] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">
                    Rating (1.0 - 5.0)
                  </label>
                  <input
                    type="number"
                    step={0.1}
                    min={1}
                    max={5}
                    value={coachRating}
                    onChange={(e) => setCoachRating(Number(e.target.value))}
                    className="w-full rounded-md border border-[#222222]/20 bg-white p-2.5 focus:border-[#1E5336] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">
                  Professional Bio
                </label>
                <textarea
                  rows={2}
                  placeholder="Specialization, former athletic achievements, third-shot drop masterclass, etc."
                  value={coachBio}
                  onChange={(e) => setCoachBio(e.target.value)}
                  className="w-full rounded-md border border-[#222222]/20 bg-white p-2.5 focus:border-[#1E5336] focus:outline-none"
                />
              </div>

              {/* Available Days */}
              <div>
                <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1.5">
                  Available Days on Court
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_DAYS.map((day) => {
                    const isSelected = coachDays.includes(day)
                    return (
                      <button
                        type="button"
                        key={day}
                        onClick={() => handleToggleDay(day)}
                        className={`rounded-md px-3 py-1.5 text-xs font-bold transition border ${
                          isSelected
                            ? 'bg-[#1E5336] border-[#1E5336] text-white shadow-2xs'
                            : 'bg-white border-[#222222]/20 text-[#6B756B] hover:border-[#1E5336]'
                        }`}
                      >
                        {day}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Time Slots */}
              <div>
                <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1.5">
                  Available Time Slots
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {COMMON_TIME_SLOTS.map((slot) => {
                    const isSelected = coachTimeSlots.includes(slot)
                    return (
                      <button
                        type="button"
                        key={slot}
                        onClick={() => handleToggleTimeSlot(slot)}
                        className={`rounded-md px-2.5 py-1 text-xs transition border ${
                          isSelected
                            ? 'bg-[#E1A728] border-[#E1A728] text-white font-bold shadow-2xs'
                            : 'bg-white border-[#222222]/20 text-[#6B756B] hover:border-[#E1A728]'
                        }`}
                      >
                        {slot}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Packages Section */}
              <div className="rounded-lg border border-[#222222]/15 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#1E5336]">
                    Training Packages ({coachPackages.length})
                  </p>
                  <span className="text-[10px] text-[#6B756B]">Custom curriculum offerings</span>
                </div>

                {coachPackages.length > 0 && (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {coachPackages.map((pkg) => (
                      <div
                        key={pkg.id || pkg.name}
                        className="flex items-center justify-between rounded border border-[#222222]/10 bg-[#FDFBF7] p-2 text-xs"
                      >
                        <div>
                          <span className="font-bold text-[#222222]">{pkg.name}</span>
                          <span className="text-[#6B756B] ml-2">
                            ({pkg.sessionsCount} sessions · ₱{pkg.price.toLocaleString()})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemovePackage(pkg.id)}
                          className="text-rose-600 hover:text-rose-800 p-1"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add package mini form */}
                <div className="grid gap-2 grid-cols-1 sm:grid-cols-4 pt-2 border-t border-[#222222]/10">
                  <input
                    type="text"
                    placeholder="Package name"
                    value={newPkgName}
                    onChange={(e) => setNewPkgName(e.target.value)}
                    className="rounded border border-[#222222]/20 bg-white p-1.5 text-xs focus:border-[#1E5336] focus:outline-none sm:col-span-2"
                  />
                  <input
                    type="number"
                    placeholder="Price ₱"
                    value={newPkgPrice}
                    onChange={(e) => setNewPkgPrice(Number(e.target.value))}
                    className="rounded border border-[#222222]/20 bg-white p-1.5 text-xs focus:border-[#1E5336] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddPackage}
                    className="rounded bg-[#1E5336] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#153d27]"
                  >
                    + Add Package
                  </button>
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex justify-end gap-3 pt-4 border-t border-[#222222]/10">
                <button
                  type="button"
                  onClick={() => setIsCoachModalOpen(false)}
                  disabled={isSavingCoach}
                  className="rounded-md border border-[#222222]/20 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#6B756B] hover:text-[#222222] disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingCoach}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1E5336] px-6 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#153d27] transition shadow-xs disabled:opacity-50"
                >
                  {isSavingCoach ? (
                    <>
                      <span className="animate-spin text-sm">⏳</span>
                      <span>Saving to Supabase...</span>
                    </>
                  ) : (
                    <span>{editingCoach ? 'Save Changes' : 'Create Coach'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: MANUAL CLIENT LESSON BOOKING
          ========================================================================= */}
      {isBookingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-lg rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-6 sm:p-8 shadow-2xl">
            <button
              onClick={() => setIsBookingModalOpen(false)}
              className="absolute right-4 top-4 text-[#6B756B] hover:text-[#222222]"
            >
              ✕
            </button>

            <div className="flex items-center gap-2 mb-1">
              <Calendar size={18} className="text-[#1E5336]" />
              <p className="text-xs uppercase tracking-wider font-bold text-[#E1A728]">
                Manual Booking
              </p>
            </div>
            <h2 className="font-serif text-2xl text-[#1E5336]">Schedule Coaching Lesson</h2>
            <p className="text-xs text-[#6B756B] mb-6">
              Register a training session directly into the system for a client.
            </p>

            <form onSubmit={handleSaveManualBooking} className="space-y-4 text-xs">
              <div>
                <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">
                  Student Athlete Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Gabriel Tan"
                  value={bookStudentName}
                  onChange={(e) => setBookStudentName(e.target.value)}
                  className="w-full rounded-md border border-[#222222]/20 bg-white p-2.5 focus:border-[#1E5336] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">
                  Contact Number
                </label>
                <input
                  type="text"
                  placeholder="e.g. 0917-555-8899"
                  value={bookStudentContact}
                  onChange={(e) => setBookStudentContact(e.target.value)}
                  className="w-full rounded-md border border-[#222222]/20 bg-white p-2.5 focus:border-[#1E5336] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">
                  Assigned Coach *
                </label>
                <select
                  required
                  value={bookCoachId}
                  onChange={(e) => {
                    setBookCoachId(e.target.value)
                    const found = coaches.find((c) => c.id === e.target.value)
                    if (found && found.timeSlots.length > 0) {
                      setBookTimeSlot(found.timeSlots[0])
                    }
                  }}
                  className="w-full rounded-md border border-[#222222]/20 bg-white p-2.5 focus:border-[#1E5336] focus:outline-none"
                >
                  {coaches.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.title}) — ₱{c.hourlyRate}/hr
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">
                    Lesson Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={bookDate}
                    onChange={(e) => setBookDate(e.target.value)}
                    className="w-full rounded-md border border-[#222222]/20 bg-white p-2.5 focus:border-[#1E5336] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">
                    Time Slot *
                  </label>
                  <select
                    required
                    value={bookTimeSlot}
                    onChange={(e) => setBookTimeSlot(e.target.value)}
                    className="w-full rounded-md border border-[#222222]/20 bg-white p-2.5 focus:border-[#1E5336] focus:outline-none"
                  >
                    {selectedCoachForBooking?.timeSlots && selectedCoachForBooking.timeSlots.length > 0 ? (
                      selectedCoachForBooking.timeSlots.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))
                    ) : (
                      COMMON_TIME_SLOTS.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">
                  Package or Session Type
                </label>
                <select
                  value={bookPackageName}
                  onChange={(e) => setBookPackageName(e.target.value)}
                  className="w-full rounded-md border border-[#222222]/20 bg-white p-2.5 focus:border-[#1E5336] focus:outline-none"
                >
                  <option value={`Standard 1-Hour Session (₱${selectedCoachForBooking?.hourlyRate || 450})`}>
                    Standard 1-Hour Session (₱{selectedCoachForBooking?.hourlyRate || 450})
                  </option>
                  {selectedCoachForBooking?.packages?.map((pkg) => (
                    <option key={pkg.id || pkg.name} value={pkg.name}>
                      {pkg.name} ({pkg.sessionsCount} sessions) — ₱{pkg.price.toLocaleString()}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">
                  Training Notes / Focus Area (optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 3rd shot drops, dink speed-up counters"
                  value={bookNotes}
                  onChange={(e) => setBookNotes(e.target.value)}
                  className="w-full rounded-md border border-[#222222]/20 bg-white p-2.5 focus:border-[#1E5336] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[#222222]/10">
                <button
                  type="button"
                  onClick={() => setIsBookingModalOpen(false)}
                  disabled={isSavingBooking}
                  className="rounded-md border border-[#222222]/20 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#6B756B] hover:text-[#222222] disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingBooking}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1E5336] px-6 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#153d27] transition shadow-xs disabled:opacity-50"
                >
                  {isSavingBooking ? (
                    <>
                      <span className="animate-spin text-sm">⏳</span>
                      <span>Scheduling in Supabase...</span>
                    </>
                  ) : (
                    <span>Confirm & Schedule</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-md rounded-xl border border-rose-200 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="flex items-center gap-2 mb-2 text-rose-700">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-100">
                <AlertCircle size={20} />
              </div>
              <p className="text-xs uppercase tracking-wider font-bold">
                Confirm Permanent Deletion
              </p>
            </div>
            <h3 className="font-serif text-2xl text-[#222222]">{deleteTarget.title}</h3>
            {deleteTarget.subtitle && (
              <p className="text-xs text-[#6B756B] mt-2 leading-relaxed">
                {deleteTarget.subtitle}
              </p>
            )}
            <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-[11px] text-amber-900">
              <span className="font-bold">⚠️ Warning:</span> This operation communicates directly with the Supabase database and permanently removes the record. This action cannot be undone.
            </div>

            <div className="mt-6 flex items-center justify-end gap-3 border-t border-[#222222]/10 pt-4">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
                className="rounded-md border border-[#222222]/20 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#6B756B] hover:text-[#222222] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteDelete}
                disabled={isDeleting}
                className="inline-flex items-center gap-1.5 rounded-md bg-rose-700 px-5 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-rose-800 transition shadow-xs disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <span className="animate-spin text-sm">⏳</span>
                    <span>Deleting from Database...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={14} />
                    <span>Confirm Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
