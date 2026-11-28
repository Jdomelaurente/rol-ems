'use client'

import React, { useState, useMemo } from 'react'
import Link from 'next/link'
import { usePickleball } from '@/context/PickleballContext'
import { OpenPlaySession } from '@/lib/data'
import {
  Volleyball,
  Calendar,
  Clock,
  Plus,
  ArrowLeft,
  Edit,
  Trash2,
  CheckCircle2,
  AlertCircle,
  ToggleLeft,
  ToggleRight,
  ExternalLink,
  ShieldCheck,
  Check,
  X,
  Layers,
  Settings,
  Flame,
  Info,
} from 'lucide-react'

type OpenPlayTab = 'availability' | 'schedules' | 'settings'

interface CourtInfo {
  id: string
  name: string
  type: string
  surface: string
  lights: boolean
  defaultRate: number
}

const REGULATION_COURTS: CourtInfo[] = [
  { id: 'court-1', name: 'Court 1', type: 'Regulation Indoor', surface: 'Pro-Cushion Hardcourt', lights: true, defaultRate: 300 },
  { id: 'court-2', name: 'Court 2', type: 'Regulation Indoor', surface: 'Pro-Cushion Hardcourt', lights: true, defaultRate: 300 },
  { id: 'court-3', name: 'Court 3', type: 'Regulation Indoor', surface: 'Pro-Cushion Hardcourt', lights: true, defaultRate: 350 },
]

