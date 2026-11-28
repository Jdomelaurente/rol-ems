'use client'

import React, { useState, useMemo } from 'react'
import Link from 'next/link'
import Navbar from '@/components/layout/Navbar'
import TournamentTabs from '@/components/tournament/TournamentTabs'
import { usePickleball } from '@/context/PickleballContext'
import { AIQueuePlayer } from '@/lib/data'
import {
  Users,
  Clock,
  Search,
  ShieldCheck,
  Flame,
  Swords,
  CheckCircle2,
  ExternalLink,
  Info,
  Trophy,
  Medal,
  Calendar,
  Layers,
  Sparkles,
} from 'lucide-react'

type PublicViewTab = 'queue' | 'pairs' | 'matchups' | 'history' | 'leaderboard'

export default function PickleQueuePage() {
  const {
    aiQueuePlayers = [],
    queuePairs = [],
    queueMatchups = [],
    opponentHistory = [],
    leaderboard = [],
  } = usePickleball()

  const [activeViewTab, setActiveViewTab] = useState<PublicViewTab>('queue')
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'waiting' | 'playing' | 'completed'>('all')

  // Filtered Queue
  const filteredPlayers = useMemo(() => {
    return aiQueuePlayers.filter((p) => {
      const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase())
      const pStatus = p.status || 'waiting'
      const matchesStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'waiting'
            ? pStatus === 'waiting' || pStatus === 'in-match'
            : pStatus === statusFilter
      return matchesSearch && matchesStatus
    })
  }, [aiQueuePlayers, searchTerm, statusFilter])

  // Next Scheduled to Play (On Deck Spotlight)
  const nextPlayers = useMemo(() => {
    const waitingList = aiQueuePlayers.filter((p) => (p.status || 'waiting') === 'waiting')
    const pairsGroup = new Map<number, AIQueuePlayer[]>()
    waitingList.forEach((p) => {
      if (p.pairNumber) {
        const arr = pairsGroup.get(p.pairNumber) || []
        arr.push(p)
        pairsGroup.set(p.pairNumber, arr)
      }
    })

    if (pairsGroup.size >= 2) {
      const keys = Array.from(pairsGroup.keys()).sort((a, b) => a - b)
      const p1 = pairsGroup.get(keys[0]) || []
      const p2 = pairsGroup.get(keys[1]) || []
      return [...p1, ...p2]
    }
    return waitingList.slice(0, 4)
  }, [aiQueuePlayers])

  const waitingCount = aiQueuePlayers.filter((p) => (p.status || 'waiting') === 'waiting').length
  const playingCount = aiQueuePlayers.filter((p) => p.status === 'playing' || p.status === 'in-match').length
  const completedCount = aiQueuePlayers.filter((p) => p.status === 'completed').length

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pt-[64px] pb-16">
      <Navbar />

      {/* Header Banner */}
      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-6 py-8">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] font-bold text-[#E1A728]">
                Live Rotational Order of Play
              </p>
              <h1 className="mt-1 font-serif text-4xl text-[#1E5336] sm:text-5xl">
                Pickle Queue Board
              </h1>
              <p className="mt-1.5 text-xs text-[#6B756B] max-w-2xl">
                Display-only queue board tracking active rotation positions, paired partners, court assignments, and live match status.
              </p>
            </div>

            {/* Quick Stats Pill */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-amber-500/30 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900">
                {waitingCount} Waiting
              </span>
              <span className="rounded-md border border-emerald-500/30 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900">
                {playingCount} Playing
              </span>
              <span className="rounded-md border border-slate-400/30 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-800">
                {completedCount} Completed
              </span>
            </div>
          </div>

          {/* Public Queue Sections Tab Switcher */}
          <div className="mt-6 flex flex-wrap gap-2 border-t border-[#222222]/10 pt-4">
            {[
              { id: 'queue', label: 'Queue Roster', count: aiQueuePlayers.length, icon: Users },
              { id: 'pairs', label: 'Active Pairs', count: queuePairs.length, icon: Layers },
              { id: 'matchups', label: 'Match Schedule & Opponents', count: queueMatchups.length, icon: Swords },
              { id: 'history', label: 'Match Results & History', count: opponentHistory.length, icon: Trophy },
              { id: 'leaderboard', label: 'Leaderboard (Top 1–100)', count: leaderboard.length, icon: Medal },
            ].map(({ id, label, count, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveViewTab(id as PublicViewTab)}
                className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold uppercase tracking-wider border rounded-md transition ${activeViewTab === id
                  ? 'bg-[#1E5336] text-white border-[#1E5336] shadow-xs'
                  : 'bg-white text-[#1E5336] border-[#1E5336]/25 hover:border-[#1E5336] hover:bg-stone-50'
                  }`}
              >
                <Icon size={14} />
                <span>{label}</span>
                {count !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${activeViewTab === id ? 'bg-white/20 text-white' : 'bg-[#1E5336]/10 text-[#1E5336]'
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

      {/* Shared Tournament Navigation Submenu Tabs */}
      <TournamentTabs currentTab="queue" />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-8">
        {/* Admin Authority Notice */}
        <div className="rounded-xl border border-[#1E5336]/20 bg-linear-to-r from-emerald-50 to-[#FDFBF7] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs">
          <div className="flex items-center gap-2.5 text-[#1E5336]">
            <Info size={18} className="shrink-0 text-[#1E5336]" />
            <p className="font-medium text-[#222222]">
              <strong className="text-[#1E5336]">Admin-Managed Queue:</strong> Player rotations, pair generation, and match scores are officially managed by Court Staff via the Admin Dashboard.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/pickleball/open-play"
              className="text-[11px] font-bold text-[#1E5336] hover:underline"
            >
              Join Open Play →
            </Link>
            <span className="text-gray-300">|</span>
            <Link
              href="/pickleball/booking"
              className="text-[11px] font-bold text-[#6B756B] hover:text-[#1E5336] hover:underline"
            >
              Book a Court
            </Link>
          </div>
        </div>

        {/* =========================================================================
            TAB 1: QUEUE ROSTER & ON DECK SPOTLIGHT
            ========================================================================= */}
        {activeViewTab === 'queue' && (
          <div className="space-y-8">
            {/* ON DECK SPOTLIGHT */}
            {nextPlayers.length > 0 && (
              <div className="rounded-xl border-2 border-[#E1A728] bg-linear-to-r from-[#FDFBF7] to-[#F7F3E9] p-5 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E1A728]/30 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-3 w-3 rounded-full bg-[#E1A728] animate-ping" />
                    <span className="text-xs uppercase tracking-[0.18em] font-black text-[#1E5336]">
                      On Deck · Next Up for Court Call
                    </span>
                  </div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#6B756B]">
                    Assigned by Tournament Administration
                  </span>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {nextPlayers.map((player, idx) => (
                    <div
                      key={player.id}
                      className="flex items-center gap-3 rounded-lg border border-[#E1A728]/40 bg-white p-3 shadow-xs"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1E5336] text-sm font-black text-[#FDFBF7]">
                        #{idx + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[#222222]">{player.name}</p>
                        <p className="text-[10px] text-[#6B756B]">
                          {player.pairNumber ? `Pair #${player.pairNumber}` : 'Unpaired'} · {player.points || 0} pts
                        </p>
                      </div>
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800 shrink-0">
                        Next Up
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SEARCH & STATUS FILTER TOOLBAR */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#222222]/10 bg-[#FDFBF7] p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1E5336]">
                <Clock size={16} />
                <span>Active Queue Roster ({aiQueuePlayers.length} Total Players)</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6B756B]" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Find your name in queue..."
                    className="rounded-md border border-[#222222]/20 bg-white py-1.5 pl-8 pr-3 text-xs outline-none focus:border-[#1E5336]"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="rounded-md border border-[#222222]/20 bg-white px-3 py-1.5 text-xs font-semibold outline-none focus:border-[#1E5336]"
                >
                  <option value="all">All Statuses ({aiQueuePlayers.length})</option>
                  <option value="waiting">Waiting ({waitingCount})</option>
                  <option value="playing">Playing ({playingCount})</option>
                  <option value="completed">Completed ({completedCount})</option>
                </select>
              </div>
            </div>

            {/* DISPLAY-ONLY QUEUE TABLE */}
            <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 sm:p-6 shadow-sm overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3 mb-4">
                <h2 className="font-serif text-2xl text-[#1E5336]">
                  Order of Play ({filteredPlayers.length})
                </h2>
                <span className="text-[11px] text-[#6B756B]">
                  Display-only live queue
                </span>
              </div>

              {filteredPlayers.length === 0 ? (
                <div className="py-16 text-center text-[#6B756B]">
                  <Users size={36} className="mx-auto text-[#E1A728] mb-2" />
                  <p className="text-sm font-bold">No players found matching your search.</p>
                  <p className="text-xs text-[#6B756B] mt-1">
                    Join a session via Drop-In Open Play to enter the rotation queue.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#222222]/15 text-[10px] uppercase tracking-wider font-black text-[#6B756B]">
                        <th className="py-3 px-2 w-14 text-center">Queue #</th>
                        <th className="py-3 px-3">Player Name</th>
                        <th className="py-3 px-3">Team / Pair Assignment</th>
                        <th className="py-3 px-3 text-center">Skill & Record</th>
                        <th className="py-3 px-3 text-right">Queue Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222222]/10 font-medium">
                      {filteredPlayers.map((player) => {
                        const originalIdx = aiQueuePlayers.findIndex((p) => p.id === player.id)
                        const status = player.status || 'waiting'

                        return (
                          <tr
                            key={player.id}
                            className={`transition hover:bg-black/2 ${originalIdx < 4 && status === 'waiting' ? 'bg-amber-50/40' : ''
                              }`}
                          >
                            <td className="py-3 px-2 text-center">
                              <span
                                className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-black ${originalIdx < 2
                                  ? 'bg-[#E1A728] text-[#1E5336]'
                                  : originalIdx < 4
                                    ? 'bg-[#1E5336] text-[#FDFBF7]'
                                    : 'bg-[#222222]/10 text-[#6B756B]'
                                  }`}
                              >
                                {originalIdx + 1}
                              </span>
                            </td>

                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2.5">
                                <span className="font-bold text-[#222222]">{player.name}</span>
                                {player.validIdUrl && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">
                                    <ShieldCheck size={10} /> ID Verified
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-3 px-3">
                              {player.pairNumber ? (
                                <span className="inline-flex items-center gap-1 rounded bg-[#1E5336]/10 px-2 py-0.5 text-xs font-bold text-[#1E5336]">
                                  Pair #{player.pairNumber} {player.partnerName ? `(${player.partnerName})` : ''}
                                </span>
                              ) : (
                                <span className="text-gray-400 text-xs">Unpaired</span>
                              )}
                            </td>

                            <td className="py-3 px-3 text-center">
                              <div className="font-mono text-xs">
                                <span className="text-emerald-700 font-bold">{player.wins}W</span>
                                <span className="text-[#6B756B] mx-1">-</span>
                                <span className="text-rose-700 font-bold">{player.losses}L</span>
                                <span className="text-[#6B756B] ml-2 font-sans text-[11px]">
                                  ({player.points || 0} pts)
                                </span>
                              </div>
                            </td>

                            <td className="py-3 px-3 text-right">
                              <span
                                className={`inline-block rounded px-2.5 py-0.5 text-[10px] font-bold uppercase ${status === 'in-match' || status === 'playing'
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                  : status === 'completed'
                                    ? 'bg-slate-100 text-slate-700'
                                    : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                  }`}
                              >
                                {status}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 2: ACTIVE PAIRS
            ========================================================================= */}
        {activeViewTab === 'pairs' && (
          <div className="space-y-6">
            <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
              <h2 className="font-serif text-2xl text-[#1E5336]">
                Active Generated Pairs ({queuePairs.length})
              </h2>
              <p className="text-xs text-[#6B756B]">
                Current active pair formations generated and confirmed by Tournament Administration.
              </p>
            </div>

            {queuePairs.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-[#222222]/20 bg-[#FDFBF7] p-12 text-center text-[#6B756B]">
                <Layers size={36} className="mx-auto text-[#E1A728] mb-2" />
                <h3 className="font-serif text-lg font-bold text-[#1E5336]">No Active Pairs Generated</h3>
                <p className="text-xs mt-1">
                  Pairs will appear here once Court Administration shuffles and confirms team assignments.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {queuePairs.map((pair) => (
                  <div
                    key={pair.id}
                    className="rounded-xl border border-[#222222]/15 bg-white p-5 shadow-sm space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-[#222222]/10 pb-2">
                      <span className="rounded bg-[#1E5336] px-2.5 py-0.5 text-xs font-black uppercase text-white">
                        Pair #{pair.pairNumber}
                      </span>
                      <span className="text-xs font-bold text-[#1E5336]">
                        {pair.court || 'Court 1'}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="rounded border border-[#222222]/10 bg-[#FDFBF7] p-2 font-bold text-[#222222]">
                        Player 1: <span className="text-[#1E5336]">{pair.player1}</span>
                      </div>
                      <div className="rounded border border-[#222222]/10 bg-[#FDFBF7] p-2 font-bold text-[#222222]">
                        Player 2: <span className="text-[#1E5336]">{pair.player2}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#222222]/10 text-[11px] text-[#6B756B]">
                      <span>Pair Status:</span>
                      <strong className="text-emerald-700 capitalize">{pair.status}</strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            TAB 3: MATCH SCHEDULE & OPPONENT MATCHUPS
            ========================================================================= */}
        {activeViewTab === 'matchups' && (
          <div className="space-y-6">
            <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
              <h2 className="font-serif text-2xl text-[#1E5336]">
                Assigned Match Schedule & Opponents ({queueMatchups.length})
              </h2>
              <p className="text-xs text-[#6B756B]">
                Check your upcoming opponent pairings, assigned courts, and scheduled match times.
              </p>
            </div>

            {queueMatchups.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-[#222222]/20 bg-[#FDFBF7] p-12 text-center text-[#6B756B]">
                <Swords size={36} className="mx-auto text-[#E1A728] mb-2" />
                <h3 className="font-serif text-lg font-bold text-[#1E5336]">No Matchups Scheduled Yet</h3>
                <p className="text-xs mt-1">
                  Court Administration will generate and publish opponent matchups shortly.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {queueMatchups.map((m) => {
                  const isCompleted = m.status === 'completed'
                  const isOngoing = m.status === 'ongoing'

                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl border p-5 shadow-sm space-y-4 bg-white ${isCompleted
                        ? 'border-emerald-300 bg-emerald-50/20'
                        : isOngoing
                          ? 'border-[#E1A728] ring-2 ring-[#E1A728]/10'
                          : 'border-[#222222]/15'
                        }`}
                    >
                      <div className="flex items-center justify-between border-b border-[#222222]/10 pb-2">
                        <span className="rounded bg-[#1E5336] px-2.5 py-0.5 text-xs font-black uppercase text-white">
                          Match #{m.matchNumber}
                        </span>
                        <div className="text-xs">
                          <strong className="text-[#1E5336]">{m.court}</strong> · <span className="text-[#6B756B]">{m.time}</span>
                        </div>
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between rounded border border-[#222222]/10 bg-[#FDFBF7] p-2.5">
                          <div>
                            <span className="text-[9px] font-bold text-[#1E5336] block">
                              Pair #{m.pairA.pairNumber}
                            </span>
                            <span className="font-bold text-[#222222]">
                              {m.pairA.player1} & {m.pairA.player2}
                            </span>
                          </div>
                          <span className="font-mono text-base font-extrabold text-[#1E5336]">
                            {m.team1Score || 0}
                          </span>
                        </div>

                        <div className="flex items-center justify-between rounded border border-[#222222]/10 bg-[#FDFBF7] p-2.5">
                          <div>
                            <span className="text-[9px] font-bold text-[#966b0a] block">
                              Pair #{m.pairB.pairNumber}
                            </span>
                            <span className="font-bold text-[#222222]">
                              {m.pairB.player1} & {m.pairB.player2}
                            </span>
                          </div>
                          <span className="font-mono text-base font-extrabold text-[#1E5336]">
                            {m.team2Score || 0}
                          </span>
                        </div>
                      </div>

                      {isCompleted && m.winnerName && (
                        <div className="rounded bg-emerald-100 p-2 text-center text-xs font-bold text-emerald-900">
                          🏆 Winner: {m.winnerName}
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-[#222222]/10 text-[10px]">
                        <span className="text-[#6B756B]">Scheduled for {m.date}</span>
                        <span
                          className={`rounded px-2 py-0.5 font-bold uppercase ${isCompleted
                            ? 'bg-emerald-100 text-emerald-800'
                            : isOngoing
                              ? 'bg-amber-100 text-amber-900 animate-pulse'
                              : 'bg-stone-100 text-stone-700'
                            }`}
                        >
                          {m.status}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            TAB 4: MATCH RESULTS & OPPONENT HISTORY
            ========================================================================= */}
        {activeViewTab === 'history' && (
          <div className="space-y-6">
            <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
              <h2 className="font-serif text-2xl text-[#1E5336]">
                Official Match Results & Opponent History ({opponentHistory.length})
              </h2>
              <p className="text-xs text-[#6B756B]">
                Full historical log of verified completed matches and scores.
              </p>
            </div>

            {opponentHistory.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-[#222222]/20 bg-[#FDFBF7] p-12 text-center text-[#6B756B]">
                <Trophy size={36} className="mx-auto text-[#E1A728] mb-2" />
                <h3 className="font-serif text-lg font-bold text-[#1E5336]">No Completed Matches Recorded</h3>
                <p className="text-xs mt-1">
                  Completed matches will be archived here automatically once recorded by Tournament Administration.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#222222]/10 text-[10px] uppercase tracking-wider font-extrabold text-[#6B756B]">
                    <tr>
                      <th className="py-3 px-3">Match</th>
                      <th className="py-3 px-4">Team A Players</th>
                      <th className="py-3 px-3 text-center">Final Score</th>
                      <th className="py-3 px-4">Team B Players</th>
                      <th className="py-3 px-3">Winner</th>
                      <th className="py-3 px-3">Court & Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222222]/10 font-medium">
                    {opponentHistory.map((h) => (
                      <tr key={h.id} className="hover:bg-black/2 transition">
                        <td className="py-3 px-3">
                          <span className="rounded bg-[#1E5336]/10 px-2 py-0.5 text-xs font-bold text-[#1E5336]">
                            Match #{h.matchNumber}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-bold text-[#222222]">
                          <div>Pair #{h.pairANumber}</div>
                          <div className="text-[11px] text-[#6B756B] font-normal">{h.teamAPlayers.join(' & ')}</div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="font-mono text-sm font-extrabold text-[#1E5336]">
                            {h.scoreA} — {h.scoreB}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-bold text-[#222222]">
                          <div>Pair #{h.pairBNumber}</div>
                          <div className="text-[11px] text-[#6B756B] font-normal">{h.teamBPlayers.join(' & ')}</div>
                        </td>
                        <td className="py-3 px-3">
                          <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900 border border-emerald-300">
                            🏆 {h.winner}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-[11px] text-[#6B756B]">
                          <div>{h.court}</div>
                          <div>{h.date} · {h.time}</div>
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
            TAB 5: DYNAMIC LEADERBOARD (TOP 1 TO 100)
            ========================================================================= */}
        {activeViewTab === 'leaderboard' && (
          <div className="space-y-6">
            <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
              <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#E1A728]">
                Official Player Standings
              </span>
              <h2 className="font-serif text-2xl text-[#1E5336]">
                Pickleball Leaderboard (Top 1–{Math.max(1, Math.min(leaderboard.length, 100))})
              </h2>
              <p className="text-xs text-[#6B756B]">
                Rankings dynamically calculated based on: 1. Points, 2. Wins, 3. Win %, 4. Head-to-Head tiebreaker. No empty or fake rows.
              </p>
            </div>

            {/* Podium Highlights for Top 3 */}
            {leaderboard.length >= 3 && (
              <div className="grid gap-4 sm:grid-cols-3">
                {/* 1st Place Champion */}
                <div className="rounded-xl border-2 border-[#E1A728] bg-linear-to-b from-amber-50 to-white p-5 shadow-sm text-center relative overflow-hidden order-1 sm:order-2">
                  <div className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#E1A728] text-black font-extrabold text-xs shadow-xs">
                    #1
                  </div>
                  <Trophy size={32} className="mx-auto text-[#E1A728] mb-1.5" />
                  <span className="text-[10px] uppercase tracking-widest font-black text-[#E1A728] block">
                    Tournament Leader
                  </span>
                  <h3 className="font-serif text-2xl font-bold text-[#1E5336] mt-0.5">
                    {leaderboard[0]?.name}
                  </h3>
                  <div className="mt-3 flex items-center justify-center gap-4 text-xs">
                    <div>
                      <span className="text-[#6B756B] block text-[10px] uppercase">Points</span>
                      <strong className="text-lg font-mono text-[#1E5336]">{leaderboard[0]?.points}</strong>
                    </div>
                    <div>
                      <span className="text-[#6B756B] block text-[10px] uppercase">W / L</span>
                      <strong className="text-lg font-mono text-emerald-700">{leaderboard[0]?.wins}W - {leaderboard[0]?.losses}L</strong>
                    </div>
                    <div>
                      <span className="text-[#6B756B] block text-[10px] uppercase">Win %</span>
                      <strong className="text-lg font-mono text-[#222222]">{leaderboard[0]?.winRate}%</strong>
                    </div>
                  </div>
                </div>

                {/* 2nd Place */}
                <div className="rounded-xl border border-slate-300 bg-white p-5 shadow-xs text-center order-2 sm:order-1">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-slate-800 font-bold text-xs mx-auto mb-1">
                    #2
                  </div>
                  <Medal size={24} className="mx-auto text-slate-400 mb-1" />
                  <h4 className="font-serif text-xl font-bold text-[#222222]">
                    {leaderboard[1]?.name}
                  </h4>
                  <div className="mt-2 text-xs text-[#6B756B]">
                    <strong className="text-sm font-mono text-[#1E5336]">{leaderboard[1]?.points} pts</strong> · {leaderboard[1]?.wins}W - {leaderboard[1]?.losses}L
                  </div>
                </div>

                {/* 3rd Place */}
                <div className="rounded-xl border border-amber-200 bg-white p-5 shadow-xs text-center order-3">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-100 text-amber-800 font-bold text-xs mx-auto mb-1">
                    #3
                  </div>
                  <Medal size={24} className="mx-auto text-amber-600 mb-1" />
                  <h4 className="font-serif text-xl font-bold text-[#222222]">
                    {leaderboard[2]?.name}
                  </h4>
                  <div className="mt-2 text-xs text-[#6B756B]">
                    <strong className="text-sm font-mono text-[#1E5336]">{leaderboard[2]?.points} pts</strong> · {leaderboard[2]?.wins}W - {leaderboard[2]?.losses}L
                  </div>
                </div>
              </div>
            )}

            {/* Standings Table */}
            <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#222222]/10 text-[10px] uppercase tracking-wider font-extrabold text-[#6B756B]">
                  <tr>
                    <th className="py-3 px-3 text-center w-14">Rank</th>
                    <th className="py-3 px-4">Player</th>
                    <th className="py-3 px-3 text-center">Matches</th>
                    <th className="py-3 px-3 text-center">Wins</th>
                    <th className="py-3 px-3 text-center">Losses</th>
                    <th className="py-3 px-3 text-center">Win %</th>
                    <th className="py-3 px-4 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222222]/10 font-medium">
                  {leaderboard.map((p) => (
                    <tr
                      key={p.id}
                      className={`hover:bg-black/2 transition ${p.rank === 1
                        ? 'bg-amber-50/60 font-bold'
                        : p.rank === 2
                          ? 'bg-slate-50/60'
                          : p.rank === 3
                            ? 'bg-amber-50/30'
                            : ''
                        }`}
                    >
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-black ${p.rank === 1
                            ? 'bg-[#E1A728] text-black shadow-xs'
                            : p.rank === 2
                              ? 'bg-slate-300 text-slate-800'
                              : p.rank === 3
                                ? 'bg-amber-200 text-amber-900'
                                : 'bg-stone-200 text-stone-700'
                            }`}
                        >
                          {p.rank}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-bold text-[#1E5336]">
                        {p.name}
                      </td>
                      <td className="py-3 px-3 text-center font-mono">
                        {p.matches}
                      </td>
                      <td className="py-3 px-3 text-center font-mono text-emerald-700 font-bold">
                        {p.wins}
                      </td>
                      <td className="py-3 px-3 text-center font-mono text-rose-700 font-bold">
                        {p.losses}
                      </td>
                      <td className="py-3 px-3 text-center font-mono">
                        {p.winRate}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-sm font-extrabold text-[#1E5336]">
                        {p.points} pts
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
