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
  Filter,
  Save,
  Check,
} from 'lucide-react'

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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <Swords className="w-7 h-7 text-emerald-600" />
            Pickleball Match & Score Management
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Real-time court match scoring, queue assignments, and tournament match tracking.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchMatches}
            className="p-2 border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-50 transition"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowNewMatchModal(true)}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            Schedule Match
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg text-sm flex items-center gap-2">
          <Check className="w-4 h-4" />
          {feedbackMsg}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Total Matches</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{matches.length}</p>
          </div>
          <Swords className="w-8 h-8 text-emerald-100 p-1.5 bg-emerald-50 rounded-lg text-emerald-600" />
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-amber-600 uppercase tracking-wider">Live In Progress</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">{inProgressCount}</p>
          </div>
          <PlayCircle className="w-8 h-8 text-amber-100 p-1.5 bg-amber-50 rounded-lg text-amber-600 animate-pulse" />
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-blue-600 uppercase tracking-wider">Scheduled</p>
            <p className="text-2xl font-bold text-blue-600 mt-1">{scheduledCount}</p>
          </div>
          <Clock className="w-8 h-8 text-blue-100 p-1.5 bg-blue-50 rounded-lg text-blue-600" />
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-emerald-600 uppercase tracking-wider">Completed</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{completedCount}</p>
          </div>
          <CheckCircle2 className="w-8 h-8 text-emerald-100 p-1.5 bg-emerald-50 rounded-lg text-emerald-600" />
        </div>
      </div>

      {/* Filters and Search */}
      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search players, pairs, or courts..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        <div className="flex gap-2">
          <select
            value={filterCourt}
            onChange={(e) => setFilterCourt(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="all">All Courts</option>
            <option value="court-1">Court 1</option>
            <option value="court-2">Court 2</option>
            <option value="court-3">Court 3</option>
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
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
        <div className="text-center py-12 text-gray-500">Loading matches and scores...</div>
      ) : filteredMatches.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-gray-100 shadow-sm text-gray-500">
          <Swords className="w-12 h-12 text-gray-300 mx-auto mb-2" />
          No matches found for the selected filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredMatches.map((m) => {
            const isEditing = editingScoreId === m.id

            return (
              <div
                key={m.id}
                className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm hover:border-emerald-300 transition relative flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-semibold px-2.5 py-1 bg-gray-100 text-gray-700 rounded-md">
                      {m.court.toUpperCase()}
                    </span>
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                        m.status === 'in-progress'
                          ? 'bg-amber-100 text-amber-700 animate-pulse'
                          : m.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {m.status.toUpperCase()}
                    </span>
                  </div>

                  <p className="text-xs text-gray-400 mb-2">
                    {m.round || m.matchType} · {m.date} {m.time}
                  </p>

                  {/* Teams & Score Box */}
                  <div className="bg-gray-50 rounded-lg p-3 my-3">
                    <div className="flex items-center justify-between text-sm py-1 border-b border-gray-100">
                      <span className={`font-semibold ${m.winnerName === m.team1 ? 'text-emerald-600 flex items-center gap-1' : 'text-gray-800'}`}>
                        {m.team1} {m.winnerName === m.team1 && <Trophy className="w-3.5 h-3.5 inline text-amber-500" />}
                      </span>
                      {isEditing ? (
                        <input
                          type="number"
                          value={tempScores.team1}
                          onChange={(e) => setTempScores({ ...tempScores, team1: parseInt(e.target.value, 10) || 0 })}
                          className="w-14 text-center py-0.5 border border-emerald-400 rounded text-base font-bold bg-white"
                        />
                      ) : (
                        <span className="text-lg font-bold text-gray-900">{m.team1Score}</span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-sm py-1">
                      <span className={`font-semibold ${m.winnerName === m.team2 ? 'text-emerald-600 flex items-center gap-1' : 'text-gray-800'}`}>
                        {m.team2} {m.winnerName === m.team2 && <Trophy className="w-3.5 h-3.5 inline text-amber-500" />}
                      </span>
                      {isEditing ? (
                        <input
                          type="number"
                          value={tempScores.team2}
                          onChange={(e) => setTempScores({ ...tempScores, team2: parseInt(e.target.value, 10) || 0 })}
                          className="w-14 text-center py-0.5 border border-emerald-400 rounded text-base font-bold bg-white"
                        />
                      ) : (
                        <span className="text-lg font-bold text-gray-900">{m.team2Score}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="pt-2 border-t border-gray-100 mt-2 flex items-center justify-between gap-2">
                  {isEditing ? (
                    <div className="flex items-center gap-2 w-full">
                      <button
                        onClick={() => handleSaveScore(m)}
                        className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold py-1.5 px-3 rounded flex items-center justify-center gap-1 transition"
                      >
                        <Save className="w-3.5 h-3.5" /> Save Score
                      </button>
                      <button
                        onClick={() => setEditingScoreId(null)}
                        className="border border-gray-200 text-gray-600 hover:bg-gray-100 text-xs py-1.5 px-3 rounded transition"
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
                        className="text-xs font-medium text-emerald-600 hover:text-emerald-700 bg-emerald-50 hover:bg-emerald-100 py-1.5 px-3 rounded transition"
                      >
                        Record Score
                      </button>
                      <div className="flex gap-1">
                        {m.status !== 'in-progress' && m.status !== 'completed' && (
                          <button
                            onClick={() => handleUpdateStatus(m.id, 'in-progress')}
                            className="text-xs bg-amber-50 text-amber-700 hover:bg-amber-100 py-1.5 px-2.5 rounded transition"
                          >
                            Start
                          </button>
                        )}
                        {m.status === 'in-progress' && (
                          <button
                            onClick={() => handleUpdateStatus(m.id, 'completed', m.team1Score >= m.team2Score ? m.team1 : m.team2)}
                            className="text-xs bg-emerald-50 text-emerald-700 hover:bg-emerald-100 py-1.5 px-2.5 rounded transition"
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

      {/* New Match Modal */}
      {showNewMatchModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h2 className="text-lg font-bold text-gray-900">Schedule Pickleball Match</h2>
            <form onSubmit={handleCreateMatch} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-gray-700">Court Assignment</label>
                <select
                  value={newMatch.court}
                  onChange={(e) => setNewMatch({ ...newMatch, court: e.target.value })}
                  className="w-full mt-1 border border-gray-200 rounded-lg p-2 text-sm"
                >
                  {COURTS.map((c) => (
                    <option key={c} value={c}>
                      {c.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-700">Team / Player 1</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Alex & Ben"
                  value={newMatch.team1}
                  onChange={(e) => setNewMatch({ ...newMatch, team1: e.target.value })}
                  className="w-full mt-1 border border-gray-200 rounded-lg p-2 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-700">Team / Player 2</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Carlos & Dan"
                  value={newMatch.team2}
                  onChange={(e) => setNewMatch({ ...newMatch, team2: e.target.value })}
                  className="w-full mt-1 border border-gray-200 rounded-lg p-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold text-gray-700">Date</label>
                  <input
                    type="date"
                    required
                    value={newMatch.date}
                    onChange={(e) => setNewMatch({ ...newMatch, date: e.target.value })}
                    className="w-full mt-1 border border-gray-200 rounded-lg p-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-700">Time</label>
                  <input
                    type="text"
                    required
                    value={newMatch.time}
                    onChange={(e) => setNewMatch({ ...newMatch, time: e.target.value })}
                    className="w-full mt-1 border border-gray-200 rounded-lg p-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowNewMatchModal(false)}
                  className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-sm bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium transition"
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
