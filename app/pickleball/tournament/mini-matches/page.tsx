'use client'

import React, { useState, useMemo } from 'react'
import Link from 'next/link'
import Navbar from '@/components/layout/Navbar'
import TournamentTabs from '@/components/tournament/TournamentTabs'
import { usePickleball } from '@/context/PickleballContext'
import {
  Swords,
  Trophy,
  Clock,
  CheckCircle2,
  AlertCircle,
  PlayCircle,
  Filter,
  Info,
} from 'lucide-react'

export default function MiniMatchesPublicPage() {
  const { miniMatches, queueMatchups } = usePickleball()
  const [filter, setFilter] = useState<'all' | 'live' | 'upcoming' | 'completed'>('all')

  // Combine matches from queueMatchups and miniMatches for display
  const combinedMatches = useMemo(() => {
    const list: Array<{
      id: string
      court: string
      team1: string
      team2: string
      score1: number
      score2: number
      status: 'live' | 'upcoming' | 'completed' | 'waiting'
      time?: string
      winnerName?: string
    }> = []

    // Queue Matchups
    queueMatchups.forEach((m) => {
      const isLive = m.status === 'ongoing'
      const isCompleted = m.status === 'completed'
      const isUpcoming = m.status === 'ready' || m.status === 'waiting'
      list.push({
        id: m.id,
        court: m.court,
        team1: `Pair #${m.pairA.pairNumber} (${m.pairA.player1} & ${m.pairA.player2})`,
        team2: `Pair #${m.pairB.pairNumber} (${m.pairB.player1} & ${m.pairB.player2})`,
        score1: m.team1Score || 0,
        score2: m.team2Score || 0,
        status: isLive ? 'live' : isCompleted ? 'completed' : 'upcoming',
        time: m.time,
        winnerName: m.winnerName,
      })
    })

    // Mini Matches
    miniMatches.forEach((m) => {
      const t1 = m.player2 ? `${m.player1} & ${m.player2}` : m.player1
      const t2 = m.player4 ? `${m.player3} & ${m.player4}` : (m.player3 || 'Opponent')
      list.push({
        id: m.id,
        court: m.court,
        team1: t1,
        team2: t2,
        score1: m.score1,
        score2: m.score2,
        status: m.status as any,
        time: m.time,
        winnerName: m.status === 'completed' ? (m.score1 > m.score2 ? t1 : t2) : undefined,
      })
    })

    return list
  }, [miniMatches, queueMatchups])

  const filteredMatches = useMemo(() => {
    if (filter === 'all') return combinedMatches
    return combinedMatches.filter((m) => m.status === filter)
  }, [combinedMatches, filter])

  const liveCount = combinedMatches.filter((m) => m.status === 'live').length
  const upcomingCount = combinedMatches.filter((m) => m.status === 'upcoming').length
  const completedCount = combinedMatches.filter((m) => m.status === 'completed').length

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pt-[64px] pb-16">
      <Navbar />

      {/* Header Banner */}
      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-6 py-8">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] font-bold text-[#E1A728]">
                Court Operations & Live Scores
              </p>
              <h1 className="mt-1 font-serif text-4xl text-[#1E5336] sm:text-5xl">
                Match Schedule & Results
              </h1>
              <p className="mt-1.5 text-xs text-[#6B756B] max-w-2xl">
                Real-time court match schedule, live match status, and official completed results.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded-md border border-emerald-500/30 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900">
                {liveCount} Live
              </span>
              <span className="rounded-md border border-amber-500/30 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900">
                {upcomingCount} Upcoming
              </span>
              <span className="rounded-md border border-slate-400/30 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-800">
                {completedCount} Completed
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Shared Tournament Navigation Submenu Tabs */}
      <TournamentTabs currentTab="mini-matches" />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-8">
        {/* Admin Managed Note */}
        <div className="rounded-xl border border-[#1E5336]/20 bg-linear-to-r from-emerald-50 to-[#FDFBF7] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs">
          <div className="flex items-center gap-2.5 text-[#1E5336]">
            <Info size={18} className="shrink-0 text-[#1E5336]" />
            <p className="font-medium text-[#222222]">
              <strong className="text-[#1E5336]">Display-Only Board:</strong> Match schedules, court assignments, and live score recording are managed officially by Court Staff.
            </p>
          </div>
          <Link
            href="/pickleball/tournament/queue"
            className="text-[11px] font-bold text-[#1E5336] hover:underline shrink-0"
          >
            View Queue Leaderboard →
          </Link>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#222222]/10 bg-[#FDFBF7] p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: 'All Matches', count: combinedMatches.length },
              { id: 'live', label: 'Live Now', count: liveCount },
              { id: 'upcoming', label: 'Upcoming', count: upcomingCount },
              { id: 'completed', label: 'Completed', count: completedCount },
            ].map(({ id, label, count }) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id as any)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition ${
                  filter === id
                    ? 'bg-[#1E5336] text-white shadow-xs'
                    : 'bg-white text-[#6B756B] hover:text-[#1E5336] border border-[#222222]/10'
                }`}
              >
                <span>{label}</span>
                <span className="text-[10px] opacity-75 font-mono">({count})</span>
              </button>
            ))}
          </div>
        </div>

        {/* Matches Grid */}
        <div>
          {filteredMatches.length === 0 ? (
            <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] py-16 text-center text-[#6B756B]">
              <Swords size={36} className="mx-auto text-[#E1A728] mb-2" />
              <p className="text-sm font-bold">No matches scheduled under this filter.</p>
              <p className="text-xs text-[#6B756B] mt-1">
                Court Administration will post upcoming match rotations shortly.
              </p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filteredMatches.map((match) => {
                const isLive = match.status === 'live'
                const isCompleted = match.status === 'completed'

                return (
                  <div
                    key={match.id}
                    className={`flex flex-col justify-between rounded-xl border bg-white p-5 shadow-sm space-y-4 ${
                      isLive
                        ? 'border-[#E1A728] ring-2 ring-[#E1A728]/15'
                        : isCompleted
                        ? 'border-emerald-300 bg-emerald-50/15'
                        : 'border-[#222222]/15'
                    }`}
                  >
                    <div>
                      {/* Top Header */}
                      <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
                        <span className="rounded bg-[#1E5336] px-2.5 py-0.5 text-xs font-bold text-white">
                          {match.court}
                        </span>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                              isLive
                                ? 'bg-amber-100 text-amber-900 animate-pulse'
                                : isCompleted
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-800'
                            }`}
                          >
                            {isLive ? 'Live Game' : isCompleted ? 'Completed' : 'Upcoming'}
                          </span>
                          {match.time && (
                            <span className="text-[11px] text-[#6B756B]">{match.time}</span>
                          )}
                        </div>
                      </div>

                      {/* Opponents & Scores */}
                      <div className="mt-4 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between rounded border border-[#222222]/10 bg-[#FDFBF7] p-3">
                          <span className="font-bold text-[#222222]">{match.team1}</span>
                          <span className="font-mono text-lg font-black text-[#1E5336]">
                            {match.score1}
                          </span>
                        </div>

                        <div className="text-center text-[10px] font-black uppercase tracking-widest text-[#E1A728]">
                          VS
                        </div>

                        <div className="flex items-center justify-between rounded border border-[#222222]/10 bg-[#FDFBF7] p-3">
                          <span className="font-bold text-[#222222]">{match.team2}</span>
                          <span className="font-mono text-lg font-black text-[#1E5336]">
                            {match.score2}
                          </span>
                        </div>
                      </div>

                      {/* Winner Announcement if completed */}
                      {isCompleted && match.winnerName && (
                        <div className="mt-3 rounded bg-emerald-100 p-2 text-center text-xs font-bold text-emerald-900">
                          🏆 Winner: {match.winnerName}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
