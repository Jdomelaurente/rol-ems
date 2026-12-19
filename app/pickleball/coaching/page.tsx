'use client'

import React, { useState } from 'react'
import { usePickleball } from '@/context/PickleballContext'
import { useAuth } from '@/context/AuthContext'
import { Coach } from '@/lib/data'
import Navbar from '@/components/layout/Navbar'
import {
  Star,
  TrendingUp,
  BookOpen,
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Award,
  Layers,
  Sparkles,
} from 'lucide-react'

export default function CoachingPage() {
  const { coaches = [], playerProgress = [], bookCoachingSession } = usePickleball()
  const { guardAuthAction } = useAuth()

  const [selectedCoach, setSelectedCoach] = useState<Coach | null>(coaches[0] || null)

  const [playerName, setPlayerName] = useState('')
  const [playerContact, setPlayerContact] = useState('')
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0])
  const [selectedTimeSlot, setSelectedTimeSlot] = useState('')
  const [selectedPackageName, setSelectedPackageName] = useState('')
  const [isBooking, setIsBooking] = useState(false)
  const [bookingFeedback, setBookingFeedback] = useState<{
    type: 'success' | 'error'
    message: string
  } | null>(null)

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedCoach || !playerName.trim() || !playerContact.trim() || !selectedTimeSlot || !selectedPackageName || isBooking) {
      setBookingFeedback({
        type: 'error',
        message: 'Please complete all required fields to book a session.',
      })
      return
    }

    guardAuthAction({
      actionLabel: 'book your coaching session',
      pendingActionKey: 'book_coach',
      onAuthenticated: async () => {
        await executeCoachingBooking()
      },
    })
  }

  const executeCoachingBooking = async () => {
    if (!selectedCoach) return

    setIsBooking(true)
    setBookingFeedback(null)

    try {
      const pkg = (selectedCoach.packages || []).find((p) => p.name === selectedPackageName)
      const price = pkg ? pkg.price : selectedCoach.hourlyRate

      await bookCoachingSession({
        coachId: selectedCoach.id,
        coachName: selectedCoach.name,
        playerName: playerName.trim(),
        playerContact: playerContact.trim(),
        sport: selectedCoach.sport || 'Pickleball',
        date: selectedDate,
        time: selectedTimeSlot,
        packageName: selectedPackageName,
        totalPrice: price,
      })

      setBookingFeedback({
        type: 'success',
        message: `Coaching session successfully scheduled with ${selectedCoach.name} for ${selectedDate} at ${selectedTimeSlot}.`,
      })
      setPlayerName('')
      setPlayerContact('')
      setSelectedTimeSlot('')
      setSelectedPackageName('')
    } catch (err: any) {
      setBookingFeedback({
        type: 'error',
        message: err?.message || 'Failed to complete coaching booking. Please try again.',
      })
    } finally {
      setIsBooking(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pt-[64px] pb-16">
      <Navbar />

      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-6 py-10">
        <div className="mx-auto max-w-7xl">
          <p className="text-xs uppercase tracking-[0.18em] text-[#E1A728] font-bold">Training Academy</p>
          <h1 className="mt-2 font-serif text-4xl text-[#1E5336] sm:text-5xl">Certified Pickleball Coaching</h1>
          <p className="mt-2 text-sm text-[#6B756B] max-w-2xl">
            Book private lessons and training packages with certified coaches, review available days and daily time slots, and develop your competitive edge.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-8">
        {/* Global Feedback Banner */}
        {bookingFeedback && (
          <div
            className={`mb-6 rounded-lg border p-4 text-xs flex items-start justify-between gap-3 shadow-xs ${
              bookingFeedback.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-50 text-emerald-950'
                : 'border-rose-500/40 bg-rose-50 text-rose-950'
            }`}
          >
            <div className="flex items-start gap-3">
              {bookingFeedback.type === 'success' ? (
                <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle size={18} className="text-rose-600 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-bold text-sm">
                  {bookingFeedback.type === 'success' ? 'Session Confirmed!' : 'Booking Alert'}
                </p>
                <p className="mt-0.5 text-xs opacity-90">{bookingFeedback.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBookingFeedback(null)}
              className="font-bold text-gray-500 hover:text-black px-1"
            >
              ✕
            </button>
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-3">
          {/* Left Column: Coaches List */}
          <div className="space-y-6 lg:col-span-2">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#E1A728] font-bold">Roster</p>
                <h2 className="font-serif text-2xl text-[#1E5336]">Certified Master Coaches ({coaches.length})</h2>
              </div>
              <span className="text-xs text-[#6B756B]">Click a coach card to select for booking</span>
            </div>

            {coaches.map((coach) => {
              const isSelected = (selectedCoach?.id || coaches[0]?.id) === coach.id
              const isAvatarUrl = coach.avatar && (coach.avatar.startsWith('http') || coach.avatar.startsWith('/'))

              return (
                <div
                  key={coach.id}
                  onClick={() => setSelectedCoach(coach)}
                  className={`cursor-pointer rounded-xl border bg-[#FDFBF7] p-6 transition shadow-xs ${
                    isSelected
                      ? 'border-2 border-[#1E5336] ring-2 ring-[#1E5336]/10'
                      : 'border-[#222222]/15 hover:border-[#1E5336]/60'
                  }`}
                >
                  {/* Top Coach Header */}
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-4">
                      {isAvatarUrl ? (
                        <img
                          src={coach.avatar}
                          alt={coach.name}
                          className="h-16 w-16 rounded-full object-cover border border-[#222222]/15 shadow-2xs"
                        />
                      ) : (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[#222222]/15 bg-[#1E5336] text-xl font-serif font-black text-[#FDFBF7] shadow-2xs">
                          {coach.avatar || coach.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="border border-[#1E5336]/30 bg-[#1E5336]/10 px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold text-[#1E5336] rounded">
                            {coach.sport || 'Pickleball'}
                          </span>
                          <span className="flex items-center gap-1 text-[10px] uppercase tracking-[0.14em] font-bold text-[#E1A728]">
                            <Star size={11} fill="#E1A728" className="text-[#E1A728]" /> {coach.rating || 4.8}
                          </span>
                          <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-800">
                            {coach.experienceYears || 5} Yrs Experience
                          </span>
                        </div>

                        <h3 className="mt-1 font-serif text-2xl text-[#1E5336] font-bold">{coach.name}</h3>
                        <p className="text-xs font-medium text-[#6B756B] flex items-center gap-1.5 mt-0.5">
                          <Award size={13} className="text-[#E1A728]" />
                          {coach.title}
                        </p>
                      </div>
                    </div>

                    <div className="text-left sm:text-right sm:border-l sm:border-[#222222]/10 sm:pl-6 shrink-0">
                      <span className="font-serif text-3xl font-bold text-[#1E5336]">₱{coach.hourlyRate}</span>
                      <span className="text-[11px] text-[#6B756B]"> / hour</span>
                      <p className="text-[10px] uppercase tracking-[0.14em] font-bold text-[#1E5336] mt-1">
                        60 min / session
                      </p>
                    </div>
                  </div>

                  {/* Bio */}
                  <p className="mt-4 text-xs leading-relaxed text-[#4A4A4A]">{coach.bio}</p>

                  {/* Availability Specs Grid: Location, Days, Time Slots */}
                  <div className="mt-5 grid gap-3 sm:grid-cols-2 rounded-lg border border-[#222222]/10 bg-[#F3F0EC] p-3.5 text-xs">
                    <div>
                      <div className="flex items-center gap-1.5 font-bold text-[#1E5336] text-[11px] uppercase tracking-wider">
                        <MapPin size={13} /> Training Location
                      </div>
                      <p className="mt-1 text-[#222222] font-semibold">
                        {coach.location || 'ROL-EMS Resort & REBAR Sports Center'}
                      </p>
                    </div>

                    <div>
                      <div className="flex items-center gap-1.5 font-bold text-[#1E5336] text-[11px] uppercase tracking-wider">
                        <Clock size={13} /> Available Daily Slots
                      </div>
                      <p className="mt-1 text-[#222222] font-semibold">
                        {(coach.timeSlots || []).length > 0
                          ? `${coach.timeSlots?.length} Slots / Day`
                          : '4 Open Slots'}
                      </p>
                    </div>

                    <div className="sm:col-span-2 border-t border-[#222222]/10 pt-2.5">
                      <div className="flex items-center gap-1.5 font-bold text-[#1E5336] text-[11px] uppercase tracking-wider mb-1.5">
                        <Calendar size={13} /> Active Days
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(coach.availableDays || ['Monday', 'Wednesday', 'Friday', 'Saturday']).map((day) => (
                          <span
                            key={day}
                            className="rounded bg-white border border-[#222222]/15 px-2 py-0.5 text-[10px] font-semibold text-[#222222]"
                          >
                            {day}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="sm:col-span-2 border-t border-[#222222]/10 pt-2.5">
                      <div className="flex items-center gap-1.5 font-bold text-[#1E5336] text-[11px] uppercase tracking-wider mb-1.5">
                        <Clock size={13} /> Available Time Slots
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(coach.timeSlots || ['7:00 AM', '9:00 AM', '11:00 AM', '2:00 PM', '4:00 PM']).map(
                          (slot) => (
                            <span
                              key={slot}
                              className="rounded bg-white border border-[#1E5336]/30 px-2.5 py-0.5 text-[10px] font-bold text-[#1E5336]"
                            >
                              {slot}
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Training Packages */}
                  {(coach.packages || []).length > 0 && (
                    <div className="mt-5 border-t border-[#222222]/10 pt-4">
                      <p className="text-[10px] uppercase tracking-[0.18em] text-[#6B756B] font-bold flex items-center gap-1.5">
                        <Layers size={13} className="text-[#E1A728]" /> Training Packages & Rates
                      </p>
                      <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                        {(coach.packages || []).map((pkg) => (
                          <div
                            key={pkg.id}
                            className="rounded-lg border border-[#222222]/15 bg-white p-3.5 text-xs shadow-2xs"
                          >
                            <div className="flex items-center justify-between font-bold text-[#222222]">
                              <span>{pkg.name}</span>
                              <span className="font-serif text-sm font-bold text-[#1E5336]">₱{pkg.price}</span>
                            </div>
                            <p className="mt-1 text-[11px] text-[#6B756B]">{pkg.description}</p>
                            <div className="mt-2 flex items-center justify-between text-[10px] font-bold text-[#1E5336]">
                              <span>{pkg.sessionsCount || 4} Sessions Total</span>
                              <span>₱{Math.round(pkg.price / (pkg.sessionsCount || 4))}/session</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}

            {/* Player Skill Progress Section */}
            {playerProgress.length > 0 && (
              <div className="mt-10 rounded-xl border border-[#222222]/10 bg-[#FDFBF7] p-6 shadow-xs">
                <div className="flex items-center gap-2 border-b border-[#222222]/10 pb-4">
                  <TrendingUp size={18} className="text-[#1E5336]" />
                  <h3 className="font-serif text-xl text-[#1E5336]">Player Skill Progress Matrix</h3>
                </div>

                {playerProgress.map((prog, idx) => (
                  <div key={idx} className="mt-4 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-[#222222]">{prog.playerName}</h4>
                        <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Pickleball Rating</p>
                      </div>
                      <span className="border border-[#E1A728]/30 bg-[#FDFBF7] px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] font-bold text-[#E1A728] rounded">
                        Advanced
                      </span>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      {[
                        { label: 'Serve Mechanics', value: prog.skillScores.serve, color: '#1E5336' },
                        { label: 'Dinking & Reset', value: prog.skillScores.dinkVolley, color: '#E1A728' },
                        { label: 'Third Shot Drop', value: prog.skillScores.smashPower, color: '#1E5336' },
                        { label: 'Kitchen Line Agility', value: prog.skillScores.footworkAgility, color: '#1E5336' },
                      ].map((skill) => (
                        <div key={skill.label}>
                          <div className="flex justify-between text-xs font-semibold">
                            <span className="text-[#222222]">{skill.label}</span>
                            <span className="text-[#6B756B]">{skill.value} / 5.0</span>
                          </div>
                          <div className="mt-1 h-1.5 bg-[#222222]/10 rounded-full overflow-hidden">
                            <div className="h-1.5 bg-[#1E5336]" style={{ width: `${(skill.value / 5) * 100}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-lg border border-[#222222]/10 bg-[#F3F0EC] p-4 text-xs">
                      <p className="font-bold text-[#1E5336]">Latest Coach Feedback</p>
                      {prog.feedbackHistory.map((fb, fbIdx) => (
                        <div key={fbIdx} className="mt-2 border-t border-[#222222]/10 pt-2">
                          <span className="text-[10px] text-[#6B756B] font-bold">{fb.date} · {fb.coachName}</span>
                          <p className="mt-0.5 text-[#222222]">{fb.notes}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Sticky Booking Card */}
          <div className="space-y-6">
            <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-6 sticky top-20 shadow-sm">
              <div className="flex items-center gap-2 border-b border-[#222222]/10 pb-4">
                <BookOpen size={18} className="text-[#1E5336]" />
                <h3 className="font-serif text-xl text-[#1E5336]">Book Coaching Session</h3>
              </div>

              {selectedCoach ? (
                <form onSubmit={handleBookingSubmit} className="mt-4 space-y-4">
                  <div className="rounded-lg border border-[#1E5336]/30 bg-[#F3F0EC] p-3 text-xs">
                    <p className="font-bold text-[#222222]">Selected Coach: {selectedCoach.name}</p>
                    <p className="text-[10px] text-[#6B756B] mt-0.5">
                      {selectedCoach.sport || 'Pickleball'} · ₱{selectedCoach.hourlyRate}/hr
                    </p>
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">
                      Student Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Maria Santos"
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      className="mt-1.5 w-full rounded-md border border-[#222222]/20 bg-white px-3 py-2.5 text-xs outline-none focus:border-[#1E5336]"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">
                      Contact Number *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 0917-111-2233"
                      value={playerContact}
                      onChange={(e) => setPlayerContact(e.target.value)}
                      className="mt-1.5 w-full rounded-md border border-[#222222]/20 bg-white px-3 py-2.5 text-xs outline-none focus:border-[#1E5336]"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">
                      Session Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="mt-1.5 w-full rounded-md border border-[#222222]/20 bg-white px-3 py-2.5 text-xs outline-none focus:border-[#1E5336]"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">
                      Time Slot *
                    </label>
                    <select
                      required
                      value={selectedTimeSlot}
                      onChange={(e) => setSelectedTimeSlot(e.target.value)}
                      className="mt-1.5 w-full rounded-md border border-[#222222]/20 bg-white px-3 py-2.5 text-xs outline-none focus:border-[#1E5336]"
                    >
                      <option value="">Select Time Slot...</option>
                      {(selectedCoach.timeSlots || ['7:00 AM', '9:00 AM', '11:00 AM', '2:00 PM', '4:00 PM']).map(
                        (slot) => (
                          <option key={slot} value={slot}>
                            {slot}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">
                      Training Package or Hourly Rate *
                    </label>
                    <select
                      required
                      value={selectedPackageName}
                      onChange={(e) => setSelectedPackageName(e.target.value)}
                      className="mt-1.5 w-full rounded-md border border-[#222222]/20 bg-white px-3 py-2.5 text-xs outline-none focus:border-[#1E5336]"
                    >
                      <option value="">Select Package...</option>
                      <option value={`Standard 1-Hour Session (₱${selectedCoach.hourlyRate})`}>
                        Standard 1-Hour (₱{selectedCoach.hourlyRate})
                      </option>
                      {(selectedCoach.packages || []).map((pkg) => (
                        <option key={pkg.id} value={pkg.name}>
                          {pkg.name} — ₱{pkg.price} ({pkg.sessionsCount || 4} sessions)
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={isBooking || !selectedTimeSlot || !selectedPackageName || !playerName.trim()}
                    className="w-full rounded-md bg-[#1E5336] py-3 text-[11px] uppercase tracking-[0.16em] font-bold text-[#FDFBF7] hover:bg-[#153d27] disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs flex items-center justify-center gap-2"
                  >
                    {isBooking ? (
                      <>
                        <span className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        Saving Booking...
                      </>
                    ) : (
                      'Confirm Booking'
                    )}
                  </button>
                </form>
              ) : (
                <p className="mt-4 text-xs text-[#6B756B]">Please select a coach from the list to book a session.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
