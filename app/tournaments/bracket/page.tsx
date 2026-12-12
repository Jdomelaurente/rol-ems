'use client'

import React, { useMemo, useState, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { usePickleball } from '@/context/PickleballContext'
import { BracketMatch, BracketRound, OFFICIAL_6_DIVISIONS } from '@/lib/data'
import { computeBracketStandings, DEFAULT_SCORING_RULES } from '@/lib/tournament-engine'
import { Trophy, ArrowLeft, Award, Info, Layers } from 'lucide-react'

function TournamentBracketContent() {
  const { tournaments, bracketMatches } = usePickleball()
  const searchParams = useSearchParams()
  const initialId = searchParams.get('id')
  const published = useMemo(() => tournaments.filter((t) => t.published !== false), [tournaments])

  const [selectedTournId, setSelectedTournId] = useState(initialId || '')
  const [selectedDivisionKey, setSelectedDivisionKey] = useState('ALL')

  const activeTournament = published.find((t) => t.id === selectedTournId) || published[0] || null
  const rules = useMemo(
    () => ({ ...DEFAULT_SCORING_RULES, ...(activeTournament?.scoringRules || {}) }),
    [activeTournament]
  )
  const pairs = activeTournament?.pairs || []
  const pairsById = useMemo(() => new Map(pairs.map((p) => [p.id, p])), [pairs])
  const allBoxes = activeTournament?.bracketBoxes || []

  const matches = useMemo(
    () => (activeTournament ? bracketMatches.filter((m) => m.tournamentId === activeTournament.id) : []),
    [bracketMatches, activeTournament]
  )

  const visibleBoxes = useMemo(
    () => (selectedDivisionKey === 'ALL' ? allBoxes : allBoxes.filter((b) => b.divisionKey === selectedDivisionKey)),
    [allBoxes, selectedDivisionKey]
  )

  const knockoutMatches = useMemo(() => {
    return matches.filter((m) => {
      const isGroup = m.stage === 'group' || m.stage === 'decider' || m.round === 'Group' || m.round === 'Decider'
      if (isGroup) return false
      if (selectedDivisionKey === 'ALL') return true
      return !m.divisionKey || m.divisionKey === selectedDivisionKey
    })
  }, [matches, selectedDivisionKey])

  const rounds: BracketRound[] = ['R32', 'R16', 'QF', 'SF', '3rdPlace', 'Final']
  const presentRounds = rounds.filter((r) => knockoutMatches.some((m) => m.round === r))

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#111827] pb-16">
      <div className="bg-[#1E5336] px-4 py-10 sm:px-6 text-white shadow-xl">
        <div className="mx-auto max-w-7xl">
          <Link href="/tournaments" className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#E1A728] hover:underline mb-4">
            <ArrowLeft size={14} /> Back to Tournaments Overview
          </Link>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#E1A728]">
                View-Only Official Tournament Bracket & Standings
              </span>
              <h1 className="mt-1 font-serif text-3xl font-bold text-white sm:text-4xl">
                {activeTournament?.name || 'Tournament Bracket'}
              </h1>
              <p className="mt-1 text-xs font-bold uppercase tracking-wider text-emerald-100">
                Selected Level: {activeTournament?.selectedLevel || activeTournament?.type || 'Beginner'}
              </p>
            </div>

            {published.length > 1 && (
              <select
                value={activeTournament?.id || ''}
                onChange={(e) => setSelectedTournId(e.target.value)}
                className="rounded-lg bg-white text-[#1E5336] px-3 py-2 text-xs font-bold"
              >
                {published.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-8">
        <div className="rounded-xl border border-[#1E5336]/20 bg-emerald-50 p-4 flex items-center gap-2.5 text-xs">
          <Info size={18} className="shrink-0 text-[#1E5336]" />
          <p>
            <strong className="text-[#1E5336]">Strict Display-Only Mode:</strong> Only authorized Tournament Administrators can enter scores, shuffle brackets, or advance rounds.
          </p>
        </div>

        {(() => {
          const present = Array.from(new Set([
            ...allBoxes.map((b) => b.divisionKey),
            ...pairs.map((p) => p.divisionKey).filter(Boolean) as string[],
          ]))
          if (present.length <= 1) return null
          return (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setSelectedDivisionKey('ALL')}
                className={`px-3 py-1.5 text-xs font-bold uppercase border rounded ${
                  selectedDivisionKey === 'ALL' ? 'bg-[#1E5336] text-white border-[#1E5336]' : 'bg-white text-[#1E5336]'
                }`}
              >
                All Divisions
              </button>
              {present.map((d) => (
                <button
                  key={d}
                  onClick={() => setSelectedDivisionKey(d)}
                  className={`px-3 py-1.5 text-xs font-bold uppercase border rounded ${
                    selectedDivisionKey === d ? 'bg-[#1E5336] text-white border-[#1E5336]' : 'bg-white text-[#1E5336]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          )
        })()}

        {activeTournament?.championPairName && (
          <div className="border-2 border-[#E1A728] bg-[#FDF6E7] p-6 text-center shadow-md rounded-2xl">
            <Award size={44} className="mx-auto text-[#E1A728] mb-1" />
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#C48E1A] block">
              OFFICIAL TOURNAMENT CHAMPION
            </span>
            <h2 className="mt-1 font-serif text-3xl font-bold text-[#111827]">{activeTournament.championPairName}</h2>
          </div>
        )}

        {visibleBoxes.length > 0 && (
          <div className="space-y-4">
            <h2 className="font-serif text-2xl font-bold text-[#1E5336] flex items-center gap-2">
              <Layers size={20} /> Group Stage Bracket Boxes & Standings
            </h2>
            <div className="grid gap-6 lg:grid-cols-2">
              {visibleBoxes.map((box) => {
                const rows = computeBracketStandings(box, pairsById, matches, rules)
                return (
                  <div key={box.id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
                    <h3 className="font-serif text-xl font-bold text-[#1E5336]">
                      {box.name} · {box.divisionKey}
                    </h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#111827] text-[10px] font-extrabold uppercase text-[#E1A728]">
                          <tr>
                            <th className="p-2.5">#</th>
                            <th className="p-2.5">Pair</th>
                            <th className="p-2.5 text-center">P</th>
                            <th className="p-2.5 text-center">W</th>
                            <th className="p-2.5 text-center">L</th>
                            <th className="p-2.5 text-center">Diff</th>
                            <th className="p-2.5 text-center">Pts</th>
                            <th className="p-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {rows.map((r) => (
                            <tr key={r.pairId} className={r.qualified ? 'bg-emerald-50/50' : ''}>
                              <td className="p-2.5 font-bold">{r.rank}</td>
                              <td className="p-2.5 font-bold">{r.pairLabel}</td>
                              <td className="p-2.5 text-center">{r.played}</td>
                              <td className="p-2.5 text-center font-bold text-emerald-700">{r.wins}</td>
                              <td className="p-2.5 text-center text-red-600">{r.losses}</td>
                              <td className="p-2.5 text-center">{r.pointDiff > 0 ? `+${r.pointDiff}` : r.pointDiff}</td>
                              <td className="p-2.5 text-center font-bold text-[#1E5336]">{r.standingPoints}</td>
                              <td className="p-2.5">
                                {r.qualified ? (
                                  <span className="rounded bg-emerald-100 px-2 py-0.5 text-[9px] font-bold text-emerald-800">Qualified ✓</span>
                                ) : (
                                  <span className="rounded bg-gray-100 px-2 py-0.5 text-[9px] font-bold text-gray-600">Group Stage</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {presentRounds.length === 0 ? (
          <div className="rounded-2xl bg-white p-12 text-center border border-gray-200">
            <Trophy size={40} className="mx-auto text-[#E1A728] mb-2" />
            <p className="font-serif text-xl font-bold text-[#1E5336]">Knockout Bracket Pending</p>
            <p className="text-xs text-[#6B756B] mt-1">Knockout matchups will display here once group stages qualify.</p>
          </div>
        ) : (
          <div className="overflow-x-auto pb-8 pt-2">
            <div className="flex items-start gap-6 px-1" style={{ minWidth: `${presentRounds.length * 280}px` }}>
              {presentRounds.map((roundKey) => {
                const rMatches = knockoutMatches.filter((m) => m.round === roundKey).sort((a, b) => a.matchNumber - b.matchNumber)
                return (
                  <div key={roundKey} className="flex-1 min-w-[260px] space-y-4">
                    <h3 className="text-center text-xs font-bold uppercase tracking-wider text-[#1E5336] bg-white py-2.5 rounded-lg border border-gray-200 shadow-sm">
                      {roundKey === '3rdPlace' ? '3rd Place Match' : roundKey}
                    </h3>
                    <div className="space-y-4">
                      {rMatches.map((m) => (
                        <ReadOnlyMatchCard key={m.id} match={m} isFinal={roundKey === 'Final'} />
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

function ReadOnlyMatchCard({ match, isFinal }: { match: BracketMatch; isFinal?: boolean }) {
  const isCompleted = match.status === 'completed'
  return (
    <div className={`rounded-2xl border bg-white p-4 shadow-sm ${isFinal ? 'border-2 border-[#E1A728]' : 'border-gray-200'}`}>
      <div className="flex items-center justify-between border-b border-gray-100 pb-2 text-[10px] font-bold text-[#6B756B] mb-2">
        <span>{match.court || 'Before'} · {match.time || 'TBD'}</span>
        <span className="uppercase">{match.status}</span>
      </div>
      <div className="space-y-1.5 text-xs">
        <div className={`flex justify-between p-2 rounded ${match.winner === match.team1 ? 'bg-emerald-50 font-bold text-[#1E5336]' : ''}`}>
          <span className="truncate max-w-[160px]">
            {match.homeSourceType === 'SLOT' && match.homeSourceRef ? `[${match.homeSourceRef}] ` : ''}{match.team1}
          </span>
          <span className="font-mono font-bold">{match.score1 ?? '—'}</span>
        </div>
        <div className={`flex justify-between p-2 rounded ${match.winner === match.team2 ? 'bg-emerald-50 font-bold text-[#1E5336]' : ''}`}>
          <span className="truncate max-w-[160px]">
            {match.awaySourceType === 'SLOT' && match.awaySourceRef ? `[${match.awaySourceRef}] ` : ''}{match.team2}
          </span>
          <span className="font-mono font-bold">{match.score2 ?? '—'}</span>
        </div>
      </div>
      {match.setScores && match.setScores.length > 0 && (
        <div className="mt-1.5 text-[10px] font-mono text-[#6B756B]">
          Sets: {match.setScores.map((s) => `${s.score1}-${s.score2}`).join(' · ')}
        </div>
      )}
      {isCompleted && match.winner && (
        <div className="mt-2 pt-2 border-t text-[10px] font-bold text-emerald-700">Winner: {match.winner}</div>
      )}
    </div>
  )
}

export default function TournamentBracketPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F3F0EC] pt-24 text-center text-sm">Loading Bracket...</div>}>
      <TournamentBracketContent />
    </Suspense>
  )
}
