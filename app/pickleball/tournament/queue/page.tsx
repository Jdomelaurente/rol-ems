'use client'

import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import Navbar from '@/components/layout/Navbar'
import TournamentTabs from '@/components/tournament/TournamentTabs'
import { usePickleball } from '@/context/PickleballContext'
import { QUEUE_SKILL_LEVELS, QueueSkillLevel, getPickleballCourtNames, isSamePickleballCourt } from '@/lib/data'
import {
  computeQueueLeaderboard,
  getSkillBadgeClasses,
  normalizeSkillLevel,
} from '@/lib/queue-engine'
import {
  Info,
  Medal,
  PlayCircle,
  Search,
  Swords,
  Trophy,
  Users,
} from 'lucide-react'

type PublicQueueTab = 'players' | 'queue' | 'leaderboard'

function PlayerWithBadge({
  name,
  level,
  bold,
}: {
  name: string
  level?: string | null
  bold?: boolean
}) {
  const norm = normalizeSkillLevel(level)
  return (
    <span className={`inline-flex items-center gap-1.5 flex-wrap ${bold ? 'font-bold text-[#1E5336]' : ''}`}>
      <span>{name}</span>
      <span
        className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold leading-none ${getSkillBadgeClasses(norm)}`}
      >
        {norm}
      </span>
    </span>
  )
}

export default function PickleQueuePage() {
  const {
    aiQueuePlayers = [],
    queueMatchups = [],
    opponentHistory = [],
    queueSettings,
  } = usePickleball()

  const [activeViewTab, setActiveViewTab] = useState<PublicQueueTab>('queue')
  const [searchTerm, setSearchTerm] = useState('')
  const [levelFilter, setLevelFilter] = useState<QueueSkillLevel | 'ALL'>('ALL')

  const playerLevelMap = useMemo(() => {
    const map = new Map<string, QueueSkillLevel>()
    aiQueuePlayers.forEach((p) => {
      map.set(p.name.trim().toLowerCase(), normalizeSkillLevel(p.skillLevel))
    })
    return map
  }, [aiQueuePlayers])

  const getPlayerLevel = (name: string): QueueSkillLevel => {
    return playerLevelMap.get(name.trim().toLowerCase()) || 'Intermediate'
  }

  const courtNames = useMemo(
    () => getPickleballCourtNames(queueSettings?.courtCount || 3),
    [queueSettings?.courtCount]
  )

  const ongoingMatches = useMemo(
    () => queueMatchups.filter((m) => m.status === 'ongoing'),
    [queueMatchups]
  )

  const upNextMatches = useMemo(
    () => queueMatchups.filter((m) => m.status === 'ready' || m.status === 'waiting'),
    [queueMatchups]
  )

  const completedMatches = useMemo(
    () =>
      queueMatchups
        .filter((m) => m.status === 'completed')
        .sort((a, b) => b.matchNumber - a.matchNumber),
    [queueMatchups]
  )

  const filteredPlayers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return aiQueuePlayers.filter((p) => !q || p.name.toLowerCase().includes(q))
  }, [aiQueuePlayers, searchTerm])

  const waitingPlayers = useMemo(() => {
    const busy = new Set<string>()
    ongoingMatches.forEach((m) => {
      busy.add(m.pairA.player1.trim().toLowerCase())
      busy.add(m.pairA.player2.trim().toLowerCase())
      busy.add(m.pairB.player1.trim().toLowerCase())
      busy.add(m.pairB.player2.trim().toLowerCase())
    })
    return aiQueuePlayers
      .filter((p) => p.status !== 'resting' && !busy.has(p.name.trim().toLowerCase()))
      .sort((a, b) => (a.gamesPlayed || 0) - (b.gamesPlayed || 0))
  }, [aiQueuePlayers, ongoingMatches])

  const filteredLeaderboard = useMemo(() => {
    return computeQueueLeaderboard(aiQueuePlayers, [], opponentHistory, levelFilter)
  }, [aiQueuePlayers, opponentHistory, levelFilter])

  const activeCount = aiQueuePlayers.filter((p) => p.status !== 'resting').length
  const playingCount = aiQueuePlayers.filter((p) => p.status === 'playing' || p.status === 'in-match').length

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pt-[64px] pb-16">
      <Navbar />

      {/* Header Banner */}
      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-4 sm:px-6 py-7">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] font-bold text-[#E1A728]">
                Live Pickle Queue Board
              </p>
              <h1 className="mt-1 font-serif text-3xl sm:text-4xl text-[#1E5336]">
                Court Queue &amp; Standings
              </h1>
              <p className="mt-1 text-xs text-[#6B756B]">
                Display-only live board showing active courts, upcoming matches, and player win standings.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="rounded-full border border-[#1E5336]/20 bg-[#1E5336]/10 px-3 py-1.5 text-[#1E5336]">
                {queueSettings?.pairingMode === 'fixed' ? 'Fixed Pairing' : 'Mix Pairing'}
              </span>
              <span className="rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-emerald-900">
                {playingCount} Playing · {activeCount} Active
              </span>
            </div>
          </div>

          {/* ONLY 3 MAIN TABS: Players | Queue | Leaderboard */}
          <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
            {[
              { id: 'players' as const, label: 'Players', count: aiQueuePlayers.length, icon: Users },
              { id: 'queue' as const, label: 'Queue', count: ongoingMatches.length + upNextMatches.length, icon: Swords },
              { id: 'leaderboard' as const, label: 'Leaderboard', count: filteredLeaderboard.length, icon: Medal },
            ].map(({ id, label, count, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveViewTab(id)}
                className={`flex items-center justify-center gap-2 py-3 px-3 sm:px-5 rounded-xl text-sm font-bold border-2 transition ${
                  activeViewTab === id
                    ? 'bg-[#1E5336] text-white border-[#1E5336] shadow-sm'
                    : 'bg-white text-[#1E5336] border-[#1E5336]/20 hover:border-[#1E5336]'
                }`}
              >
                <Icon size={16} className={activeViewTab === id ? 'text-[#E1A728]' : ''} />
                <span>{label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-black ${
                    activeViewTab === id ? 'bg-white/20 text-white' : 'bg-[#1E5336]/10 text-[#1E5336]'
                  }`}
                >
                  {count}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <TournamentTabs currentTab="queue" />

      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 space-y-6">
        {/* Read-only Notice */}
        <div className="rounded-xl border border-[#1E5336]/20 bg-emerald-50/70 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#1E5336]">
            <Info size={16} className="shrink-0" />
            <p className="text-[#222222]">
              <strong className="text-[#1E5336]">Admin-Managed Queue:</strong> Only court administrators can register players, run shuffles, or record match scores.
            </p>
          </div>
          <Link href="/pickleball/open-play" className="font-bold text-[#1E5336] hover:underline">
            Join Open Play →
          </Link>
        </div>

        {/* ════════════════════════════════════════════════════════════════════ */}
        {/* TAB 1: PLAYERS (Display-Only)                                       */}
        {/* ════════════════════════════════════════════════════════════════════ */}
        {activeViewTab === 'players' && (
          <div className="rounded-2xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-serif text-2xl text-[#1E5336]">
                Registered Players ({aiQueuePlayers.length})
              </h2>
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B756B]" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Find your name..."
                  className="w-full rounded-xl border border-[#222222]/20 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-[#1E5336]"
                />
              </div>
            </div>

            {filteredPlayers.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#6B756B]">No players currently listed in the queue.</p>
            ) : (
              <div className="overflow-x-auto bg-white rounded-xl border border-[#222222]/10">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F3F0EC] border-b border-[#222222]/10 text-[10px] uppercase font-extrabold tracking-wider text-[#6B756B]">
                    <tr>
                      <th className="p-3">Player</th>
                      <th className="p-3 text-center">Games Played</th>
                      <th className="p-3 text-center">Wins</th>
                      <th className="p-3 text-center">Losses</th>
                      <th className="p-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222222]/10">
                    {filteredPlayers.map((p) => {
                      const gp = Math.max(p.gamesPlayed || 0, (p.wins || 0) + (p.losses || 0))
                      const isResting = p.status === 'resting'
                      const isPlaying = p.status === 'playing' || p.status === 'in-match'
                      return (
                        <tr key={p.id} className={isResting ? 'opacity-65' : ''}>
                          <td className="p-3">
                            <PlayerWithBadge name={p.name} level={p.skillLevel} bold />
                          </td>
                          <td className="p-3 text-center font-mono font-bold">{gp}</td>
                          <td className="p-3 text-center font-mono font-bold text-emerald-700">{p.wins || 0}</td>
                          <td className="p-3 text-center font-mono font-bold text-rose-700">{p.losses || 0}</td>
                          <td className="p-3 text-center">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                isPlaying
                                  ? 'bg-emerald-600 text-white'
                                  : isResting
                                  ? 'bg-stone-200 text-stone-700'
                                  : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {isPlaying ? 'Playing' : isResting ? 'Resting' : 'Active'}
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
        )}

        {/* ════════════════════════════════════════════════════════════════════ */}
        {/* TAB 2: QUEUE (Now Playing per Court + Up Next + Completed)          */}
        {/* ════════════════════════════════════════════════════════════════════ */}
        {activeViewTab === 'queue' && (
          <div className="space-y-6">
            {/* NOW PLAYING */}
            <div className="space-y-3">
              <h2 className="font-serif text-2xl text-[#1E5336] flex items-center gap-2">
                <PlayCircle size={20} className="text-emerald-700" />
                <span>Now Playing ({ongoingMatches.length}/{courtNames.length} Courts)</span>
              </h2>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {courtNames.map((courtName) => {
                  const courtMatch = ongoingMatches.find((m) => isSamePickleballCourt(m.court, courtName))
                  if (!courtMatch) {
                    return (
                      <div
                        key={courtName}
                        className="rounded-2xl border-2 border-dashed border-[#222222]/15 bg-[#FDFBF7] p-5 flex flex-col justify-between"
                      >
                        <div className="flex items-center justify-between">
                          <span className="rounded-lg bg-[#1E5336]/10 px-3 py-1 text-xs font-extrabold text-[#1E5336]">
                            {courtName}
                          </span>
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                            Open
                          </span>
                        </div>
                        <p className="py-6 text-center text-xs text-[#6B756B]">Waiting for court call</p>
                      </div>
                    )
                  }
                  return (
                    <div
                      key={courtName}
                      className="rounded-2xl border-2 border-[#1E5336] bg-white p-5 shadow-sm space-y-3 text-xs"
                    >
                      <div className="flex items-center justify-between border-b border-[#222222]/10 pb-2">
                        <span className="rounded-lg bg-[#1E5336] px-3 py-1 font-extrabold text-white">
                          {courtName} · Match #{courtMatch.matchNumber}
                        </span>
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                          Playing
                        </span>
                      </div>
                      <div className="rounded-xl bg-[#FDFBF7] p-3 space-y-1">
                        <span className="text-[10px] font-bold uppercase text-[#6B756B]">Team 1</span>
                        <div className="flex flex-col gap-1">
                          <PlayerWithBadge name={courtMatch.pairA.player1} level={getPlayerLevel(courtMatch.pairA.player1)} bold />
                          <PlayerWithBadge name={courtMatch.pairA.player2} level={getPlayerLevel(courtMatch.pairA.player2)} bold />
                        </div>
                      </div>
                      <div className="text-center text-[10px] font-extrabold text-[#6B756B]">VS</div>
                      <div className="rounded-xl bg-[#FDFBF7] p-3 space-y-1">
                        <span className="text-[10px] font-bold uppercase text-[#6B756B]">Team 2</span>
                        <div className="flex flex-col gap-1">
                          <PlayerWithBadge name={courtMatch.pairB.player1} level={getPlayerLevel(courtMatch.pairB.player1)} bold />
                          <PlayerWithBadge name={courtMatch.pairB.player2} level={getPlayerLevel(courtMatch.pairB.player2)} bold />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* UP NEXT */}
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-xs space-y-3">
                <h3 className="font-serif text-xl text-[#1E5336]">
                  Up Next Matches ({upNextMatches.length})
                </h3>
                {upNextMatches.length === 0 ? (
                  <p className="text-xs text-[#6B756B] py-4">No upcoming matches queued yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {upNextMatches.map((m, idx) => (
                      <div key={m.id} className="rounded-xl border border-[#222222]/10 bg-white p-3.5 text-xs space-y-2">
                        <span className="font-extrabold text-[#1E5336] block">
                          Up Next #{idx + 1} · {m.court}
                        </span>
                        <div className="grid sm:grid-cols-2 gap-2">
                          <div className="rounded bg-[#FDFBF7] p-2 space-y-1">
                            <PlayerWithBadge name={m.pairA.player1} level={getPlayerLevel(m.pairA.player1)} />
                            <PlayerWithBadge name={m.pairA.player2} level={getPlayerLevel(m.pairA.player2)} />
                          </div>
                          <div className="rounded bg-[#FDFBF7] p-2 space-y-1">
                            <PlayerWithBadge name={m.pairB.player1} level={getPlayerLevel(m.pairB.player1)} />
                            <PlayerWithBadge name={m.pairB.player2} level={getPlayerLevel(m.pairB.player2)} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-xs space-y-3">
                <h3 className="font-serif text-xl text-[#1E5336]">
                  Waiting in Queue ({waitingPlayers.length})
                </h3>
                {waitingPlayers.length === 0 ? (
                  <p className="text-xs text-[#6B756B] py-4">No players waiting right now.</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {waitingPlayers.map((p, idx) => (
                      <div
                        key={p.id}
                        className="rounded-xl border border-[#222222]/10 bg-white px-3 py-2.5 flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-bold text-[#1E5336]">#{idx + 1}</span>
                          <PlayerWithBadge name={p.name} level={p.skillLevel} />
                        </div>
                        <span className="font-mono text-[11px] font-bold text-[#6B756B]">{p.gamesPlayed || 0}G</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Completed Results */}
            {completedMatches.length > 0 && (
              <div className="rounded-2xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-xs space-y-3">
                <h3 className="font-serif text-xl text-[#1E5336]">
                  Recent Results ({completedMatches.length})
                </h3>
                <div className="space-y-2">
                  {completedMatches.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-[#222222]/10 bg-white p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-bold text-[#6B756B]">
                        Match #{m.matchNumber} · {m.court}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={m.team1Score > m.team2Score ? 'font-extrabold text-[#1E5336]' : ''}>
                          {m.pairA.player1} &amp; {m.pairA.player2}
                        </span>
                        <span className="rounded bg-[#1E5336] px-2.5 py-0.5 font-mono text-sm font-black text-white">
                          {m.team1Score} – {m.team2Score}
                        </span>
                        <span className={m.team2Score > m.team1Score ? 'font-extrabold text-[#1E5336]' : ''}>
                          {m.pairB.player1} &amp; {m.pairB.player2}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════ */}
        {/* TAB 3: LEADERBOARD (Display-Only with Level Filter)                 */}
        {/* ════════════════════════════════════════════════════════════════════ */}
        {activeViewTab === 'leaderboard' && (
          <div className="rounded-2xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl text-[#1E5336]">Wins &amp; Leaderboard</h2>
                <p className="text-xs text-[#6B756B]">
                  Ranked by Wins first, then Win Rate %, then Point Difference.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['ALL', ...QUEUE_SKILL_LEVELS] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevelFilter(lvl)}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold border transition ${
                      levelFilter === lvl
                        ? 'bg-[#1E5336] text-white border-[#1E5336]'
                        : 'bg-white text-[#1E5336] border-[#222222]/15'
                    }`}
                  >
                    {lvl === 'ALL' ? 'All Levels' : lvl}
                  </button>
                ))}
              </div>
            </div>

            {filteredLeaderboard.length === 0 ? (
              <div className="py-10 text-center text-[#6B756B]">
                <Trophy size={32} className="mx-auto text-[#E1A728] mb-2" />
                <p className="text-xs font-semibold">No standings available yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto bg-white rounded-xl border border-[#222222]/10">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F3F0EC] border-b border-[#222222]/10 text-[10px] uppercase font-extrabold tracking-wider text-[#6B756B]">
                    <tr>
                      <th className="p-3 text-center">Rank</th>
                      <th className="p-3">Player</th>
                      <th className="p-3">Level</th>
                      <th className="p-3 text-center">Games Played</th>
                      <th className="p-3 text-center">Wins</th>
                      <th className="p-3 text-center">Losses</th>
                      <th className="p-3 text-center">Win Rate %</th>
                      <th className="p-3 text-center">Points For</th>
                      <th className="p-3 text-center">Points Against</th>
                      <th className="p-3 text-center">Point Difference</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222222]/10">
                    {filteredLeaderboard.map((row) => {
                      const diff = row.pointDiff ?? 0
                      return (
                        <tr key={row.id} className={row.rank <= 3 ? 'bg-amber-50/35' : ''}>
                          <td className="p-3 text-center font-mono font-black text-[#1E5336]">#{row.rank}</td>
                          <td className="p-3 font-bold text-[#222222]">{row.name}</td>
                          <td className="p-3">
                            <span
                              className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${getSkillBadgeClasses(row.skillLevel)}`}
                            >
                              {row.skillLevel || 'Intermediate'}
                            </span>
                          </td>
                          <td className="p-3 text-center font-mono">{row.matches}</td>
                          <td className="p-3 text-center font-mono font-extrabold text-emerald-700">{row.wins}</td>
                          <td className="p-3 text-center font-mono font-bold text-rose-700">{row.losses}</td>
                          <td className="p-3 text-center font-mono font-bold">{row.winRate}%</td>
                          <td className="p-3 text-center font-mono">{row.pointsFor ?? 0}</td>
                          <td className="p-3 text-center font-mono">{row.pointsAgainst ?? 0}</td>
                          <td
                            className={`p-3 text-center font-mono font-bold ${
                              diff > 0 ? 'text-emerald-700' : diff < 0 ? 'text-rose-700' : 'text-[#6B756B]'
                            }`}
                          >
                            {diff > 0 ? `+${diff}` : diff}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
