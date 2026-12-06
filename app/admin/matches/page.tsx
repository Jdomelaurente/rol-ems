'use client'

import { useState, useEffect } from 'react'
import {
  Trophy,
  Swords,
  CheckCircle2,
  Clock,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Save,
  Check,
} from 'lucide-react'
import AdminPageHeader, {
  adminOutlineButton,
  adminPrimaryButton,
  adminSecondaryButton,
} from '@/components/admin/AdminPageHeader'

interface Match {
  id: string
  tournamentId?: string
  matchType: string
  round?: string
  court: string
  date: string
  time: string
  status: 'scheduled' | 'in-progress' | 'completed' | 'cancelled'
  team1: string
  team2: string
  team1Score: number
  team2Score: number
  winnerName?: string
}

const COURTS = ['court-1', 'court-2', 'court-3']

export default function AdminMatchesPage() {
  const [matches, setMatches] = useState<Match[]>([])
  const [loading, setLoading] = useState(true)
  const [filterCourt, setFilterCourt] = useState<string>('all')
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [editingScoreId, setEditingScoreId] = useState<string | null>(null)
  const [tempScores, setTempScores] = useState<{ team1: number; team2: number }>({ team1: 0, team2: 0 })
  const [showNewMatchModal, setShowNewMatchModal] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState('')

  // Form for creating a match
  const [newMatch, setNewMatch] = useState({
    court: 'court-1',
    matchType: 'mini-match',
    team1: '',
    team2: '',
    date: new Date().toISOString().split('T')[0],
    time: '18:00',
    round: 'Regular Match',
  })

  const fetchMatches = async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/pickleball/matches')
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data)) {
          setMatches(data)
        } else if (data && typeof data === 'object') {
          const combined = data.matches || [
            ...(data.miniMatches || []),
            ...(data.bracketMatches || []),
            ...(data.liveMatches || []),
          ]
          setMatches(
            combined.map((m: any) => ({
              id: m.id,
              tournamentId: m.tournamentId,
              matchType: m.matchType || (m.tournamentId ? 'tournament' : 'mini-match'),
              round: m.round || 'Round 1',
              court: m.court || 'court-1',
              date: m.date || new Date().toISOString().split('T')[0],
              time: m.time || '8:00 AM',
              status: m.status || 'scheduled',
              team1: m.team1 || 'Team 1',
              team2: m.team2 || 'Team 2',
              team1Score: m.score1 !== undefined ? m.score1 : (m.team1Score || 0),
              team2Score: m.score2 !== undefined ? m.score2 : (m.team2Score || 0),
              winnerName: m.winner || m.winnerName || undefined,
            }))
          )
        }
      }
    } catch (err) {
      console.error('Failed to load matches:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchMatches()
  }, [])

  const handleUpdateStatus = async (matchId: string, status: string, winnerName?: string) => {
    try {
      const res = await fetch('/api/pickleball/matches', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: matchId, matchId, status, winnerName }),
      })
      if (res.ok) {
        setMatches((prev) =>
          prev.map((m) => (m.id === matchId ? { ...m, status: status as any, winnerName } : m))
        )
        setFeedbackMsg('Match status updated!')
        setTimeout(() => setFeedbackMsg(''), 3000)
      }
    } catch (err) {
      console.error('Error updating match status:', err)
    }
  }

  const handleSaveScore = async (match: Match) => {
    try {
      const winnerName =
        tempScores.team1 > tempScores.team2
          ? match.team1
          : tempScores.team2 > tempScores.team1
          ? match.team2
          : undefined

      const res = await fetch('/api/pickleball/matches', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: match.id,
          matchId: match.id,
          score1: tempScores.team1,
          score2: tempScores.team2,
          team1Score: tempScores.team1,
          team2Score: tempScores.team2,
          winnerName,
          status: winnerName ? 'completed' : match.status,
        }),
      })

      if (res.ok) {
        setMatches((prev) =>
          prev.map((m) =>
            m.id === match.id
              ? {
                  ...m,
                  team1Score: tempScores.team1,
                  team2Score: tempScores.team2,
                  winnerName,
                  status: (winnerName ? 'completed' : m.status) as any,
                }
              : m
          )
        )
        setEditingScoreId(null)
        setFeedbackMsg('Score updated and match recorded!')
        setTimeout(() => setFeedbackMsg(''), 3000)
      }
    } catch (err) {
      console.error('Error saving score:', err)
    }
  }

  const handleCreateMatch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newMatch.team1 || !newMatch.team2) return
    setIsSubmitting(true)
    try {
      const res = await fetch('/api/pickleball/matches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newMatch),
      })
      if (res.ok) {
        const created = await res.json()
        setMatches((prev) => [created, ...prev])
        setShowNewMatchModal(false)
        setNewMatch({
          court: 'court-1',
          matchType: 'mini-match',
          team1: '',
          team2: '',
          date: new Date().toISOString().split('T')[0],
          time: '18:00',
          round: 'Regular Match',
        })
        setFeedbackMsg('Match scheduled successfully!')
        setTimeout(() => setFeedbackMsg(''), 3000)
      }
    } catch (err) {
      console.error('Error creating match:', err)
    } finally {
      setIsSubmitting(false)
    }
  }

  const filteredMatches = matches.filter((m) => {
    const matchesCourt = filterCourt === 'all' || m.court === filterCourt
    const matchesStatus = filterStatus === 'all' || m.status === filterStatus
    const matchesSearch =
      m.team1.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.team2.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.court.toLowerCase().includes(searchTerm.toLowerCase())
    return matchesCourt && matchesStatus && matchesSearch
  })

  const inProgressCount = matches.filter((m) => m.status === 'in-progress').length
  const completedCount = matches.filter((m) => m.status === 'completed').length
  const scheduledCount = matches.filter((m) => m.status === 'scheduled').length

  return (
    <div className="min-h-screen bg-[#F3F0EC] pb-16 text-[#222222]">
      <AdminPageHeader
        eyebrow="Pickleball · Match desk"
        title="Match & scoring"
        description="Track live court matches, assign queues, and record scores for every tournament pairing."
        actions={
          <>
            <button onClick={fetchMatches} className={adminOutlineButton} title="Refresh">
              <RefreshCw size={14} />
              Refresh
            </button>
            <button
              onClick={() => setShowNewMatchModal(true)}
              className={adminPrimaryButton}
            >
              <Plus size={14} />
              Schedule match
            </button>
          </>
        }
      />

      <div className="mx-auto max-w-7xl px-6 py-8">
        {feedbackMsg && (
          <div className="mb-4 flex items-center gap-2 border border-[#1E5336]/30 bg-[#1E5336]/10 px-4 py-3 text-xs text-[#1E5336]">
            <Check size={14} />
            {feedbackMsg}
          </div>
        )}

        {/* KPI Cards */}
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
            <div className="flex items-start justify-between">
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Total matches</p>
              <Swords size={14} className="text-[#6B756B]" />
            </div>
            <p className="mt-1 font-serif text-3xl text-[#222222]">{matches.length}</p>
          </div>
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
            <div className="flex items-start justify-between">
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Live in progress</p>
              <PlayCircle size={14} className="text-[#E1A728]" />
            </div>
            <p className="mt-1 font-serif text-3xl text-[#E1A728]">{inProgressCount}</p>
          </div>
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
            <div className="flex items-start justify-between">
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Scheduled</p>
              <Clock size={14} className="text-[#6B756B]" />
            </div>
            <p className="mt-1 font-serif text-3xl text-[#222222]">{scheduledCount}</p>
          </div>
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
            <div className="flex items-start justify-between">
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Completed</p>
              <CheckCircle2 size={14} className="text-[#1E5336]" />
            </div>
            <p className="mt-1 font-serif text-3xl text-[#1E5336]">{completedCount}</p>
          </div>
        </div>

        {/* Filters and Search */}
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <label className="flex w-full items-center gap-2 border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 lg:w-80">
            <Search size={14} className="text-[#6B756B]" />
            <input
              type="text"
              placeholder="Search players, pairs, or courts..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-transparent text-xs outline-none placeholder:text-[#6B756B]/60"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <select
              value={filterCourt}
              onChange={(e) => setFilterCourt(e.target.value)}
              className="border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
            >
              <option value="all">All Courts</option>
              <option value="court-1">Court 1</option>
              <option value="court-2">Court 2</option>
              <option value="court-3">Court 3</option>
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
            >
              <option value="all">All Statuses</option>
              <option value="in-progress">In Progress</option>
              <option value="scheduled">Scheduled</option>
              <option value="completed">Completed</option>
            </select>
          </div>
        </div>

        {/* Matches Grid */}
        {loading ? (
          <div className="border border-[#222222]/15 bg-[#FDFBF7] px-4 py-12 text-center text-xs text-[#6B756B]">
            Loading matches and scores...
          </div>
        ) : filteredMatches.length === 0 ? (
          <div className="border border-[#222222]/15 bg-[#FDFBF7] px-4 py-12 text-center text-xs text-[#6B756B]">
            <Swords size={22} className="mx-auto mb-2 text-[#E1A728]" />
            No matches found for the selected filters.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredMatches.map((m) => {
            const isEditing = editingScoreId === m.id

            return (
              <div
                key={m.id}
                className="relative flex flex-col justify-between border border-[#222222]/15 bg-[#FDFBF7] p-5 transition hover:border-[#1E5336]/40"
              >
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="inline-block border border-[#222222]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#6B756B]">
                      {m.court.toUpperCase()}
                    </span>
                    <span
                      className={`inline-block border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] ${
                        m.status === 'in-progress'
                          ? 'border-[#E1A728]/50 bg-[#E1A728]/10 text-[#8a6412]'
                          : m.status === 'completed'
                          ? 'border-[#1E5336]/30 bg-[#1E5336]/10 text-[#1E5336]'
                          : 'border-[#222222]/15 text-[#6B756B]'
                      }`}
                    >
                      {m.status.toUpperCase()}
                    </span>
                  </div>

                  <p className="mb-2 text-[10px] uppercase tracking-[0.1em] text-[#6B756B]">
                    {m.round || m.matchType} · {m.date} {m.time}
                  </p>

                  {/* Teams & Score Box */}
                  <div className="my-3 border border-[#222222]/10 bg-[#F3F0EC]/60 p-3">
                    <div className="flex items-center justify-between border-b border-[#222222]/10 py-1 text-sm">
                      <span className={`font-semibold ${m.winnerName === m.team1 ? 'flex items-center gap-1 text-[#1E5336]' : 'text-[#222222]'}`}>
                        {m.team1} {m.winnerName === m.team1 && <Trophy className="inline h-3.5 w-3.5 text-[#E1A728]" />}
                      </span>
                      {isEditing ? (
                        <input
                          type="number"
                          value={tempScores.team1}
                          onChange={(e) => setTempScores({ ...tempScores, team1: parseInt(e.target.value, 10) || 0 })}
                          className="w-14 border border-[#1E5336] bg-[#FDFBF7] py-0.5 text-center font-mono text-base font-bold outline-none"
                        />
                      ) : (
                        <span className="font-mono text-lg font-bold text-[#222222]">{m.team1Score}</span>
                      )}
                    </div>
                    <div className="flex items-center justify-between py-1 text-sm">
                      <span className={`font-semibold ${m.winnerName === m.team2 ? 'flex items-center gap-1 text-[#1E5336]' : 'text-[#222222]'}`}>
                        {m.team2} {m.winnerName === m.team2 && <Trophy className="inline h-3.5 w-3.5 text-[#E1A728]" />}
                      </span>
                      {isEditing ? (
                        <input
                          type="number"
                          value={tempScores.team2}
                          onChange={(e) => setTempScores({ ...tempScores, team2: parseInt(e.target.value, 10) || 0 })}
                          className="w-14 border border-[#1E5336] bg-[#FDFBF7] py-0.5 text-center font-mono text-base font-bold outline-none"
                        />
                      ) : (
                        <span className="font-mono text-lg font-bold text-[#222222]">{m.team2Score}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#222222]/10 pt-2">
                  {isEditing ? (
                    <div className="flex w-full items-center gap-2">
                      <button
                        onClick={() => handleSaveScore(m)}
                        className="flex flex-1 items-center justify-center gap-1 bg-[#1E5336] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#FDFBF7] transition hover:bg-[#153d27]"
                      >
                        <Save className="h-3.5 w-3.5" /> Save Score
                      </button>
                      <button
                        onClick={() => setEditingScoreId(null)}
                        className="border border-[#222222]/20 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B756B] transition hover:border-[#1E5336] hover:text-[#1E5336]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        onClick={() => {
                          setEditingScoreId(m.id)
                          setTempScores({ team1: m.team1Score, team2: m.team2Score })
                        }}
                        className="border border-[#1E5336] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#1E5336] transition hover:bg-[#1E5336] hover:text-[#FDFBF7]"
                      >
                        Record Score
                      </button>
                      <div className="flex gap-1">
                        {m.status !== 'in-progress' && m.status !== 'completed' && (
                          <button
                            onClick={() => handleUpdateStatus(m.id, 'in-progress')}
                            className="border border-[#E1A728]/50 bg-[#E1A728]/10 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#8a6412] transition hover:bg-[#E1A728]/20"
                          >
                            Start
                          </button>
                        )}
                        {m.status === 'in-progress' && (
                          <button
                            onClick={() => handleUpdateStatus(m.id, 'completed', m.team1Score >= m.team2Score ? m.team1 : m.team2)}
                            className="border border-[#1E5336] px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#1E5336] transition hover:bg-[#1E5336] hover:text-[#FDFBF7]"
                          >
                            End Match
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        )}
      </div>

      {/* New Match Modal */}
      {showNewMatchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="mb-4 border-b border-[#222222]/10 pb-3">
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#E1A728]">
                Match desk
              </p>
              <h2 className="mt-1 font-serif text-2xl text-[#1E5336]">Schedule pickleball match</h2>
            </div>
            <form onSubmit={handleCreateMatch} className="space-y-3">
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Court Assignment</label>
                <select
                  value={newMatch.court}
                  onChange={(e) => setNewMatch({ ...newMatch, court: e.target.value })}
                  className="mt-1 w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                >
                  {COURTS.map((c) => (
                    <option key={c} value={c}>
                      {c.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Team / Player 1</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Alex & Ben"
                  value={newMatch.team1}
                  onChange={(e) => setNewMatch({ ...newMatch, team1: e.target.value })}
                  className="mt-1 w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Team / Player 2</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Carlos & Dan"
                  value={newMatch.team2}
                  onChange={(e) => setNewMatch({ ...newMatch, team2: e.target.value })}
                  className="mt-1 w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Date</label>
                  <input
                    type="date"
                    required
                    value={newMatch.date}
                    onChange={(e) => setNewMatch({ ...newMatch, date: e.target.value })}
                    className="mt-1 w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Time</label>
                  <input
                    type="text"
                    required
                    value={newMatch.time}
                    onChange={(e) => setNewMatch({ ...newMatch, time: e.target.value })}
                    className="mt-1 w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#222222]/10 pt-4">
                <button
                  type="button"
                  onClick={() => setShowNewMatchModal(false)}
                  className={adminSecondaryButton}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={adminPrimaryButton}
                >
                  {isSubmitting ? 'Scheduling...' : 'Confirm Match'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
