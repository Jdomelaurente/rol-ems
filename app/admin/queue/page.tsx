'use client'

import React, { useState, useMemo } from 'react'
import Link from 'next/link'
import { usePickleball } from '@/context/PickleballContext'
import { QueuePair, QueueMatchup, OpponentHistoryRecord } from '@/lib/data'
import {
  Users,
  Plus,
  ArrowLeft,
  Calendar,
  Clock,
  Edit,
  Trash2,
  CheckCircle2,
  Shuffle,
  Sparkles,
  Zap,
  ShieldCheck,
  ExternalLink,
  X,
  Trophy,
  Swords,
  Medal,
  Check,
  AlertCircle,
  RefreshCw,
  Save,
  Search,
  Filter,
  ArrowUpDown,
  PlayCircle,
  CheckCheck,
  Loader2,
} from 'lucide-react'

type TabType =
  | 'queue'
  | 'shuffle-pairs'
  | 'shuffle-opponents'
  | 'match-management'
  | 'match-history'
  | 'leaderboard'

export default function AdminPickleballQueuePage() {
  const {
    aiQueuePlayers,
    addPlayerToAIQueue,
    removePlayerFromAIQueue,
    clearAIQueue,
    adjustPlayerWins,
    adjustPlayerLosses,
    queuePairs,
    queueMatchups,
    opponentHistory,
    leaderboard,
    shuffleQueuePairs,
    saveQueuePairs,
    shuffleOpponents,
    saveMatchups,
    updateQueueMatchSchedule,
    completeQueueMatch,
  } = usePickleball()

  const [activeTab, setActiveTab] = useState<TabType>('queue')

  // Notification Banner
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error'
    message: string
  } | null>(null)

  // Loading States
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

  // Player Valid ID Preview
  const [viewingPlayerId, setViewingPlayerId] = useState<{ name: string; idUrl: string; context?: string } | null>(null)

  // ─────────────────────────────────────────────────────────────────────────────
  // TAB 1: PLAYER QUEUE FORM & STATE
  // ─────────────────────────────────────────────────────────────────────────────
  const [queuePlayerName, setQueuePlayerName] = useState('')
  const [queuePlayerWins, setQueuePlayerWins] = useState(0)
  const [queuePlayerLosses, setQueuePlayerLosses] = useState(0)
  const [queueFixedPartner, setQueueFixedPartner] = useState('')
  const [queueSearchQuery, setQueueSearchQuery] = useState('')
  const [selectedQueuePlayerIds, setSelectedQueuePlayerIds] = useState<string[]>([])

  const filteredQueuePlayers = useMemo(() => {
    return aiQueuePlayers.filter((p) => {
      const q = queueSearchQuery.toLowerCase().trim()
      return !q || p.name.toLowerCase().includes(q) || (p.partnerName && p.partnerName.toLowerCase().includes(q))
    })
  }, [aiQueuePlayers, queueSearchQuery])

  const handleConfirmResetQueue = () => {
    setConfirmationModal({
      isOpen: true,
      title: 'Confirm Reset Queue',
      description:
        'Are you sure you want to clear all players and generated pairs from the active queue? This will reset the active queue roster in Supabase.',
      confirmLabel: 'Reset / Clear Queue',
      isDestructive: true,
      onConfirm: async () => {
        clearAIQueue()
        setSelectedQueuePlayerIds([])
        setWorkingPairs([])
        setFeedback({ type: 'success', message: 'Queue roster and active pairs have been cleared successfully.' })
        setConfirmationModal(null)
      },
    })
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // TAB 2: SHUFFLE PAIRS STATE
  // ─────────────────────────────────────────────────────────────────────────────
  const [workingPairs, setWorkingPairs] = useState<QueuePair[]>(() => queuePairs)
  const [waitingListPlayer, setWaitingListPlayer] = useState<string | null>(null)

  React.useEffect(() => {
    if (queuePairs.length > 0 && workingPairs.length === 0) {
      setWorkingPairs(queuePairs)
    }
  }, [queuePairs, workingPairs.length])

  const handleExecuteShufflePairs = async () => {
    setIsLoading(true)
    try {
      const playerIdsToUse = selectedQueuePlayerIds.length >= 2 ? selectedQueuePlayerIds : undefined
      const res = await shuffleQueuePairs(playerIdsToUse)
      if (res.success) {
        setWorkingPairs(res.pairs)
        setWaitingListPlayer(res.waitingPlayer)
        setFeedback({
          type: 'success',
          message: `Generated ${res.pairs.length} pairs!${res.waitingPlayer ? ` (${res.waitingPlayer} waiting next turn).` : ''} Review and click "Save Pairs to Supabase".`,
        })
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to shuffle pairs.' })
    } finally {
      setIsLoading(false)
    }
  }

  const handleConfirmSavePairs = () => {
    if (workingPairs.length === 0) {
      setFeedback({ type: 'error', message: 'No pairs to save. Click "Shuffle Pairs" first.' })
      return
    }

    setConfirmationModal({
      isOpen: true,
      title: 'Confirm Save Pairs',
      description: `Save ${workingPairs.length} generated pairs to Supabase? This will overwrite the active pair roster on the User Dashboard.`,
      confirmLabel: 'Save Pairs',
      onConfirm: async () => {
        setIsLoading(true)
        try {
          const res = await saveQueuePairs(workingPairs, waitingListPlayer || undefined)
          setFeedback({ type: 'success', message: res.message || 'Pairs saved successfully!' })
          setConfirmationModal(null)
        } catch (err: any) {
          setFeedback({ type: 'error', message: err.message || 'Failed to save pairs.' })
        } finally {
          setIsLoading(false)
        }
      },
    })
  }

  const handleUpdatePairPlayer = (pairId: string, slot: 'player1' | 'player2', newName: string) => {
    setWorkingPairs((prev) =>
      prev.map((p) => (p.id === pairId ? { ...p, [slot]: newName } : p))
    )
  }

  const handleUpdatePairCourt = (pairId: string, court: string) => {
    setWorkingPairs((prev) =>
      prev.map((p) => (p.id === pairId ? { ...p, court } : p))
    )
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // TAB 3: SHUFFLE OPPONENTS STATE
  // ─────────────────────────────────────────────────────────────────────────────
  const [workingMatchups, setWorkingMatchups] = useState<QueueMatchup[]>(() => queueMatchups)
  const [byeTeamNotice, setByeTeamNotice] = useState<string | null>(null)

  React.useEffect(() => {
    if (queueMatchups.length > 0 && workingMatchups.length === 0) {
      setWorkingMatchups(queueMatchups)
    }
  }, [queueMatchups, workingMatchups.length])

  const handleExecuteShuffleOpponents = async () => {
    const pairsToUse = workingPairs.length >= 2 ? workingPairs : queuePairs
    if (pairsToUse.length < 2) {
      setFeedback({
        type: 'error',
        message: 'At least 2 saved pairs are required. Please generate and save pairs in the "Shuffle Pairs" tab first.',
      })
      return
    }

    setIsLoading(true)
    try {
      const res = await shuffleOpponents(pairsToUse)
      if (res.success) {
        setWorkingMatchups(res.matchups)
        setByeTeamNotice(res.byePair || null)
        setFeedback({
          type: 'success',
          message: `Generated ${res.matchups.length} non-repeating matchups based on match history!${res.byePair ? ` (${res.byePair} sits out this round).` : ''}`,
        })
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to generate opponent matchups.' })
    } finally {
      setIsLoading(false)
    }
  }

  const handleConfirmSaveMatchups = () => {
    if (workingMatchups.length === 0) {
      setFeedback({ type: 'error', message: 'No matchups to save. Generate matchups first.' })
      return
    }

    setConfirmationModal({
      isOpen: true,
      title: 'Confirm Save Match Schedule',
      description: `Save ${workingMatchups.length} matchups to the database? These will immediately reflect on the User Dashboard.`,
      confirmLabel: 'Save Matchups',
      onConfirm: async () => {
        setIsLoading(true)
        try {
          const res = await saveMatchups(workingMatchups)
          setFeedback({ type: 'success', message: res.message || 'Matchups saved successfully!' })
          setConfirmationModal(null)
        } catch (err: any) {
          setFeedback({ type: 'error', message: err.message || 'Failed to save matchups.' })
        } finally {
          setIsLoading(false)
        }
      },
    })
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // TAB 4: MATCH MANAGEMENT & LIVE SCORING
  // ─────────────────────────────────────────────────────────────────────────────
  const [editingScoreMatch, setEditingScoreMatch] = useState<QueueMatchup | null>(null)
  const [scoreTeamA, setScoreTeamA] = useState(11)
  const [scoreTeamB, setScoreTeamB] = useState(9)
  const [scoreModalError, setScoreModalError] = useState<string | null>(null)
  const [isSavingScore, setIsSavingScore] = useState(false)
  const [matchStatusFilter, setMatchStatusFilter] = useState<string>('all')

  const filteredMatchups = useMemo(() => {
    return (queueMatchups.length > 0 ? queueMatchups : workingMatchups).filter((m) => {
      if (matchStatusFilter === 'all') return true
      return m.status === matchStatusFilter
    })
  }, [queueMatchups, workingMatchups, matchStatusFilter])

  const handleOpenScoreModal = (m: QueueMatchup) => {
    setScoreModalError(null)
    setEditingScoreMatch(m)
    setScoreTeamA(m.team1Score || 11)
    setScoreTeamB(m.team2Score || 9)
  }

  const handleConfirmMatchScore = async () => {
    if (!editingScoreMatch) return
    const numScoreA = Number(scoreTeamA)
    const numScoreB = Number(scoreTeamB)

    if (isNaN(numScoreA) || isNaN(numScoreB) || numScoreA < 0 || numScoreB < 0) {
      setScoreModalError('Please enter valid non-negative numbers for both scores.')
      return
    }

    if (numScoreA === numScoreB) {
      setScoreModalError('Match score cannot be a tie. A winner must be determined (e.g. 11 - 9).')
      return
    }

    setScoreModalError(null)
    setIsSavingScore(true)

    const winnerName = numScoreA > numScoreB
      ? `Pair #${editingScoreMatch.pairA.pairNumber} (${editingScoreMatch.pairA.player1} & ${editingScoreMatch.pairA.player2})`
      : `Pair #${editingScoreMatch.pairB.pairNumber} (${editingScoreMatch.pairB.player1} & ${editingScoreMatch.pairB.player2})`

    try {
      const res = await completeQueueMatch(editingScoreMatch.id, numScoreA, numScoreB, winnerName, editingScoreMatch)
      if (res.success) {
        setWorkingMatchups((prev) =>
          prev.map((m) =>
            m.id === editingScoreMatch.id || m.matchNumber === editingScoreMatch.matchNumber
              ? { ...m, status: 'completed', team1Score: numScoreA, team2Score: numScoreB, winnerName, completedAt: new Date().toISOString() }
              : m
          )
        )
        setEditingScoreMatch(null)
        setFeedback({
          type: 'success',
          message: `Match #${editingScoreMatch.matchNumber} result confirmed! Final score: ${numScoreA} - ${numScoreB} (${winnerName} won). Dynamic leaderboard and match history updated in Supabase.`,
        })
      } else {
        setScoreModalError(res.message || 'Failed to complete match.')
      }
    } catch (err: any) {
      setScoreModalError(err.message || 'An error occurred while confirming score.')
    } finally {
      setIsSavingScore(false)
    }
  }

  const handleUpdateCourtQuick = async (matchId: string, court: string) => {
    try {
      await updateQueueMatchSchedule(matchId, { court })
      setFeedback({ type: 'success', message: `Match court assigned to "${court}".` })
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to update court.' })
    }
  }

  const handleUpdateStatusQuick = async (matchId: string, status: QueueMatchup['status']) => {
    try {
      await updateQueueMatchSchedule(matchId, { status })
      setFeedback({ type: 'success', message: `Match status updated to "${status}".` })
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to update status.' })
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // TAB 5: MATCH HISTORY STATE & FILTER
  // ─────────────────────────────────────────────────────────────────────────────
  const [historySearchQuery, setHistorySearchQuery] = useState('')

  const filteredHistory = useMemo(() => {
    return opponentHistory.filter((h) => {
      const q = historySearchQuery.toLowerCase().trim()
      if (!q) return true
      return (
        h.winner.toLowerCase().includes(q) ||
        h.teamAPlayers.some((p) => p.toLowerCase().includes(q)) ||
        h.teamBPlayers.some((p) => p.toLowerCase().includes(q)) ||
        h.court.toLowerCase().includes(q)
      )
    })
  }, [opponentHistory, historySearchQuery])

  // ─────────────────────────────────────────────────────────────────────────────
  // TAB 6: DYNAMIC LEADERBOARD FILTER
  // ─────────────────────────────────────────────────────────────────────────────
  const [leaderboardSearchQuery, setLeaderboardSearchQuery] = useState('')

  const filteredLeaderboard = useMemo(() => {
    return leaderboard.filter((p) => {
      const q = leaderboardSearchQuery.toLowerCase().trim()
      return !q || p.name.toLowerCase().includes(q)
    })
  }, [leaderboard, leaderboardSearchQuery])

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
                <span className="text-xs font-semibold text-[#1E5336]">Owner & Admin Matchmaking</span>
              </div>
              <h1 className="mt-1 font-serif text-3xl sm:text-4xl text-[#1E5336]">
                Pickleball Queue & Matchmaking
              </h1>
              <p className="mt-1 text-xs text-[#6B756B]">
                Control player shuffling, random pairing, opponent matchmaking with historical avoidance, live court scheduling, and dynamic leaderboards.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/admin/open-play"
                className="flex items-center gap-1.5 border border-[#1E5336]/30 bg-white px-3.5 py-2 text-xs uppercase tracking-wider font-bold text-[#1E5336] hover:bg-stone-50 transition shadow-2xs"
              >
                <span>Court Availability →</span>
              </Link>
              <Link
                href="/pickleball/tournament/queue"
                className="flex items-center gap-1.5 border border-[#1E5336] bg-[#1E5336] px-3.5 py-2 text-xs uppercase tracking-wider font-bold text-white hover:bg-[#153b26] transition shadow-xs"
              >
                <ExternalLink size={14} />
                <span>User Public Board</span>
              </Link>
            </div>
          </div>

          {/* 6 Core Tabs Navigation */}
          <div className="mt-6 flex flex-wrap gap-2 border-t border-[#222222]/10 pt-4">
            {[
              { id: 'queue', label: '1. Player Queue', count: aiQueuePlayers.length, icon: Users },
              { id: 'shuffle-pairs', label: '2. Shuffle Pairs', count: workingPairs.length, icon: Shuffle },
              { id: 'shuffle-opponents', label: '3. Shuffle Opponents', count: workingMatchups.length, icon: Swords },
              { id: 'match-management', label: '4. Match Management', count: queueMatchups.length, icon: PlayCircle },
              { id: 'match-history', label: '5. Match History', count: opponentHistory.length, icon: Trophy },
              { id: 'leaderboard', label: '6. Leaderboard (Top 1–100)', count: leaderboard.length, icon: Medal },
            ].map(({ id, label, count, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id as TabType)}
                className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold uppercase tracking-wider border rounded-md transition ${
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
            SECTION 1: PLAYER QUEUE
            ========================================================================= */}
        {activeTab === 'queue' && (
          <div className="grid gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FDFBF7] p-4 rounded-xl border border-[#222222]/15 shadow-sm">
                <div>
                  <h2 className="font-serif text-2xl text-[#1E5336]">
                    Registered Player Queue ({aiQueuePlayers.length})
                  </h2>
                  <p className="text-xs text-[#6B756B]">
                    Select players to generate pairs or proceed to the Shuffle Pairs tab.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmResetQueue}
                    disabled={aiQueuePlayers.length === 0}
                    className="border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold uppercase text-rose-700 rounded hover:bg-rose-50 transition flex items-center gap-1 disabled:opacity-40"
                    title="Clear all waiting queue players"
                  >
                    <Trash2 size={13} />
                    <span>Reset / Clear Queue</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (selectedQueuePlayerIds.length === aiQueuePlayers.length) {
                        setSelectedQueuePlayerIds([])
                      } else {
                        setSelectedQueuePlayerIds(aiQueuePlayers.map((p) => p.id))
                      }
                    }}
                    className="border border-[#1E5336] bg-white px-3 py-1.5 text-xs font-bold uppercase text-[#1E5336] rounded hover:bg-[#1E5336] hover:text-white transition"
                  >
                    {selectedQueuePlayerIds.length === aiQueuePlayers.length ? 'Deselect All' : 'Select All'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('shuffle-pairs')}
                    className="bg-[#1E5336] px-4 py-1.5 text-xs font-bold uppercase text-white rounded hover:bg-[#153b26] transition shadow-xs flex items-center gap-1.5"
                  >
                    <Shuffle size={13} />
                    <span>Go to Shuffle Pairs →</span>
                  </button>
                </div>
              </div>

              {/* Search Toolbar */}
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Filter players by name or partner..."
                  value={queueSearchQuery}
                  onChange={(e) => setQueueSearchQuery(e.target.value)}
                  className="w-full rounded-md border border-[#222222]/20 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#1E5336]"
                />
              </div>

              {/* Players Table */}
              <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-4 shadow-sm overflow-x-auto">
                {filteredQueuePlayers.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#6B756B]">
                    No players found in queue. Add players using the form on the right.
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#222222]/10 text-[10px] uppercase tracking-wider font-extrabold text-[#6B756B]">
                      <tr>
                        <th className="py-2.5 px-2 w-8">Sel</th>
                        <th className="py-2.5 px-3">Player Name</th>
                        <th className="py-2.5 px-3">Assigned Pair</th>
                        <th className="py-2.5 px-3 text-center">Wins</th>
                        <th className="py-2.5 px-3 text-center">Losses</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222222]/10 font-medium">
                      {filteredQueuePlayers.map((player) => {
                        const isSelected = selectedQueuePlayerIds.includes(player.id)
                        return (
                          <tr key={player.id} className="hover:bg-black/2 transition">
                            <td className="py-2.5 px-2">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedQueuePlayerIds((prev) => [...prev, player.id])
                                  } else {
                                    setSelectedQueuePlayerIds((prev) => prev.filter((id) => id !== player.id))
                                  }
                                }}
                                className="h-4 w-4 rounded accent-[#1E5336]"
                              />
                            </td>
                            <td className="py-2.5 px-3 font-bold text-[#222222]">
                              <div className="flex items-center gap-2">
                                <span>{player.name}</span>
                                {player.validIdUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setViewingPlayerId({
                                        name: player.name,
                                        idUrl: player.validIdUrl!,
                                        context: 'Queue Player Verified ID',
                                      })
                                    }
                                    className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1 py-0.2 text-[9px] font-bold text-emerald-800 hover:bg-emerald-200"
                                    title="View verified Government ID"
                                  >
                                    <ShieldCheck size={10} /> View ID
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              {player.pairNumber ? (
                                <span className="rounded bg-[#1E5336]/10 px-2 py-0.5 text-[10px] font-bold text-[#1E5336]">
                                  Pair #{player.pairNumber} {player.partnerName ? `(${player.partnerName})` : ''}
                                </span>
                              ) : (
                                <span className="text-[10px] text-gray-400 italic">Unassigned</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => adjustPlayerWins(player.id, -1)}
                                  className="h-5 w-5 rounded bg-gray-200 font-bold hover:bg-gray-300"
                                >
                                  -
                                </button>
                                <span className="w-5 text-emerald-800 font-mono font-bold">{player.wins}</span>
                                <button
                                  type="button"
                                  onClick={() => adjustPlayerWins(player.id, 1)}
                                  className="h-5 w-5 rounded bg-emerald-700 text-white font-bold hover:bg-emerald-800"
                                >
                                  +
                                </button>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => adjustPlayerLosses(player.id, -1)}
                                  className="h-5 w-5 rounded bg-gray-200 font-bold hover:bg-gray-300"
                                >
                                  -
                                </button>
                                <span className="w-5 text-rose-800 font-mono font-bold">{player.losses}</span>
                                <button
                                  type="button"
                                  onClick={() => adjustPlayerLosses(player.id, 1)}
                                  className="h-5 w-5 rounded bg-rose-600 text-white font-bold hover:bg-rose-700"
                                >
                                  +
                                </button>
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`rounded px-2 py-0.5 text-[9px] font-bold uppercase ${
                                  player.status === 'in-match' || player.status === 'playing'
                                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                    : player.status === 'completed'
                                    ? 'bg-stone-200 text-stone-700'
                                    : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                }`}
                              >
                                {player.status || 'waiting'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => removePlayerFromAIQueue(player.id)}
                                className="text-rose-600 hover:text-rose-800 text-[10px] font-bold uppercase"
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Quick Add Player to Queue Form */}
            <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm h-fit">
              <h3 className="font-serif text-xl text-[#1E5336] mb-1">Add Player to Queue</h3>
              <p className="text-xs text-[#6B756B] mb-4">
                Register a new walk-in or phone-in participant into the active rotation.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!queuePlayerName.trim()) return
                  addPlayerToAIQueue(
                    queuePlayerName.trim(),
                    'Pickleball',
                    queuePlayerWins,
                    queuePlayerLosses,
                    undefined,
                    queueFixedPartner.trim() || undefined
                  )
                  setQueuePlayerName('')
                  setQueuePlayerWins(0)
                  setQueuePlayerLosses(0)
                  setQueueFixedPartner('')
                  setFeedback({ type: 'success', message: 'Player added to queue successfully!' })
                }}
                className="space-y-4 text-xs"
              >
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Player Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Maria Santos"
                    value={queuePlayerName}
                    onChange={(e) => setQueuePlayerName(e.target.value)}
                    className="w-full rounded border border-[#222222]/20 p-2.5 bg-white outline-none focus:border-[#1E5336]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold uppercase text-[#6B756B] mb-1">Initial Wins</label>
                    <input
                      type="number"
                      min="0"
                      value={queuePlayerWins}
                      onChange={(e) => setQueuePlayerWins(parseInt(e.target.value) || 0)}
                      className="w-full rounded border border-[#222222]/20 p-2.5 bg-white outline-none focus:border-[#1E5336]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold uppercase text-[#6B756B] mb-1">Initial Losses</label>
                    <input
                      type="number"
                      min="0"
                      value={queuePlayerLosses}
                      onChange={(e) => setQueuePlayerLosses(parseInt(e.target.value) || 0)}
                      className="w-full rounded border border-[#222222]/20 p-2.5 bg-white outline-none focus:border-[#1E5336]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">
                    Preferred Partner (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Partner name if pre-paired"
                    value={queueFixedPartner}
                    onChange={(e) => setQueueFixedPartner(e.target.value)}
                    className="w-full rounded border border-[#222222]/20 p-2.5 bg-white outline-none focus:border-[#1E5336]"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full rounded bg-[#1E5336] py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#153b26] transition shadow-xs"
                >
                  + Add Player to Queue
                </button>
              </form>
            </div>
          </div>
        )}

        {/* =========================================================================
            SECTION 2: SHUFFLE PAIRS
            ========================================================================= */}
        {activeTab === 'shuffle-pairs' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#E1A728]">
                  Automated Random Pairing
                </span>
                <h2 className="font-serif text-2xl text-[#1E5336]">
                  Shuffle Pairs & Team Assignments
                </h2>
                <p className="text-xs text-[#6B756B]">
                  Randomly pairs available queue players. Each player is assigned to exactly one pair. Odd players are placed on the waiting list.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExecuteShufflePairs}
                  disabled={isLoading}
                  className="flex items-center gap-1.5 rounded bg-[#E1A728] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-black hover:bg-[#c99522] transition shadow-xs disabled:opacity-50"
                >
                  <Shuffle size={14} />
                  <span>Shuffle Pairs</span>
                </button>

                <button
                  type="button"
                  onClick={handleConfirmSavePairs}
                  disabled={isLoading || workingPairs.length === 0}
                  className="flex items-center gap-1.5 rounded bg-[#1E5336] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#153b26] transition shadow-xs disabled:opacity-50"
                >
                  <Save size={14} />
                  <span>Save Pairs to Supabase</span>
                </button>
              </div>
            </div>

            {/* Odd player waiting list alert */}
            {waitingListPlayer && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs flex items-center justify-between shadow-2xs">
                <div className="flex items-center gap-2.5 text-amber-900">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-200 font-bold">
                    ⏳
                  </span>
                  <div>
                    <span className="font-bold">Odd Player on Waiting List: </span>
                    <strong className="underline text-amber-950">{waitingListPlayer}</strong> will sit out this rotation or pair with the next joiner.
                  </div>
                </div>
                <span className="rounded bg-amber-200 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                  Waiting Next Turn
                </span>
              </div>
            )}

            {/* Generated Pairs Cards & Table */}
            {workingPairs.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-[#222222]/20 bg-[#FDFBF7] p-12 text-center text-[#6B756B]">
                <Shuffle size={36} className="mx-auto text-[#E1A728] mb-2" />
                <h3 className="font-serif text-lg font-bold text-[#1E5336]">No Pairs Generated Yet</h3>
                <p className="text-xs mt-1">
                  Click the <strong>Shuffle Pairs</strong> button above to automatically create balanced pairs from your queue players.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {workingPairs.map((pair, idx) => (
                  <div
                    key={pair.id || idx}
                    className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-4 shadow-sm space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-[#222222]/10 pb-2">
                      <span className="rounded bg-[#1E5336] px-2.5 py-0.5 text-xs font-black uppercase text-white">
                        Pair #{pair.pairNumber}
                      </span>
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-[9px] font-bold uppercase text-emerald-800">
                        {pair.status}
                      </span>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div>
                        <label className="text-[10px] uppercase font-bold text-[#6B756B]">Player 1</label>
                        <input
                          type="text"
                          value={pair.player1}
                          onChange={(e) => handleUpdatePairPlayer(pair.id, 'player1', e.target.value)}
                          className="w-full rounded border border-[#222222]/15 bg-white p-2 text-xs font-bold outline-none focus:border-[#1E5336]"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] uppercase font-bold text-[#6B756B]">Player 2</label>
                        <input
                          type="text"
                          value={pair.player2}
                          onChange={(e) => handleUpdatePairPlayer(pair.id, 'player2', e.target.value)}
                          className="w-full rounded border border-[#222222]/15 bg-white p-2 text-xs font-bold outline-none focus:border-[#1E5336]"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] uppercase font-bold text-[#6B756B]">Assigned Court</label>
                        <select
                          value={pair.court || 'Court 1'}
                          onChange={(e) => handleUpdatePairCourt(pair.id, e.target.value)}
                          className="w-full rounded border border-[#222222]/15 bg-white p-2 text-xs font-semibold outline-none focus:border-[#1E5336]"
                        >
                          <option value="Court 1">Court 1</option>
                          <option value="Court 2">Court 2</option>
                          <option value="Court 3">Court 3</option>
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            SECTION 3: SHUFFLE OPPONENTS (MATCHMAKING)
            ========================================================================= */}
        {activeTab === 'shuffle-opponents' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#E1A728]">
                  Intelligent Opponent Matching
                </span>
                <h2 className="font-serif text-2xl text-[#1E5336]">
                  Shuffle Opponents & Match Schedule
                </h2>
                <p className="text-xs text-[#6B756B]">
                  Evaluates match history to strictly avoid repeating past opponents and generate balanced court matchups.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExecuteShuffleOpponents}
                  disabled={isLoading}
                  className="flex items-center gap-1.5 rounded bg-[#E1A728] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-black hover:bg-[#c99522] transition shadow-xs disabled:opacity-50"
                >
                  <Swords size={14} />
                  <span>Shuffle Opponents</span>
                </button>

                <button
                  type="button"
                  onClick={handleConfirmSaveMatchups}
                  disabled={isLoading || workingMatchups.length === 0}
                  className="flex items-center gap-1.5 rounded bg-[#1E5336] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#153b26] transition shadow-xs disabled:opacity-50"
                >
                  <Save size={14} />
                  <span>Save Matchups to Supabase</span>
                </button>
              </div>
            </div>

            {/* Bye Team Alert */}
            {byeTeamNotice && (
              <div className="rounded-xl border border-blue-300 bg-blue-50 p-4 text-xs flex items-center justify-between shadow-2xs">
                <div className="flex items-center gap-2.5 text-blue-900">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-200 font-bold">
                    ☕
                  </span>
                  <div>
                    <span className="font-bold">Bye Rotation: </span>
                    <strong className="underline text-blue-950">{byeTeamNotice}</strong> has a bye this round and will be prioritized in the next shuffle.
                  </div>
                </div>
                <span className="rounded bg-blue-200 px-2 py-0.5 text-[10px] font-bold uppercase text-blue-900">
                  Bye Round
                </span>
              </div>
            )}

            {/* Matchups Table */}
            {workingMatchups.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-[#222222]/20 bg-[#FDFBF7] p-12 text-center text-[#6B756B]">
                <Swords size={36} className="mx-auto text-[#E1A728] mb-2" />
                <h3 className="font-serif text-lg font-bold text-[#1E5336]">No Matchups Scheduled Yet</h3>
                <p className="text-xs mt-1">
                  Click <strong>Shuffle Opponents</strong> to generate court matchups from current active pairs without repeating previous opponents.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#222222]/10 text-[10px] uppercase tracking-wider font-extrabold text-[#6B756B]">
                    <tr>
                      <th className="py-3 px-3">Match</th>
                      <th className="py-3 px-4">Team A</th>
                      <th className="py-3 px-2 text-center text-gray-400">vs</th>
                      <th className="py-3 px-4">Team B</th>
                      <th className="py-3 px-3">Court</th>
                      <th className="py-3 px-3">Scheduled Time</th>
                      <th className="py-3 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222222]/10 font-medium">
                    {workingMatchups.map((match) => (
                      <tr key={match.id} className="hover:bg-black/2 transition">
                        <td className="py-3 px-3">
                          <span className="rounded bg-[#1E5336] px-2 py-1 text-xs font-black text-white">
                            Match #{match.matchNumber}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#1E5336]">Pair #{match.pairA.pairNumber}</div>
                          <div className="text-[11px] text-[#222222]">
                            {match.pairA.player1} & {match.pairA.player2}
                          </div>
                        </td>
                        <td className="py-3 px-2 text-center font-extrabold text-[#E1A728]">
                          VS
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#1E5336]">Pair #{match.pairB.pairNumber}</div>
                          <div className="text-[11px] text-[#222222]">
                            {match.pairB.player1} & {match.pairB.player2}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-semibold text-[#1E5336]">
                          {match.court}
                        </td>
                        <td className="py-3 px-3 text-[#6B756B]">
                          {match.time}
                        </td>
                        <td className="py-3 px-3">
                          <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-900">
                            {match.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            SECTION 4: MATCH MANAGEMENT & LIVE SCORING
            ========================================================================= */}
        {activeTab === 'match-management' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#E1A728]">
                  Court Operations & Scoring
                </span>
                <h2 className="font-serif text-2xl text-[#1E5336]">
                  Match Management & Live Score Entry
                </h2>
                <p className="text-xs text-[#6B756B]">
                  Assign court schedules, record match results, and declare winners. Scores permanently update the dynamic leaderboard.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={matchStatusFilter}
                  onChange={(e) => setMatchStatusFilter(e.target.value)}
                  className="rounded border border-[#222222]/20 bg-white px-3 py-2 text-xs font-bold text-[#1E5336] outline-none"
                >
                  <option value="all">All Match Statuses</option>
                  <option value="ready">Ready</option>
                  <option value="ongoing">Ongoing</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            {/* Match Cards Grid */}
            {filteredMatchups.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-[#222222]/20 bg-[#FDFBF7] p-12 text-center text-[#6B756B]">
                <PlayCircle size={36} className="mx-auto text-[#E1A728] mb-2" />
                <h3 className="font-serif text-lg font-bold text-[#1E5336]">No Matches Scheduled</h3>
                <p className="text-xs mt-1">
                  Generate matchups in the <strong>Shuffle Opponents</strong> tab to populate the match manager.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredMatchups.map((match) => {
                  const isCompleted = match.status === 'completed'
                  const isOngoing = match.status === 'ongoing'

                  return (
                    <div
                      key={match.id}
                      className={`rounded-xl border p-5 shadow-sm space-y-4 bg-white ${
                        isCompleted
                          ? 'border-emerald-300 bg-emerald-50/20'
                          : isOngoing
                          ? 'border-[#E1A728] ring-2 ring-[#E1A728]/10'
                          : 'border-[#222222]/15'
                      }`}
                    >
                      {/* Top Header */}
                      <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
                        <span className="rounded bg-[#1E5336] px-2.5 py-0.5 text-xs font-black uppercase text-white">
                          Match #{match.matchNumber}
                        </span>
                        <div className="flex items-center gap-1.5 text-xs">
                          <select
                            value={match.court}
                            onChange={(e) => handleUpdateCourtQuick(match.id, e.target.value)}
                            className="rounded border border-[#222222]/20 bg-white px-2 py-0.5 text-[11px] font-bold text-[#1E5336] outline-none cursor-pointer"
                            title="Assign Court"
                          >
                            <option value="Court 1">Court 1</option>
                            <option value="Court 2">Court 2</option>
                            <option value="Court 3">Court 3</option>
                          </select>
                          <span className="text-gray-400">·</span>
                          <span className="text-[#6B756B]">{match.time}</span>
                        </div>
                      </div>

                      {/* Opponents Display */}
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between rounded border border-[#222222]/10 bg-[#FDFBF7] p-2.5">
                          <div>
                            <span className="rounded bg-[#1E5336]/10 px-1.5 py-0.2 text-[9px] font-bold text-[#1E5336] block w-fit mb-0.5">
                              Pair #{match.pairA.pairNumber}
                            </span>
                            <span className="font-bold text-[#222222]">
                              {match.pairA.player1} & {match.pairA.player2}
                            </span>
                          </div>
                          <span className="font-mono text-lg font-extrabold text-[#1E5336]">
                            {match.team1Score || 0}
                          </span>
                        </div>

                        <div className="flex items-center justify-between rounded border border-[#222222]/10 bg-[#FDFBF7] p-2.5">
                          <div>
                            <span className="rounded bg-[#E1A728]/20 px-1.5 py-0.2 text-[9px] font-bold text-[#966b0a] block w-fit mb-0.5">
                              Pair #{match.pairB.pairNumber}
                            </span>
                            <span className="font-bold text-[#222222]">
                              {match.pairB.player1} & {match.pairB.player2}
                            </span>
                          </div>
                          <span className="font-mono text-lg font-extrabold text-[#1E5336]">
                            {match.team2Score || 0}
                          </span>
                        </div>
                      </div>

                      {/* Winner Banner if completed */}
                      {isCompleted && match.winnerName && (
                        <div className="rounded bg-emerald-100 p-2 text-center text-xs font-bold text-emerald-900">
                          🏆 Winner: {match.winnerName}
                        </div>
                      )}

                      {/* Actions */}
                      <div className="pt-2 border-t border-[#222222]/10 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {!isCompleted && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleUpdateStatusQuick(match.id, 'ongoing')}
                                className="rounded bg-amber-500 px-2.5 py-1 text-[10px] font-bold uppercase text-white hover:bg-amber-600 transition"
                              >
                                Set Ongoing
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenScoreModal(match)}
                                className="flex items-center gap-1 rounded bg-[#1E5336] px-3 py-1 text-[10px] font-bold uppercase text-white hover:bg-[#153b26] transition shadow-2xs"
                              >
                                <Trophy size={11} />
                                <span>Enter Scores</span>
                              </button>
                            </>
                          )}
                          {isCompleted && (
                            <button
                              type="button"
                              onClick={() => handleOpenScoreModal(match)}
                              className="flex items-center gap-1 rounded border border-[#1E5336] px-2.5 py-1 text-[10px] font-bold uppercase text-[#1E5336] hover:bg-[#1E5336] hover:text-white transition"
                            >
                              <Edit size={11} />
                              <span>Edit Scores</span>
                            </button>
                          )}
                        </div>

                        <select
                          value={match.status}
                          onChange={(e) => handleUpdateStatusQuick(match.id, e.target.value as QueueMatchup['status'])}
                          className={`rounded px-2 py-0.5 text-[9px] font-bold uppercase outline-none border cursor-pointer ${
                            isCompleted
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : isOngoing
                              ? 'bg-amber-100 text-amber-900 border-amber-300'
                              : 'bg-stone-100 text-stone-700 border-stone-300'
                          }`}
                          title="Change match status"
                        >
                          <option value="waiting">waiting</option>
                          <option value="ready">ready</option>
                          <option value="ongoing">ongoing</option>
                          <option value="completed">completed</option>
                          <option value="cancelled">cancelled</option>
                        </select>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            SECTION 5: MATCH HISTORY
            ========================================================================= */}
        {activeTab === 'match-history' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#E1A728]">
                  Verified Opponent Records
                </span>
                <h2 className="font-serif text-2xl text-[#1E5336]">
                  Opponent History & Verified Results ({opponentHistory.length})
                </h2>
                <p className="text-xs text-[#6B756B]">
                  Records all completed matches to prevent repetitive matchups during opponent shuffling.
                </p>
              </div>

              <div className="w-full sm:w-64">
                <input
                  type="text"
                  placeholder="Search player, winner, court..."
                  value={historySearchQuery}
                  onChange={(e) => setHistorySearchQuery(e.target.value)}
                  className="w-full rounded border border-[#222222]/20 bg-white px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                />
              </div>
            </div>

            {filteredHistory.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-[#222222]/20 bg-[#FDFBF7] p-12 text-center text-[#6B756B]">
                <Trophy size={36} className="mx-auto text-[#E1A728] mb-2" />
                <h3 className="font-serif text-lg font-bold text-[#1E5336]">No Opponent History Yet</h3>
                <p className="text-xs mt-1">
                  Completed match records will appear here automatically when match scores are entered.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#222222]/10 text-[10px] uppercase tracking-wider font-extrabold text-[#6B756B]">
                    <tr>
                      <th className="py-3 px-3">Date & Time</th>
                      <th className="py-3 px-4">Court</th>
                      <th className="py-3 px-4">Team A Roster</th>
                      <th className="py-3 px-3 text-center">Score</th>
                      <th className="py-3 px-4">Team B Roster</th>
                      <th className="py-3 px-4">Winner</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222222]/10 font-medium">
                    {filteredHistory.map((rec) => (
                      <tr key={rec.id} className="hover:bg-black/2 transition">
                        <td className="py-3 px-3 text-[#6B756B]">
                          <div>{rec.date}</div>
                          <div className="text-[10px] text-gray-400">{rec.time}</div>
                        </td>
                        <td className="py-3 px-4 font-bold text-[#1E5336]">{rec.court}</td>
                        <td className="py-3 px-4">
                          <span className="font-semibold text-[#222222]">{rec.teamAPlayers.join(' & ')}</span>
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-extrabold text-[#1E5336]">
                          {rec.scoreA} - {rec.scoreB}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-semibold text-[#222222]">{rec.teamBPlayers.join(' & ')}</span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                            🏆 {rec.winner}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            SECTION 6: DYNAMIC LEADERBOARD (TOP 1 TO 100)
            ========================================================================= */}
        {activeTab === 'leaderboard' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#E1A728]">
                  Official Queue Standings
                </span>
                <h2 className="font-serif text-2xl text-[#1E5336]">
                  Dynamic Leaderboard (Top 1 to {leaderboard.length || 0})
                </h2>
                <p className="text-xs text-[#6B756B]">
                  Ranked by: 1. Points (+12W / +4L) · 2. Wins · 3. Win % · 4. Head-to-head tiebreaker. Dynamically adapts to eligible player count.
                </p>
              </div>

              <div className="w-full sm:w-64">
                <input
                  type="text"
                  placeholder="Search player name..."
                  value={leaderboardSearchQuery}
                  onChange={(e) => setLeaderboardSearchQuery(e.target.value)}
                  className="w-full rounded border border-[#222222]/20 bg-white px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                />
              </div>
            </div>

            {/* Top 3 Podium Highlights */}
            {leaderboard.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-3">
                {leaderboard[0] && (
                  <div className="rounded-xl border-2 border-[#E1A728] bg-linear-to-b from-amber-50 to-white p-5 shadow-sm relative overflow-hidden">
                    <div className="absolute right-3 top-3 text-3xl">👑</div>
                    <span className="rounded bg-[#E1A728] px-2.5 py-0.5 text-[10px] font-black uppercase text-black">
                      #1 Gold Champion
                    </span>
                    <h3 className="font-serif text-2xl font-bold text-[#1E5336] mt-2">{leaderboard[0].name}</h3>
                    <div className="mt-3 flex items-center justify-between text-xs border-t border-[#E1A728]/30 pt-2 font-mono">
                      <span>{leaderboard[0].wins}W - {leaderboard[0].losses}L ({leaderboard[0].winRate}%)</span>
                      <strong className="text-lg text-[#1E5336]">{leaderboard[0].points} pts</strong>
                    </div>
                  </div>
                )}

                {leaderboard[1] && (
                  <div className="rounded-xl border border-slate-300 bg-linear-to-b from-slate-50 to-white p-5 shadow-sm relative">
                    <span className="rounded bg-slate-200 px-2.5 py-0.5 text-[10px] font-black uppercase text-slate-800">
                      #2 Silver
                    </span>
                    <h3 className="font-serif text-2xl font-bold text-slate-800 mt-2">{leaderboard[1].name}</h3>
                    <div className="mt-3 flex items-center justify-between text-xs border-t border-slate-200 pt-2 font-mono">
                      <span>{leaderboard[1].wins}W - {leaderboard[1].losses}L ({leaderboard[1].winRate}%)</span>
                      <strong className="text-lg text-[#1E5336]">{leaderboard[1].points} pts</strong>
                    </div>
                  </div>
                )}

                {leaderboard[2] && (
                  <div className="rounded-xl border border-amber-600/30 bg-linear-to-b from-orange-50 to-white p-5 shadow-sm relative">
                    <span className="rounded bg-amber-700/20 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-900">
                      #3 Bronze
                    </span>
                    <h3 className="font-serif text-2xl font-bold text-amber-950 mt-2">{leaderboard[2].name}</h3>
                    <div className="mt-3 flex items-center justify-between text-xs border-t border-amber-200 pt-2 font-mono">
                      <span>{leaderboard[2].wins}W - {leaderboard[2].losses}L ({leaderboard[2].winRate}%)</span>
                      <strong className="text-lg text-[#1E5336]">{leaderboard[2].points} pts</strong>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Complete Leaderboard Table */}
            {filteredLeaderboard.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-[#222222]/20 bg-[#FDFBF7] p-12 text-center text-[#6B756B]">
                <Medal size={36} className="mx-auto text-[#E1A728] mb-2" />
                <h3 className="font-serif text-lg font-bold text-[#1E5336]">No Players Ranked</h3>
                <p className="text-xs mt-1">
                  Add players to the queue and complete matches to establish rankings.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#222222]/10 text-[10px] uppercase tracking-wider font-extrabold text-[#6B756B]">
                    <tr>
                      <th className="py-3 px-3 w-16">Rank</th>
                      <th className="py-3 px-4">Player Name</th>
                      <th className="py-3 px-3 text-center">Matches</th>
                      <th className="py-3 px-3 text-center">Wins</th>
                      <th className="py-3 px-3 text-center">Losses</th>
                      <th className="py-3 px-3 text-center">Win Rate</th>
                      <th className="py-3 px-4 text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222222]/10 font-medium">
                    {filteredLeaderboard.map((player) => (
                      <tr
                        key={player.id}
                        className={`hover:bg-black/2 transition ${
                          player.rank === 1
                            ? 'bg-amber-50/50 font-bold'
                            : player.rank <= 3
                            ? 'bg-stone-50/50'
                            : ''
                        }`}
                      >
                        <td className="py-3 px-3">
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-black ${
                              player.rank === 1
                                ? 'bg-[#E1A728] text-black shadow-xs'
                                : player.rank === 2
                                ? 'bg-slate-300 text-slate-900'
                                : player.rank === 3
                                ? 'bg-amber-700/30 text-amber-950'
                                : 'bg-gray-100 text-gray-700'
                            }`}
                          >
                            {player.rank}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-bold text-[#222222]">
                          <div className="flex items-center gap-1.5">
                            <span>{player.name}</span>
                            {player.rank === 1 && <span className="text-[#E1A728] text-sm">👑</span>}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center text-[#6B756B]">{player.matches}</td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-emerald-800">{player.wins}</td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-rose-800">{player.losses}</td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-[#1E5336]">{player.winRate}%</td>
                        <td className="py-3 px-4 text-right font-mono text-base font-black text-[#1E5336]">
                          {player.points} pts
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Enter / Edit Score Modal */}
      {editingScoreMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase text-[#E1A728]">Record Score</span>
                <h3 className="font-serif text-xl text-[#1E5336]">
                  Match #{editingScoreMatch.matchNumber} ({editingScoreMatch.court})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingScoreMatch(null)}
                className="font-bold text-gray-500 hover:text-black"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {scoreModalError && (
                <div className="rounded bg-rose-50 p-2.5 text-xs text-rose-800 border border-rose-200">
                  {scoreModalError}
                </div>
              )}

              {editingScoreMatch.status === 'completed' && (
                <div className="rounded bg-amber-50 p-2.5 text-xs text-amber-900 border border-amber-200">
                  <strong>Editing Completed Match:</strong> Previous score was {editingScoreMatch.team1Score} - {editingScoreMatch.team2Score}. Updating will recalculate player statistics, wins/losses, and dynamic leaderboard standings in Supabase.
                </div>
              )}

              {/* Team A */}
              <div className="rounded-lg border border-[#222222]/15 bg-white p-3 space-y-1">
                <span className="text-[10px] font-bold uppercase text-[#1E5336]">
                  Team A (Pair #{editingScoreMatch.pairA.pairNumber})
                </span>
                <p className="font-bold text-sm text-[#222222]">
                  {editingScoreMatch.pairA.player1} & {editingScoreMatch.pairA.player2}
                </p>
                <div className="pt-2">
                  <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">Final Score</label>
                  <input
                    type="number"
                    min="0"
                    value={scoreTeamA}
                    onChange={(e) => setScoreTeamA(parseInt(e.target.value) || 0)}
                    className="w-full rounded border border-[#222222]/20 p-2 font-mono text-lg font-bold outline-none focus:border-[#1E5336]"
                  />
                </div>
              </div>

              {/* Team B */}
              <div className="rounded-lg border border-[#222222]/15 bg-white p-3 space-y-1">
                <span className="text-[10px] font-bold uppercase text-[#E1A728]">
                  Team B (Pair #{editingScoreMatch.pairB.pairNumber})
                </span>
                <p className="font-bold text-sm text-[#222222]">
                  {editingScoreMatch.pairB.player1} & {editingScoreMatch.pairB.player2}
                </p>
                <div className="pt-2">
                  <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">Final Score</label>
                  <input
                    type="number"
                    min="0"
                    value={scoreTeamB}
                    onChange={(e) => setScoreTeamB(parseInt(e.target.value) || 0)}
                    className="w-full rounded border border-[#222222]/20 p-2 font-mono text-lg font-bold outline-none focus:border-[#1E5336]"
                  />
                </div>
              </div>

              {/* Points Rules Reminder */}
              <div className="rounded bg-emerald-50 p-3 text-[11px] text-emerald-900 border border-emerald-200">
                <strong>Scoring Points Engine:</strong> +12 points awarded to the winning pair players, +4 points awarded to the losing pair players. Leaderboard and player statistics update automatically in Supabase.
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSavingScore}
                  onClick={() => setEditingScoreMatch(null)}
                  className="rounded border border-[#222222]/20 px-4 py-2 font-bold uppercase text-[#6B756B] hover:bg-black/5 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSavingScore}
                  onClick={handleConfirmMatchScore}
                  className="flex items-center gap-1.5 rounded bg-[#1E5336] px-5 py-2 font-bold uppercase text-white hover:bg-[#153b26] disabled:opacity-50"
                >
                  {isSavingScore && <Loader2 size={13} className="animate-spin" />}
                  <span>{isSavingScore ? 'Saving Score…' : 'Confirm Final Score'}</span>
                </button>
              </div>
            </div>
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
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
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