export default function AdminOpenPlayPage() {
  const {
    openPlaySessions,
    createOpenPlaySession,
    updateOpenPlaySession,
    cancelOpenPlaySession,
    toggleRegistration,
    toggleQueue,
    courtOverrides,
    updateCourtOverrideStatus,
  } = usePickleball()

  const [activeTab, setActiveTab] = useState<OpenPlayTab>('availability')
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  // Confirmation Modal State
  const [confirmationModal, setConfirmationModal] = useState<{
    isOpen: boolean
    title: string
    description: string
    confirmLabel: string
    isDestructive?: boolean
    onConfirm: () => Promise<void> | void
  } | null>(null)

  // Add / Edit Session Modal State
  const [isAddSessionModalOpen, setIsAddSessionModalOpen] = useState(false)
  const [editingSession, setEditingSession] = useState<OpenPlaySession | null>(null)
  const [court, setCourt] = useState('Court 1')
  const [date, setDate] = useState('2026-08-31')
  const [dayOfWeek, setDayOfWeek] = useState('Monday')
  const [startTime, setStartTime] = useState('5:00 PM')
  const [endTime, setEndTime] = useState('8:00 PM')

  // Viewing Session Roster Modal
  const [viewingRosterSession, setViewingRosterSession] = useState<OpenPlaySession | null>(null)

  // Player Valid ID Preview
  const [viewingPlayerId, setViewingPlayerId] = useState<{ name: string; idUrl: string; context?: string } | null>(null)

  // Quick court status helper
  const getCourtStatus = (courtId: string) => {
    return courtOverrides[courtId] || 'available'
  }

  const handleSetCourtStatus = (courtId: string, courtName: string, status: 'available' | 'maintenance' | 'occupied') => {
    updateCourtOverrideStatus(courtId, status)
    setFeedback({
      type: 'success',
      message: `${courtName} status updated to "${status === 'available' ? 'Available for Open Play' : status}".`,
    })
  }

  const handleOpenAddSession = () => {
    setEditingSession(null)
    setCourt('Court 1')
    setDate('2026-08-31')
    setDayOfWeek('Monday')
    setStartTime('5:00 PM')
    setEndTime('8:00 PM')
    setIsAddSessionModalOpen(true)
  }

  const handleOpenEditSession = (session: OpenPlaySession) => {
    setEditingSession(session)
    setCourt(session.court)
    setDate(session.date)
    setDayOfWeek(session.dayOfWeek || 'Monday')
    setStartTime(session.startTime)
    setEndTime(session.endTime)
    setIsAddSessionModalOpen(true)
  }

  const handleSaveSession = (e: React.FormEvent) => {
    e.preventDefault()
    if (editingSession) {
      updateOpenPlaySession(editingSession.id, { court, date, dayOfWeek, startTime, endTime })
      setFeedback({ type: 'success', message: 'Open Play session updated successfully!' })
    } else {
      createOpenPlaySession({ court, date, dayOfWeek, startTime, endTime })
      setFeedback({ type: 'success', message: 'New Open Play session created successfully!' })
    }
    setIsAddSessionModalOpen(false)
  }

  const handleConfirmCancelSession = (session: OpenPlaySession) => {
    setConfirmationModal({
      isOpen: true,
      title: 'Confirm Cancel Session',
      description: `Are you sure you want to cancel the Open Play session on ${session.court} (${session.dayOfWeek} ${session.startTime} - ${session.endTime})? Registered players will be notified.`,
      confirmLabel: 'Cancel Session',
      isDestructive: true,
      onConfirm: () => {
        cancelOpenPlaySession(session.id)
        setFeedback({ type: 'success', message: 'Session cancelled.' })
        setConfirmationModal(null)
      },
    })
  }

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pb-16">
      {/* Header Banner */}
      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-6 py-8">
        <div className="mx-auto max-w-7xl">
          <Link
            href="/admin/dashboard"
            className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#1E5336] hover:underline mb-2"
          >
            <ArrowLeft size={14} /> Back to Dashboard
          </Link>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-[0.18em] text-[#E1A728] font-bold">
                  Pickleball Suite
                </span>
                <span className="text-xs text-[#6B756B]">·</span>
                <span className="text-xs font-semibold text-[#1E5336]">Court Availability Management</span>
              </div>
              <h1 className="mt-1 font-serif text-3xl sm:text-4xl text-[#1E5336]">
                Open Play Court Availability
              </h1>
              <p className="mt-1 text-xs text-[#6B756B]">
                Configure which courts are available for drop-in Open Play, toggle live availability, and manage operational schedules.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/admin/queue"
                className="flex items-center gap-1.5 border border-[#1E5336] bg-[#1E5336] px-4 py-2.5 text-xs uppercase tracking-wider font-bold text-white hover:bg-[#153b26] transition shadow-xs"
              >
                <span>Go to Pickleball Queue →</span>
              </Link>
              <Link
                href="/pickleball/open-play"
                className="flex items-center gap-1.5 border border-[#1E5336]/30 bg-white px-3.5 py-2.5 text-xs uppercase tracking-wider font-bold text-[#1E5336] hover:bg-[#1E5336] hover:text-white transition shadow-2xs"
              >
                <ExternalLink size={14} />
                <span>Public Open Play Page</span>
              </Link>
            </div>
          </div>

          {/* Quick Notice to Clarify Separation */}
          <div className="mt-6 rounded-lg border border-[#1E5336]/15 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-[#1E5336]">
              <Info size={16} className="shrink-0" />
              <p className="text-[#222222]">
                <strong className="text-[#1E5336]">Court Availability Mode:</strong> This section manages court availability and drop-in schedules. For player queues, pair shuffling, opponent matchups, and the live leaderboard, use the dedicated <Link href="/admin/queue" className="font-bold underline text-[#1E5336]">Pickleball Queue</Link> module.
              </p>
            </div>
          </div>

          {/* Tabs Navigation */}
          <div className="mt-6 flex flex-wrap gap-2 border-t border-[#222222]/10 pt-4">
            {[
              { id: 'availability', label: 'Court Availability', icon: Volleyball },
              { id: 'schedules', label: 'Drop-In Schedules', count: openPlaySessions.length, icon: Calendar },
              { id: 'settings', label: 'Open Play Settings', icon: Settings },
            ].map(({ id, label, count, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id as OpenPlayTab)}
                className={`flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider border rounded-md transition ${
                  activeTab === id
                    ? 'bg-[#1E5336] text-white border-[#1E5336] shadow-xs'
                    : 'bg-white text-[#1E5336] border-[#1E5336]/25 hover:border-[#1E5336] hover:bg-stone-50'
                }`}
              >
                <Icon size={14} />
                <span>{label}</span>
                {count !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                      activeTab === id ? 'bg-white/20 text-white' : 'bg-[#1E5336]/10 text-[#1E5336]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-8">
        {/* Feedback Alert Notifications */}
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

        {/* =========================================================================
            TAB 1: COURT AVAILABILITY MANAGEMENT
            ========================================================================= */}
        {activeTab === 'availability' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#E1A728]">
                  Court Operations
                </span>
                <h2 className="font-serif text-2xl text-[#1E5336]">
                  Regulation Courts Operational Status
                </h2>
                <p className="text-xs text-[#6B756B]">
                  Enable or disable Open Play availability on Courts 1, 2, and 3 in real time. Changes synchronize immediately with the User Dashboard.
                </p>
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {REGULATION_COURTS.map((c) => {
                const currentStatus = getCourtStatus(c.id)
                const isAvailable = currentStatus === 'available'
                const isMaintenance = currentStatus === 'maintenance'
                const isOccupied = currentStatus === 'occupied'

                return (
                  <div
                    key={c.id}
                    className={`rounded-xl border p-6 shadow-sm bg-white space-y-4 ${
                      isAvailable
                        ? 'border-emerald-300 ring-2 ring-emerald-500/10'
                        : isMaintenance
                        ? 'border-rose-300 bg-rose-50/10'
                        : 'border-amber-300 bg-amber-50/10'
                    }`}
                  >
                    {/* Header */}
                    <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B756B]">
                          {c.type}
                        </span>
                        <h3 className="font-serif text-2xl text-[#1E5336]">{c.name}</h3>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          isAvailable
                            ? 'bg-emerald-100 text-emerald-800'
                            : isMaintenance
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {isAvailable ? 'Available for Open Play' : isMaintenance ? 'Maintenance' : 'Unavailable'}
                      </span>
                    </div>

                    {/* Court Specs */}
                    <div className="space-y-1.5 text-xs text-[#6B756B]">
                      <div className="flex justify-between">
                        <span>Surface:</span>
                        <strong className="text-[#222222]">{c.surface}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Lighting:</span>
                        <strong className="text-[#222222]">{c.lights ? 'Pro LED Floodlights' : 'None'}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Standard Rate:</span>
                        <strong className="text-[#1E5336]">₱{c.defaultRate}/hr</strong>
                      </div>
                    </div>

                    {/* Operational Status Toggle Buttons */}
                    <div className="pt-3 border-t border-[#222222]/10 space-y-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#6B756B]">
                        Set Court Availability:
                      </p>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleSetCourtStatus(c.id, c.name, 'available')}
                          className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded text-xs font-bold uppercase transition ${
                            isAvailable
                              ? 'bg-[#1E5336] text-white shadow-xs'
                              : 'border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                          }`}
                        >
                          <Check size={13} />
                          <span>Available</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSetCourtStatus(c.id, c.name, 'occupied')}
                          className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded text-xs font-bold uppercase transition ${
                            isOccupied
                              ? 'bg-amber-600 text-white shadow-xs'
                              : 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                          }`}
                        >
                          <X size={13} />
                          <span>Unavailable</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSetCourtStatus(c.id, c.name, 'maintenance')}
                        className={`w-full py-1.5 px-3 rounded text-[11px] font-bold uppercase transition ${
                          isMaintenance
                            ? 'bg-rose-700 text-white shadow-xs'
                            : 'border border-rose-200 text-rose-700 hover:bg-rose-50'
                        }`}
                      >
                        Set Under Maintenance
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 2: DROP-IN OPEN PLAY SCHEDULES
            ========================================================================= */}
        {activeTab === 'schedules' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#E1A728]">
                  Schedule Management
                </span>
                <h2 className="font-serif text-2xl text-[#1E5336]">
                  Open Play Drop-In Sessions ({openPlaySessions.length})
                </h2>
                <p className="text-xs text-[#6B756B]">
                  Create scheduled time windows where registered players can drop in. Control registration and queue access per session.
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenAddSession}
                className="flex items-center gap-1.5 rounded bg-[#1E5336] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#153b26] transition shadow-xs"
              >
                <Plus size={14} />
                <span>Add Open Play Session</span>
              </button>
            </div>

            {openPlaySessions.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-[#222222]/20 bg-[#FDFBF7] p-12 text-center text-[#6B756B]">
                <Calendar size={36} className="mx-auto text-[#E1A728] mb-2" />
                <h3 className="font-serif text-lg font-bold text-[#1E5336]">No Sessions Scheduled</h3>
                <p className="text-xs mt-1">
                  Click the button above to schedule your first Open Play drop-in session.
                </p>
              </div>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {openPlaySessions.map((session) => (
                  <div
                    key={session.id}
                    className="flex flex-col justify-between rounded-xl border border-[#222222]/15 bg-white p-5 shadow-sm space-y-4"
                  >
                    <div>
                      {/* Top Bar */}
                      <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
                        <span className="rounded bg-[#1E5336] px-2.5 py-0.5 text-xs font-bold text-white">
                          {session.court}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEditSession(session)}
                            className="text-[#6B756B] hover:text-[#1E5336] text-xs font-semibold"
                            title="Edit Session Schedule"
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConfirmCancelSession(session)}
                            className="text-rose-600 hover:text-rose-800 text-xs font-semibold"
                            title="Cancel Session"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {/* Schedule Info */}
                      <div className="mt-3 space-y-1.5 text-xs">
                        <div className="flex items-center gap-2 font-bold text-[#1E5336] text-sm">
                          <Clock size={15} />
                          <span>{session.dayOfWeek || 'Scheduled'} · {session.startTime} - {session.endTime}</span>
                        </div>
                        <p className="text-[#6B756B]">Date: {session.date}</p>
                      </div>

                      {/* Participant Counts */}
                      <div className="mt-4 rounded border border-[#222222]/10 bg-[#FDFBF7] p-3 text-xs space-y-1">
                        <div className="flex justify-between">
                          <span className="text-[#6B756B]">Registered Players:</span>
                          <button
                            type="button"
                            onClick={() => setViewingRosterSession(session)}
                            className="font-bold text-[#1E5336] underline hover:text-[#153b26]"
                          >
                            {session.players?.length || 0} / {session.maxPlayers || 16} View Roster
                          </button>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#6B756B]">Waiting in Queue:</span>
                          <strong className="text-amber-800">{session.queue?.length || 0}</strong>
                        </div>
                      </div>
                    </div>

                    {/* Operational Toggles */}
                    <div className="pt-3 border-t border-[#222222]/10 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#222222]">Registration:</span>
                        <button
                          type="button"
                          onClick={() => toggleRegistration(session.id)}
                          className="flex items-center gap-1 font-bold text-xs"
                        >
                          {session.isRegistrationOpen ? (
                            <span className="flex items-center gap-1 text-emerald-700">
                              <ToggleRight size={18} /> Open
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 text-gray-400">
                              <ToggleLeft size={18} /> Closed
                            </span>
                          )}
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#222222]">Queue System:</span>
                        <button
                          type="button"
                          onClick={() => toggleQueue(session.id)}
                          className="flex items-center gap-1 font-bold text-xs"
                        >
                          {session.isQueueOpen ? (
                            <span className="flex items-center gap-1 text-emerald-700">
                              <ToggleRight size={18} /> Active
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 text-gray-400">
                              <ToggleLeft size={18} /> Disabled
                            </span>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            TAB 3: OPEN PLAY OPERATIONAL SETTINGS
            ========================================================================= */}
        {activeTab === 'settings' && (
          <div className="space-y-6 max-w-3xl">
            <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm space-y-4">
              <h2 className="font-serif text-2xl text-[#1E5336]">Open Play Operational Rules & Pricing</h2>
              <p className="text-xs text-[#6B756B]">
                Configure public admission guidelines, drop-in fee rates, and rotation capacity limits.
              </p>

              <div className="space-y-4 pt-4 border-t border-[#222222]/10 text-xs">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="rounded border bg-white p-4">
                    <span className="text-[10px] font-bold uppercase text-[#6B756B] block mb-1">Standard Drop-In Fee</span>
                    <strong className="text-xl text-[#1E5336]">₱150</strong>
                    <span className="text-xs text-[#6B756B] block mt-0.5">Per player, per 3-hour session</span>
                  </div>

                  <div className="rounded border bg-white p-4">
                    <span className="text-[10px] font-bold uppercase text-[#6B756B] block mb-1">Max Players Per Court</span>
                    <strong className="text-xl text-[#1E5336]">16 Players</strong>
                    <span className="text-xs text-[#6B756B] block mt-0.5">Optimal rotation buffer</span>
                  </div>
                </div>

                <div className="rounded-lg border border-[#1E5336]/20 bg-emerald-50/50 p-4 space-y-2">
                  <h4 className="font-bold text-[#1E5336]">Mandatory Identification Policy</h4>
                  <p className="text-[#6B756B] leading-relaxed">
                    All players joining Open Play must present or upload a valid government or school ID. IDs are verified by the Court Staff on duty before court entry.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Roster Viewer Modal */}
      {viewingRosterSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase text-[#E1A728]">Session Roster</span>
                <h3 className="font-serif text-xl text-[#1E5336]">
                  {viewingRosterSession.court} ({viewingRosterSession.dayOfWeek})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingRosterSession(null)}
                className="font-bold text-gray-500 hover:text-black"
              >
                ✕
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2">
              {!viewingRosterSession.players || viewingRosterSession.players.length === 0 ? (
                <p className="p-4 text-center text-xs text-[#6B756B]">No players registered yet for this session.</p>
              ) : (
                viewingRosterSession.players.map((name: string, i: number) => (
                  <div key={i} className="flex items-center justify-between rounded bg-white p-2.5 border text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#222222]">
                        {i + 1}. {name}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setViewingPlayerId({
                            name,
                            idUrl: '/uploads/id/sample-id.jpg',
                            context: 'Open Play Registered Player ID',
                          })
                        }
                        className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1 py-0.2 text-[9px] font-bold text-emerald-800 hover:bg-emerald-200"
                        title="View verified Government ID"
                      >
                        <ShieldCheck size={10} /> View ID
                      </button>
                    </div>
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      Confirmed
                    </span>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => setViewingRosterSession(null)}
              className="w-full rounded bg-[#1E5336] py-2 text-xs font-bold uppercase tracking-wider text-white"
            >
              Close Roster
            </button>
          </div>
        </div>
      )}

      {/* Add / Edit Open Play Session Modal */}
      {isAddSessionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3 mb-4">
              <h3 className="font-serif text-xl text-[#1E5336]">
                {editingSession ? 'Edit Open Play Session' : 'Schedule Open Play Session'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddSessionModalOpen(false)}
                className="font-bold text-gray-500 hover:text-black"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveSession} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Court</label>
                <select
                  value={court}
                  onChange={(e) => setCourt(e.target.value)}
                  className="w-full rounded border border-[#222222]/20 p-2.5 bg-white outline-none focus:border-[#1E5336]"
                >
                  <option value="Court 1">Court 1</option>
                  <option value="Court 2">Court 2</option>
                  <option value="Court 3">Court 3</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded border border-[#222222]/20 p-2.5 bg-white outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Day of Week</label>
                  <select
                    value={dayOfWeek}
                    onChange={(e) => setDayOfWeek(e.target.value)}
                    className="w-full rounded border border-[#222222]/20 p-2.5 bg-white outline-none focus:border-[#1E5336]"
                  >
                    {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Start Time</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 5:00 PM"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded border border-[#222222]/20 p-2.5 bg-white outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">End Time</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 8:00 PM"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded border border-[#222222]/20 p-2.5 bg-white outline-none focus:border-[#1E5336]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-[#222222]/10">
                <button
                  type="button"
                  onClick={() => setIsAddSessionModalOpen(false)}
                  className="rounded border border-[#222222]/20 px-4 py-2 font-bold uppercase text-[#6B756B] hover:bg-black/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded bg-[#1E5336] px-5 py-2 font-bold uppercase text-white hover:bg-[#153b26]"
                >
                  Save Session
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ID Viewer Modal */}
      {viewingPlayerId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase text-emerald-800">
                  {viewingPlayerId.context || 'Verified Government ID'}
                </span>
                <h3 className="font-serif text-xl text-[#1E5336]">{viewingPlayerId.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingPlayerId(null)}
                className="font-bold text-gray-500 hover:text-black"
              >
                ✕
              </button>
            </div>

            <div className="overflow-hidden rounded-lg border bg-black/5 p-2">
              <img
                src={viewingPlayerId.idUrl}
                alt={`${viewingPlayerId.name} Valid ID`}
                className="max-h-96 w-full object-contain rounded"
              />
            </div>

            <div className="flex justify-between items-center pt-2">
              <span className="text-[11px] text-emerald-800 font-semibold flex items-center gap-1">
                <ShieldCheck size={14} /> Verified Identification
              </span>
              <button
                type="button"
                onClick={() => setViewingPlayerId(null)}
                className="rounded bg-[#1E5336] px-4 py-1.5 text-xs font-bold uppercase text-white hover:bg-[#153b26]"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmationModal && confirmationModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-xl">
            <h3 className="font-serif text-xl font-bold text-[#1E5336] mb-2">
              {confirmationModal.title}
            </h3>
            <p className="text-xs text-[#6B756B] mb-6 leading-relaxed">
              {confirmationModal.description}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmationModal(null)}
                className="rounded border border-[#222222]/20 px-4 py-2 text-xs font-bold uppercase text-[#6B756B] hover:bg-black/5"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => confirmationModal.onConfirm()}
                className={`rounded px-5 py-2 text-xs font-bold uppercase text-white ${
                  confirmationModal.isDestructive
                    ? 'bg-rose-700 hover:bg-rose-800'
                    : 'bg-[#1E5336] hover:bg-[#153b26]'
                }`}
              >
                {confirmationModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
