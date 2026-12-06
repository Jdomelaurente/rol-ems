'use client'

import { useState } from 'react'
import { courts as defaultCourts, type CourtStatus } from '@/lib/data'
import { usePickleball } from '@/context/PickleballContext'
import { calculateEndTime, getReservationCountdown, parseTimeToMinutes, toIso } from '@/lib/booking-overlap'
import { Calendar, Clock, User } from 'lucide-react'
import AdminPageHeader from '@/components/admin/AdminPageHeader'

export default function AdminCourtsPage() {
  const { reservations, openPlaySessions, courtOverrides, updateCourtOverrideStatus } = usePickleball()
  const [selectedDate, setSelectedDate] = useState(() => toIso(new Date()))

  const now = new Date()

  return (
    <div className="min-h-screen bg-[#F3F0EC] pb-16 text-[#222222]">
      <AdminPageHeader
        eyebrow="Pickleball Courts"
        title="Court schedule"
        description="Monitor real-time court availability, active reservations, and automated time schedules."
        actions={
          <label className="flex items-center gap-3 border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2.5">
            <Calendar size={14} className="text-[#1E5336]" />
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B756B]">View date</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="border border-[#222222]/20 bg-[#FDFBF7] px-2 py-1 text-xs font-semibold text-[#222222] outline-none focus:border-[#1E5336]"
            />
          </label>
        }
      />

      <div className="mx-auto max-w-7xl px-6 py-8">
        <div className="grid gap-6 md:grid-cols-3">
          {defaultCourts.map((court) => {
            const courtNameClean = court.name.toLowerCase().trim()

            // Filter reservations for this court & date
            const courtReservations = reservations.filter((r) => {
              const rCourt = r.court.toLowerCase().trim()
              const matchesCourt = rCourt === courtNameClean || rCourt.includes(courtNameClean) || courtNameClean.includes(rCourt)
              return matchesCourt && r.date === selectedDate && r.bookingStatus !== 'cancelled'
            }).sort((a, b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time))

            // Open play session for this court & date
            const openPlaySession = openPlaySessions.find((s) => {
              const sCourt = s.court.toLowerCase().trim()
              return (sCourt === courtNameClean || sCourt.includes(courtNameClean)) && s.date === selectedDate && s.status !== 'cancelled'
            })

            // Determine active/ongoing or next upcoming reservation
            let activeRes = courtReservations.find((r) => {
              const startM = parseTimeToMinutes(r.time)
              const endM = startM + (r.duration || 1) * 60
              const nowM = now.getHours() * 60 + now.getMinutes()
              return selectedDate === toIso(now) && nowM >= startM && nowM < endM
            })

            let upcomingRes = courtReservations.find((r) => {
              const startM = parseTimeToMinutes(r.time)
              const nowM = now.getHours() * 60 + now.getMinutes()
              return selectedDate > toIso(now) || (selectedDate === toIso(now) && startM > nowM)
            })

            const displayRes = activeRes || upcomingRes || courtReservations[0]

            // Manual override for status
            const overrideStatus = courtOverrides[court.id]

            let effectiveStatus: CourtStatus = 'available'
            if (overrideStatus) {
              effectiveStatus = overrideStatus
            } else if (activeRes) {
              effectiveStatus = 'reserved'
            } else if (openPlaySession) {
              effectiveStatus = 'open-play'
            } else if (courtReservations.length > 0) {
              effectiveStatus = 'reserved'
            }

            const endTimeStr = displayRes ? calculateEndTime(displayRes.time, displayRes.duration) : ''
            const countdownInfo = displayRes ? getReservationCountdown(displayRes.date, displayRes.time, endTimeStr, now) : null

            return (
              <div key={court.id} className="flex flex-col justify-between border border-[#222222]/15 bg-[#FDFBF7] p-6">
                <div>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h2 className="font-serif text-2xl font-bold text-[#1E5336]">{court.name}</h2>
                    <span className={`inline-block border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] ${
                      effectiveStatus === 'available' ? 'border-[#1E5336]/30 bg-[#1E5336]/10 text-[#1E5336]' :
                      effectiveStatus === 'reserved' ? 'border-[#E1A728]/50 bg-[#E1A728]/10 text-[#8a6412]' :
                      effectiveStatus === 'occupied' ? 'border-rose-500/30 bg-rose-50 text-rose-700' :
                      effectiveStatus === 'maintenance' ? 'border-[#222222]/20 bg-[#222222]/5 text-[#6B756B]' :
                      'border-[#222222]/15 bg-[#F3F0EC] text-[#6B756B]'
                    }`}>
                      {effectiveStatus}
                    </span>
                  </div>

                  <p className="text-xs text-[#6B756B] mb-2">{court.detail}</p>
                  <p className="text-xs font-bold text-[#1E5336] mb-4">{court.price}</p>

                  {/* Primary Reservation Details Box */}
                  {displayRes ? (
                    <div className="mb-5 space-y-2 border border-[#1E5336]/20 bg-[#F3F0EC]/40 p-4 text-xs">
                      <div className="flex items-center justify-between border-b border-[#222222]/10 pb-2">
                        <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#1E5336]">
                          {activeRes ? 'Current Reservation' : 'Upcoming Reservation'}
                        </span>
                        {countdownInfo?.statusText && (
                          <span className={`border px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] ${
                            countdownInfo.isCurrent ? 'border-[#E1A728]/50 bg-[#E1A728]/10 text-[#8a6412]' : 'border-[#1E5336]/30 bg-[#1E5336]/10 text-[#1E5336]'
                          }`}>
                            {countdownInfo.statusText}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-[#222222] font-semibold">
                        <User size={14} className="text-[#1E5336] shrink-0" />
                        <span>Reserved by: <strong className="text-[#1E5336]">{displayRes.customerName}</strong></span>
                      </div>

                      <div className="flex items-center gap-2 text-[#6B756B]">
                        <Calendar size={14} className="text-[#E1A728] shrink-0" />
                        <span>Date: <strong className="text-[#222222]">{displayRes.date}</strong></span>
                      </div>

                      <div className="flex items-center gap-2 text-[#6B756B]">
                        <Clock size={14} className="text-[#1E5336] shrink-0" />
                        <span>Time: <strong className="text-[#222222]">{displayRes.time} – {endTimeStr}</strong> ({displayRes.duration} hr{displayRes.duration > 1 ? 's' : ''})</span>
                      </div>
                    </div>
                  ) : (
                    <div className="mb-5 border border-dashed border-[#222222]/20 bg-[#F3F0EC]/50 p-4 text-center text-xs text-[#6B756B]">
                      No court reservations recorded for {selectedDate}.
                    </div>
                  )}

                  {/* Quick Admin Overrides */}
                  <div className="space-y-2 border-t border-[#222222]/10 pt-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B756B]">Admin status override</p>
                    <div className="grid grid-cols-2 gap-2 text-[10px] font-bold uppercase tracking-[0.1em]">
                      <button
                        onClick={() => updateCourtOverrideStatus(court.id, null)}
                        className={`border px-2 py-2 transition ${!overrideStatus ? 'border-[#1E5336] bg-[#1E5336] text-[#FDFBF7]' : 'border-[#222222]/20 text-[#6B756B] hover:border-[#1E5336] hover:text-[#1E5336]'}`}
                      >
                        Auto (Default)
                      </button>
                      <button
                        onClick={() => updateCourtOverrideStatus(court.id, 'available')}
                        className={`border px-2 py-2 transition ${overrideStatus === 'available' ? 'border-[#1E5336] bg-[#1E5336] text-[#FDFBF7]' : 'border-[#222222]/20 text-[#6B756B] hover:border-[#1E5336] hover:text-[#1E5336]'}`}
                      >
                        Set Available
                      </button>
                      <button
                        onClick={() => updateCourtOverrideStatus(court.id, 'occupied')}
                        className={`border px-2 py-2 transition ${overrideStatus === 'occupied' ? 'border-rose-500/40 bg-rose-700 text-white' : 'border-rose-500/30 text-rose-700 hover:bg-rose-700 hover:text-white'}`}
                      >
                        Mark Occupied
                      </button>
                      <button
                        onClick={() => updateCourtOverrideStatus(court.id, 'maintenance')}
                        className={`border px-2 py-2 transition ${overrideStatus === 'maintenance' ? 'border-[#222222]/40 bg-[#222222] text-[#FDFBF7]' : 'border-[#222222]/20 text-[#6B756B] hover:border-[#222222]/50 hover:text-[#222222]'}`}
                      >
                        Set Maintenance
                      </button>
                    </div>
                  </div>
                </div>

                {/* Complete Reservation Schedule for the Selected Date */}
                <div className="mt-6 border-t border-[#222222]/10 pt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B756B]">
                      Complete Schedule ({selectedDate})
                    </p>
                    <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#1E5336]">
                      {courtReservations.length} slot{courtReservations.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1 text-xs">
                    {courtReservations.length > 0 ? (
                      courtReservations.map((res) => {
                        const endT = calculateEndTime(res.time, res.duration)
                        const isPaid = res.paymentStatus === 'paid'
                        return (
                          <div key={res.id} className="flex flex-col gap-0.5 border border-[#222222]/10 bg-[#F3F0EC]/50 p-2">
                            <div className="flex items-center justify-between font-bold text-[#1E5336]">
                              <span>{res.time} – {endT}</span>
                              <span className={`inline-block border px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.1em] ${
                                isPaid ? 'border-[#1E5336]/30 bg-[#1E5336]/10 text-[#1E5336]' : 'border-[#E1A728]/50 bg-[#E1A728]/10 text-[#8a6412]'
                              }`}>
                                {res.paymentStatus}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-[#6B756B]">
                              <span>{res.customerName}</span>
                              <span className="font-mono text-[10px]">{res.bookingId}</span>
                            </div>
                          </div>
                        )
                      })
                    ) : (
                      <p className="py-2 text-[11px] italic text-[#6B756B]">No reservations booked on this date.</p>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
