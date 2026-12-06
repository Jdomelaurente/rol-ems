'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { usePickleball } from '@/context/PickleballContext'
import { OpenPlaySession } from '@/lib/data'
import {
  Volleyball,
  Calendar,
  Clock,
  Plus,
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
  Settings,
  Info,
} from 'lucide-react'
import AdminPageHeader, { adminOutlineButton, adminPrimaryButton } from '@/components/admin/AdminPageHeader'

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
    <div className="min-h-screen bg-[#F3F0EC] pb-16 text-[#222222]">
      <AdminPageHeader
        eyebrow="Pickleball Suite"
        title="Open play availability"
        description="Configure which courts are available for drop-in open play, toggle live availability, and manage operational schedules."
        actions={
          <>
            <Link href="/admin/queue" className={adminPrimaryButton}>
              Go to Pickleball Queue
            </Link>
            <Link href="/pickleball/open-play" className={adminOutlineButton}>
              <ExternalLink size={14} />
              <span>Public Open Play Page</span>
            </Link>
          </>
        }
      />

      <section className="border-b border-[#222222]/10 bg-[#FDFBF7] px-6 py-5">
        <div className="mx-auto max-w-7xl space-y-4">
          <div className="border border-[#1E5336]/15 bg-[#F3F0EC]/40 p-3.5 text-xs">
            <div className="flex items-start gap-2.5 text-[#1E5336]">
              <Info size={16} className="mt-0.5 shrink-0" />
              <p className="text-[#222222]">
                <strong className="text-[#1E5336]">Court Availability Mode:</strong> This section manages court availability and drop-in schedules. For player queues, pair shuffling, opponent matchups, and the live leaderboard, use the dedicated{' '}
                <Link href="/admin/queue" className="font-bold underline text-[#1E5336]">Pickleball Queue</Link> module.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: 'availability', label: 'Court Availability', icon: Volleyball },
              { id: 'schedules', label: 'Drop-In Schedules', count: openPlaySessions.length, icon: Calendar },
              { id: 'settings', label: 'Open Play Settings', icon: Settings },
            ].map(({ id, label, count, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id as OpenPlayTab)}
                className={`flex items-center gap-2 border px-4 py-2 text-[10px] font-bold uppercase tracking-[0.12em] transition ${
                  activeTab === id
                    ? 'border-[#1E5336] bg-[#1E5336] text-[#FDFBF7]'
                    : 'border-[#222222]/15 bg-[#FDFBF7] text-[#6B756B] hover:border-[#1E5336] hover:text-[#1E5336]'
                }`}
              >
                <Icon size={14} />
                <span>{label}</span>
                {count !== undefined && (
                  <span
                    className={`border px-1.5 py-0.5 text-[9px] font-black ${
                      activeTab === id ? 'border-[#FDFBF7]/30 text-[#FDFBF7]' : 'border-[#222222]/15 text-[#6B756B]'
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
            className={`mb-6 flex items-start justify-between gap-3 border p-4 text-xs ${
              feedback.type === 'success'
                ? 'border-[#1E5336]/30 bg-[#1E5336]/10 text-[#1E5336]'
                : 'border-rose-500/30 bg-rose-50 text-rose-700'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 size={16} className="shrink-0 text-[#1E5336]" />
              ) : (
                <AlertCircle size={16} className="shrink-0 text-rose-700" />
              )}
              <span className="font-semibold">{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="font-bold text-[#6B756B] hover:text-[#222222]"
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
            <div className="flex flex-col gap-4 border border-[#222222]/15 bg-[#FDFBF7] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#E1A728]">
                  Court Operations
                </span>
                <h2 className="mt-1 font-serif text-2xl text-[#1E5336]">
                  Regulation courts operational status
                </h2>
                <p className="mt-1 text-xs text-[#6B756B]">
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
                    className={`space-y-4 border bg-[#FDFBF7] p-6 ${
                      isAvailable
                        ? 'border-[#1E5336]/30'
                        : isMaintenance
                        ? 'border-rose-500/30'
                        : 'border-[#E1A728]/40'
                    }`}
                  >
                    {/* Header */}
                    <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B756B]">
                          {c.type}
                        </span>
                        <h3 className="font-serif text-2xl text-[#1E5336]">{c.name}</h3>
                      </div>
                      <span
                        className={`inline-block border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] ${
                          isAvailable
                            ? 'border-[#1E5336]/30 bg-[#1E5336]/10 text-[#1E5336]'
                            : isMaintenance
                            ? 'border-rose-500/30 bg-rose-50 text-rose-700'
                            : 'border-[#E1A728]/50 bg-[#E1A728]/10 text-[#8a6412]'
                        }`}
                      >
                        {isAvailable ? 'Available for Open Play' : isMaintenance ? 'Maintenance' : 'Unavailable'}
                      </span>
                    </div>

                    {/* Court Specs */}
                    <div className="space-y-1.5 text-xs text-[#6B756B]">
                      <div className="flex justify-between gap-3">
                        <span>Surface:</span>
                        <strong className="text-[#222222]">{c.surface}</strong>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span>Lighting:</span>
                        <strong className="text-[#222222]">{c.lights ? 'Pro LED Floodlights' : 'None'}</strong>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span>Standard Rate:</span>
                        <strong className="text-[#1E5336]">₱{c.defaultRate}/hr</strong>
                      </div>
                    </div>

                    {/* Operational Status Toggle Buttons */}
                    <div className="space-y-2 border-t border-[#222222]/10 pt-3">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B756B]">
                        Set court availability
                      </p>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleSetCourtStatus(c.id, c.name, 'available')}
                          className={`flex items-center justify-center gap-1.5 border px-3 py-2 text-[10px] font-bold uppercase tracking-[0.1em] transition ${
                            isAvailable
                              ? 'border-[#1E5336] bg-[#1E5336] text-[#FDFBF7]'
                              : 'border-[#1E5336]/30 text-[#1E5336] hover:bg-[#1E5336] hover:text-[#FDFBF7]'
                          }`}
                        >
                          <Check size={13} />
                          <span>Available</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSetCourtStatus(c.id, c.name, 'occupied')}
                          className={`flex items-center justify-center gap-1.5 border px-3 py-2 text-[10px] font-bold uppercase tracking-[0.1em] transition ${
                            isOccupied
                              ? 'border-[#E1A728]/60 bg-[#E1A728]/10 text-[#8a6412]'
                              : 'border-[#222222]/20 text-[#6B756B] hover:border-[#E1A728]/60 hover:text-[#8a6412]'
                          }`}
                        >
                          <X size={13} />
                          <span>Unavailable</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSetCourtStatus(c.id, c.name, 'maintenance')}
                        className={`w-full border px-3 py-2 text-[10px] font-bold uppercase tracking-[0.1em] transition ${
                          isMaintenance
                            ? 'border-rose-500/40 bg-rose-700 text-white'
                            : 'border-rose-500/30 text-rose-700 hover:bg-rose-700 hover:text-white'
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
            <div className="flex flex-col gap-4 border border-[#222222]/15 bg-[#FDFBF7] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#E1A728]">
                  Schedule Management
                </span>
                <h2 className="mt-1 font-serif text-2xl text-[#1E5336]">
                  Open play drop-in sessions ({openPlaySessions.length})
                </h2>
                <p className="mt-1 text-xs text-[#6B756B]">
                  Create scheduled time windows where registered players can drop in. Control registration and queue access per session.
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenAddSession}
                className={adminPrimaryButton}
              >
                <Plus size={14} />
                <span>Add Open Play Session</span>
              </button>
            </div>

            {openPlaySessions.length === 0 ? (
              <div className="border border-dashed border-[#222222]/20 bg-[#FDFBF7] p-12 text-center text-[#6B756B]">
                <Calendar size={36} className="mx-auto mb-2 text-[#E1A728]" />
                <h3 className="font-serif text-xl text-[#1E5336]">No sessions scheduled</h3>
                <p className="mt-1 text-xs">
                  Click the button above to schedule your first Open Play drop-in session.
                </p>
              </div>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {openPlaySessions.map((session) => (
                  <div
                    key={session.id}
                    className="flex flex-col justify-between space-y-4 border border-[#222222]/15 bg-[#FDFBF7] p-5"
                  >
                    <div>
                      {/* Top Bar */}
                      <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
                        <span className="inline-block border border-[#1E5336]/30 bg-[#1E5336]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[#1E5336]">
                          {session.court}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEditSession(session)}
                            className="text-[#6B756B] transition hover:text-[#1E5336]"
                            title="Edit Session Schedule"
                            aria-label="Edit session"
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConfirmCancelSession(session)}
                            className="text-rose-700 transition hover:text-rose-900"
                            title="Cancel Session"
                            aria-label="Cancel session"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {/* Schedule Info */}
                      <div className="mt-3 space-y-1.5 text-xs">
                        <div className="flex items-center gap-2 text-sm font-bold text-[#1E5336]">
                          <Clock size={15} />
                          <span>{session.dayOfWeek || 'Scheduled'} · {session.startTime} - {session.endTime}</span>
                        </div>
                        <p className="text-[#6B756B]">Date: {session.date}</p>
                      </div>

                      {/* Participant Counts */}
                      <div className="mt-4 space-y-1 border border-[#222222]/10 bg-[#F3F0EC]/40 p-3 text-xs">
                        <div className="flex justify-between gap-3">
                          <span className="text-[#6B756B]">Registered Players:</span>
                          <button
                            type="button"
                            onClick={() => setViewingRosterSession(session)}
                            className="font-bold text-[#1E5336] underline hover:text-[#153d27]"
                          >
                            {session.players?.length || 0} / {session.maxPlayers || 16} View Roster
                          </button>
                        </div>
                        <div className="flex justify-between gap-3">
                          <span className="text-[#6B756B]">Waiting in Queue:</span>
                          <strong className="text-[#8a6412]">{session.queue?.length || 0}</strong>
                        </div>
                      </div>
                    </div>

                    {/* Operational Toggles */}
                    <div className="space-y-2 border-t border-[#222222]/10 pt-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#222222]">Registration:</span>
                        <button
                          type="button"
                          onClick={() => toggleRegistration(session.id)}
                          className="flex items-center gap-1 text-xs font-bold"
                        >
                          {session.isRegistrationOpen ? (
                            <span className="flex items-center gap-1 text-[#1E5336]">
                              <ToggleRight size={18} /> Open
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 text-[#6B756B]">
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
                          className="flex items-center gap-1 text-xs font-bold"
                        >
                          {session.isQueueOpen ? (
                            <span className="flex items-center gap-1 text-[#1E5336]">
                              <ToggleRight size={18} /> Active
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 text-[#6B756B]">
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
          <div className="max-w-3xl space-y-6">
            <div className="space-y-4 border border-[#222222]/15 bg-[#FDFBF7] p-6">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#E1A728]">Operational rules</p>
                <h2 className="mt-1 font-serif text-2xl text-[#1E5336]">Open play rules & pricing</h2>
                <p className="mt-1 text-xs text-[#6B756B]">
                  Configure public admission guidelines, drop-in fee rates, and rotation capacity limits.
                </p>
              </div>

              <div className="space-y-4 border-t border-[#222222]/10 pt-4 text-xs">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="border border-[#222222]/15 bg-[#FDFBF7] p-4">
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B756B]">Standard Drop-In Fee</span>
                    <strong className="font-serif text-2xl text-[#1E5336]">₱150</strong>
                    <span className="mt-0.5 block text-xs text-[#6B756B]">Per player, per 3-hour session</span>
                  </div>

                  <div className="border border-[#222222]/15 bg-[#FDFBF7] p-4">
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B756B]">Max Players Per Court</span>
                    <strong className="font-serif text-2xl text-[#1E5336]">16 Players</strong>
                    <span className="mt-0.5 block text-xs text-[#6B756B]">Optimal rotation buffer</span>
                  </div>
                </div>

                <div className="space-y-2 border border-[#1E5336]/20 bg-[#1E5336]/5 p-4">
                  <h4 className="font-bold text-[#1E5336]">Mandatory Identification Policy</h4>
                  <p className="leading-relaxed text-[#6B756B]">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg space-y-4 border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#E1A728]">Session Roster</span>
                <h3 className="mt-1 font-serif text-xl text-[#1E5336]">
                  {viewingRosterSession.court} ({viewingRosterSession.dayOfWeek})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingRosterSession(null)}
                className="font-bold text-[#6B756B] hover:text-[#222222]"
              >
                ✕
              </button>
            </div>

            <div className="max-h-72 space-y-2 overflow-y-auto">
              {!viewingRosterSession.players || viewingRosterSession.players.length === 0 ? (
                <p className="p-4 text-center text-xs text-[#6B756B]">No players registered yet for this session.</p>
              ) : (
                viewingRosterSession.players.map((name: string, i: number) => (
                  <div key={i} className="flex items-center justify-between border border-[#222222]/10 bg-[#FDFBF7] p-2.5 text-xs">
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
                        className="inline-flex items-center gap-1 border border-[#1E5336]/30 bg-[#1E5336]/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-[#1E5336] hover:bg-[#1E5336] hover:text-[#FDFBF7]"
                        title="View verified Government ID"
                      >
                        <ShieldCheck size={10} /> View ID
                      </button>
                    </div>
                    <span className="inline-block border border-[#1E5336]/30 bg-[#1E5336]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#1E5336]">
                      Confirmed
                    </span>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => setViewingRosterSession(null)}
              className={adminPrimaryButton + ' w-full justify-center'}
            >
              Close Roster
            </button>
          </div>
        </div>
      )}

      {/* Add / Edit Open Play Session Modal */}
      {isAddSessionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#E1A728]">Open Play Session</p>
                <h3 className="mt-1 font-serif text-xl text-[#1E5336]">
                  {editingSession ? 'Edit session' : 'Schedule session'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddSessionModalOpen(false)}
                className="font-bold text-[#6B756B] hover:text-[#222222]"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveSession} className="space-y-4 text-xs">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B756B]">Court</label>
                <select
                  value={court}
                  onChange={(e) => setCourt(e.target.value)}
                  className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2.5 text-xs outline-none focus:border-[#1E5336]"
                >
                  <option value="Court 1">Court 1</option>
                  <option value="Court 2">Court 2</option>
                  <option value="Court 3">Court 3</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B756B]">Date</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2.5 text-xs outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B756B]">Day of Week</label>
                  <select
                    value={dayOfWeek}
                    onChange={(e) => setDayOfWeek(e.target.value)}
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2.5 text-xs outline-none focus:border-[#1E5336]"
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
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B756B]">Start Time</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 5:00 PM"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2.5 text-xs outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B756B]">End Time</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 8:00 PM"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2.5 text-xs outline-none focus:border-[#1E5336]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#222222]/10 pt-4">
                <button
                  type="button"
                  onClick={() => setIsAddSessionModalOpen(false)}
                  className={adminOutlineButton}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={adminPrimaryButton}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg space-y-4 border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#E1A728]">
                  {viewingPlayerId.context || 'Verified Government ID'}
                </span>
                <h3 className="mt-1 font-serif text-xl text-[#1E5336]">{viewingPlayerId.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingPlayerId(null)}
                className="font-bold text-[#6B756B] hover:text-[#222222]"
              >
                ✕
              </button>
            </div>

            <div className="overflow-hidden border border-[#222222]/10 bg-[#F3F0EC]/40 p-2">
              <img
                src={viewingPlayerId.idUrl}
                alt={`${viewingPlayerId.name} Valid ID`}
                className="max-h-96 w-full object-contain"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <span className="flex items-center gap-1 text-[11px] font-semibold text-[#1E5336]">
                <ShieldCheck size={14} /> Verified Identification
              </span>
              <button
                type="button"
                onClick={() => setViewingPlayerId(null)}
                className={adminPrimaryButton}
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmationModal && confirmationModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#E1A728]">Confirm action</p>
            <h3 className="mt-1 font-serif text-xl text-[#1E5336]">
              {confirmationModal.title}
            </h3>
            <p className="mt-3 text-xs leading-relaxed text-[#6B756B]">
              {confirmationModal.description}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmationModal(null)}
                className={adminOutlineButton}
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => confirmationModal.onConfirm()}
                className={
                  confirmationModal.isDestructive
                    ? 'inline-flex items-center gap-2 border border-rose-500/40 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-rose-700 transition hover:bg-rose-700 hover:text-white'
                    : adminPrimaryButton
                }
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
