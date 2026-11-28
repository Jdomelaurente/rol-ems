'use client'

import React, { useState, useMemo, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { usePickleball } from '@/context/PickleballContext'
import { BracketMatch, BracketRound, TournamentBracketFormat } from '@/lib/data'
import { ArrowLeft, Award, Trophy, Calendar, MapPin, Swords } from 'lucide-react'
import Navbar from '@/components/layout/Navbar'

function TournamentBracketContent() {
  const { tournaments = [], bracketMatches = [] } = usePickleball()
  const searchParams = useSearchParams()
  const initialTournId = searchParams.get('id')

  const [selectedTournId, setSelectedTournId] = useState<string>(
    initialTournId || tournaments[0]?.id || ''
  )
  const [activeFormatTab, setActiveFormatTab] = useState<TournamentBracketFormat>('single-elimination')

  const activeTournament =
    tournaments.find((t) => t.id === selectedTournId) || tournaments[0] || null

  const matches = useMemo(() => {
    if (!activeTournament) return []
    return bracketMatches.filter((m) => m.tournamentId === activeTournament.id)
  }, [bracketMatches, activeTournament])

  // Dynamic round identification
  const ROUND_NAMES: Record<string, string> = {
    R32: 'Round of 32',
    R16: 'Round of 16',
    QF: 'Quarterfinals',
    SF: 'Semifinals',
    Final: 'Championship Final',
  }

  const roundsInOrder = useMemo(() => {
    const order: BracketRound[] = ['R32', 'R16', 'QF', 'SF', 'Final']
    const presentRounds: BracketRound[] = []
    order.forEach((r) => {
      if (matches.some((m) => m.round === r)) {
        presentRounds.push(r)
      }
    })
    return presentRounds
  }, [matches])

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pt-[64px] pb-16">
      <Navbar />

      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-6 py-10">
        <div className="mx-auto max-w-7xl">
          <Link
            href="/pickleball/tournaments"
            className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.14em] font-bold text-[#E1A728] hover:text-[#1E5336] mb-4"
          >
            <ArrowLeft size={12} /> Back to Tournaments
          </Link>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-[#E1A728] font-bold">
                Live Tournament Bracket
              </p>
              <h1 className="mt-2 font-serif text-4xl text-[#1E5336] sm:text-5xl">
                {activeTournament?.name || 'Tournament Bracket'}
              </h1>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span className="border border-[#1E5336]/30 bg-[#1E5336]/10 px-2.5 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold text-[#1E5336] rounded">
                  Category: {activeTournament?.type || 'Low Beginners'}
                </span>
                <span className="border border-[#222222]/15 bg-[#FDFBF7] px-2.5 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold text-[#6B756B] rounded">
                  {activeTournament?.format === 'team-event' ? 'Team Squad Event' : 'Pairing Tournament'}
                </span>
              </div>
            </div>

            {/* Tournament Selector Dropdown */}
            {tournaments.length > 1 && (
              <div className="shrink-0">
                <label className="block text-[10px] uppercase tracking-wider font-bold text-[#6B756B] mb-1">
                  Select Tournament
                </label>
                <select
                  value={activeTournament?.id || ''}
                  onChange={(e) => setSelectedTournId(e.target.value)}
                  className="rounded-md border border-[#222222]/20 bg-white px-3 py-2 text-xs font-bold text-[#1E5336] outline-none shadow-2xs"
                >
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.type || 'Open'})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-8">
        {/* Status Legend */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border border-[#222222]/10 bg-[#FDFBF7] p-4 rounded-xl shadow-2xs">
          <div className="flex items-center gap-4 text-xs font-bold">
            <span className="flex items-center gap-1.5 text-[#1E5336]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#1E5336]" /> Completed
            </span>
            <span className="flex items-center gap-1.5 text-[#E1A728]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#E1A728] animate-pulse" /> Live / In Progress
            </span>
            <span className="flex items-center gap-1.5 text-[#6B756B]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#222222]/20" /> Scheduled
            </span>
          </div>
          <span className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">
            Format: <strong className="text-[#1E5336]">Single Elimination</strong>
          </span>
        </div>

        {/* Official Champion Banner */}
        {activeTournament?.championPairName && (
          <div className="mb-8 rounded-xl border-2 border-[#E1A728] bg-linear-to-r from-[#FDFBF7] to-[#F7F3E9] p-6 text-center shadow-sm">
            <Award size={40} className="mx-auto text-[#E1A728] mb-1" />
            <span className="text-[10px] uppercase tracking-[0.18em] text-[#E1A728] font-black block">
              Official Tournament Champion
            </span>
            <h2 className="mt-1 font-serif text-3xl sm:text-4xl text-[#1E5336] font-bold">
              {activeTournament.championPairName}
            </h2>
            {activeTournament.championPlayers && activeTournament.championPlayers.length > 0 && (
              <p className="mt-1 text-xs text-[#6B756B]">
                {activeTournament.championPlayers.join(' & ')}
              </p>
            )}
          </div>
        )}

        {/* Dynamic Rounds Bracket Grid */}
        {matches.length === 0 ? (
          <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-12 text-center shadow-xs">
            <Trophy size={40} className="mx-auto text-[#E1A728] mb-3" />
            <h3 className="font-serif text-xl text-[#1E5336]">No Bracket Matches Generated Yet</h3>
            <p className="mt-1 text-xs text-[#6B756B] max-w-md mx-auto">
              Tournament Administration has not generated bracket matchups for this event yet. Check back once pairings are finalized.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto pb-8 pt-2">
            <div
              className="flex items-start gap-6 px-1"
              style={{ minWidth: `${roundsInOrder.length * 280}px` }}
            >
              {roundsInOrder.map((roundKey, rIdx) => {
                const roundMatches = matches
                  .filter((m) => m.round === roundKey)
                  .sort((a, b) => a.matchNumber - b.matchNumber)
                const isFinalRound = roundKey === 'Final'
                const roundTitle = ROUND_NAMES[roundKey] || roundKey

                return (
                  <div key={roundKey} className="flex-1 min-w-[260px] space-y-4">
                    <div
                      className={`text-center py-2.5 px-3 rounded-lg border text-[10px] uppercase tracking-[0.18em] font-black ${
                        isFinalRound
                          ? 'border-[#E1A728] bg-[#1E5336] text-[#E1A728] shadow-xs'
                          : 'border-[#222222]/15 bg-[#FDFBF7] text-[#1E5336]'
                      }`}
                    >
                      {roundTitle} ({roundMatches.length})
                    </div>

                    <div className="space-y-4">
                      {roundMatches.map((m) => (
                        <MatchCard key={m.id} match={m} isFinal={isFinalRound} />
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function MatchCard({ match, isFinal }: { match: BracketMatch; isFinal?: boolean }) {
  const isCompleted = match.status === 'completed'
  const isInProgress = match.status === 'in-progress'
  const isBye1 = match.team1 === 'BYE'
  const isBye2 = match.team2 === 'BYE'

  return (
    <div
      className={`rounded-xl border bg-[#FDFBF7] p-4 transition shadow-xs ${
        isFinal
          ? 'border-2 border-[#E1A728] ring-2 ring-[#E1A728]/10'
          : 'border-[#222222]/15 hover:border-[#1E5336]/60'
      }`}
    >
      <div className="flex items-center justify-between text-[10px] text-[#6B756B] border-b border-[#222222]/10 pb-2 mb-2">
        <span className="font-semibold">{match.court || 'Court 1'} · {match.time || 'TBD'}</span>
        <span
          className={`px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold rounded ${
            isCompleted
              ? 'border border-[#1E5336]/20 bg-emerald-50 text-[#1E5336]'
              : isInProgress
              ? 'border border-[#E1A728]/40 bg-amber-50 text-[#E1A728] animate-pulse'
              : 'border border-[#222222]/15 bg-stone-50 text-[#6B756B]'
          }`}
        >
          {match.status}
        </span>
      </div>

      <div className="space-y-1.5 text-xs">
        {/* Team 1 */}
        <div
          className={`flex items-center justify-between p-2 rounded ${
            match.winner === match.team1 && !isBye1
              ? 'bg-[#1E5336]/10 font-bold text-[#1E5336]'
              : isBye1
              ? 'text-gray-400 italic'
              : 'text-[#222222]'
          }`}
        >
          <span className="truncate max-w-[170px]">{match.team1}</span>
          <span className="font-serif font-extrabold text-sm text-[#222222]">
            {match.score1 !== undefined ? match.score1 : '—'}
          </span>
        </div>

        {/* Team 2 */}
        <div
          className={`flex items-center justify-between p-2 rounded ${
            match.winner === match.team2 && !isBye2
              ? 'bg-[#1E5336]/10 font-bold text-[#1E5336]'
              : isBye2
              ? 'text-gray-400 italic'
              : 'text-[#222222]'
          }`}
        >
          <span className="truncate max-w-[170px]">{match.team2}</span>
          <span className="font-serif font-extrabold text-sm text-[#222222]">
            {match.score2 !== undefined ? match.score2 : '—'}
          </span>
        </div>
      </div>
    </div>
  )
}

export default function TournamentBracketPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F3F0EC] pt-[64px] pb-16 flex items-center justify-center text-xs text-[#6B756B]">
          Loading Tournament Bracket...
        </div>
      }
    >
      <TournamentBracketContent />
    </Suspense>
  )
}
