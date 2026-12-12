'use client'

import React, { useState, useMemo, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { usePickleball } from '@/context/PickleballContext'
import { BracketMatch, BracketRound, OFFICIAL_6_DIVISIONS } from '@/lib/data'
import { computeBracketStandings, DEFAULT_SCORING_RULES } from '@/lib/tournament-engine'
import { ArrowLeft, Award, Trophy, Info, Layers, Swords } from 'lucide-react'
import Navbar from '@/components/layout/Navbar'

function TournamentBracketContent() {
  const { tournaments = [], bracketMatches = [] } = usePickleball()
  const searchParams = useSearchParams()
  const initialTournId = searchParams.get('id')

  const publishedTournaments = useMemo(() => tournaments.filter((t) => t.published !== false), [tournaments])

  const [selectedTournId, setSelectedTournId] = useState<string>(initialTournId || '')
  const [selectedDivisionKey, setSelectedDivisionKey] = useState<string>('ALL')

  const activeTournament =
    publishedTournaments.find((t) => t.id === selectedTournId) || publishedTournaments[0] || null

  const rules = useMemo(
    () => ({ ...DEFAULT_SCORING_RULES, ...(activeTournament?.scoringRules || {}) }),
    [activeTournament]
  )

  const pairs = activeTournament?.pairs || []
  const pairsById = useMemo(() => new Map(pairs.map((p) => [p.id, p])), [pairs])
  const allBoxes = activeTournament?.bracketBoxes || []

  const matches = useMemo(() => {
    if (!activeTournament) return []
    return bracketMatches.filter((m) => m.tournamentId === activeTournament.id)
  }, [bracketMatches, activeTournament])

  const visibleBoxes = useMemo(() => {
    if (selectedDivisionKey === 'ALL') return allBoxes
    return allBoxes.filter((b) => b.divisionKey === selectedDivisionKey)
  }, [allBoxes, selectedDivisionKey])

  const knockoutMatches = useMemo(() => {
    return matches.filter((m) => {
      const isGroup = m.stage === 'group' || m.stage === 'decider' || m.round === 'Group' || m.round === 'Decider'
      if (isGroup) return false
      if (selectedDivisionKey === 'ALL') return true
      return !m.divisionKey || m.divisionKey === selectedDivisionKey
    })
  }, [matches, selectedDivisionKey])

  const ROUND_NAMES: Record<string, string> = {
    R32: 'Round of 32',
    R16: 'Round of 16',
    QF: 'Quarterfinals',
    SF: 'Semifinals',
    '3rdPlace': '3rd Place Match',
    Final: 'Championship Final',
  }

  const presentDivisionKeys = useMemo(() => {
    const keys = new Set<string>()
    allBoxes.forEach((b) => b.divisionKey && keys.add(b.divisionKey))
    pairs.forEach((p) => p.divisionKey && keys.add(p.divisionKey))
    return Array.from(keys)
  }, [allBoxes, pairs])

  const roundsInOrder = useMemo(() => {
    const order: BracketRound[] = ['R32', 'R16', 'QF', 'SF', '3rdPlace', 'Final']
    return order.filter((r) => knockoutMatches.some((m) => m.round === r))
  }, [knockoutMatches])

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
                Display-Only Live Bracket & Standings
              </p>
              <h1 className="mt-2 font-serif text-4xl text-[#1E5336] sm:text-5xl">
                {activeTournament?.name || 'Tournament Bracket'}
              </h1>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span className="border border-[#1E5336]/30 bg-[#1E5336]/10 px-2.5 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold text-[#1E5336] rounded">
                  Selected Level: {activeTournament?.selectedLevel || activeTournament?.type || 'Beginner'}
                </span>
                <span className="border border-[#222222]/15 bg-[#FDFBF7] px-2.5 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold text-[#6B756B] rounded">
                  {pairs.length} Fixed Pairs · {allBoxes.length} Brackets
                </span>
              </div>
            </div>

            {publishedTournaments.length > 1 && (
              <div className="shrink-0">
                <label className="block text-[10px] uppercase tracking-wider font-bold text-[#6B756B] mb-1">
                  Select Tournament
                </label>
                <select
                  value={activeTournament?.id || ''}
                  onChange={(e) => setSelectedTournId(e.target.value)}
                  className="rounded-md border border-[#222222]/20 bg-white px-3 py-2 text-xs font-bold text-[#1E5336] outline-none shadow-2xs"
                >
                  {publishedTournaments.map((t) => (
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

      <div className="mx-auto max-w-7xl px-6 py-8 space-y-8">
        <div className="rounded-xl border border-[#1E5336]/20 bg-linear-to-r from-emerald-50 to-[#FDFBF7] p-4 flex items-center gap-2.5 text-xs">
          <Info size={18} className="shrink-0 text-[#1E5336]" />
          <p className="text-[#222222]">
            <strong className="text-[#1E5336]">View-Only Official Results:</strong> Bracket assignments, match scores, standings, and qualified pairs are updated automatically by Tournament Administrators.
          </p>
        </div>

        {/* Division Selector Filter (shown only when tournament contains multiple divisions) */}
        {presentDivisionKeys.length > 1 && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setSelectedDivisionKey('ALL')}
              className={`px-3 py-1.5 text-xs font-bold uppercase border rounded ${selectedDivisionKey === 'ALL' ? 'bg-[#1E5336] text-white border-[#1E5336]' : 'bg-white text-[#1E5336] border-[#222222]/15'
                }`}
            >
              All Divisions
            </button>
            {(presentDivisionKeys.length > 0 ? presentDivisionKeys : OFFICIAL_6_DIVISIONS).map((divKey) => (
              <button
                key={divKey}
                onClick={() => setSelectedDivisionKey(divKey)}
                className={`px-3 py-1.5 text-xs font-bold uppercase border rounded ${selectedDivisionKey === divKey ? 'bg-[#1E5336] text-white border-[#1E5336]' : 'bg-white text-[#1E5336] border-[#222222]/15'
                  }`}
              >
                {divKey}
              </button>
            ))}
          </div>
        )}

        {/* Champion Banner */}
        {activeTournament?.championPairName && (
          <div className="rounded-xl border-2 border-[#E1A728] bg-linear-to-r from-[#FDFBF7] to-[#F7F3E9] p-6 text-center shadow-sm">
            <Award size={40} className="mx-auto text-[#E1A728] mb-1" />
            <span className="text-[10px] uppercase tracking-[0.18em] text-[#E1A728] font-black block">
              Official Tournament Champion
            </span>
            <h2 className="mt-1 font-serif text-3xl sm:text-4xl text-[#1E5336] font-bold">
              {activeTournament.championPairName}
            </h2>
            {activeTournament.championPlayers && activeTournament.championPlayers.length > 0 && (
              <p className="mt-1 text-xs text-[#6B756B]">{activeTournament.championPlayers.join(' & ')}</p>
            )}
          </div>
        )}

        {/* INDEPENDENT GROUP STAGE BRACKET BOXES & LIVE STANDINGS */}
        {visibleBoxes.length > 0 && (
          <div className="space-y-6">
            <div className="flex items-center gap-2 border-b border-[#222222]/10 pb-3">
              <Layers size={18} className="text-[#1E5336]" />
              <h2 className="font-serif text-2xl text-[#1E5336]">Group Stage Bracket Boxes & Standings</h2>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              {visibleBoxes.map((box) => {
                const boxMatches = matches
                  .filter(
                    (m) =>
                      m.bracketBoxId === box.id &&
                      (m.stage === 'group' || m.stage === 'decider' || m.round === 'Group' || m.round === 'Decider')
                  )
                  .sort((a, b) => a.matchNumber - b.matchNumber)
                const boxStandings = computeBracketStandings(box, pairsById, matches, rules)

                return (
                  <div key={box.id} className="border border-[#222222]/15 bg-[#FDFBF7] p-5 rounded-xl shadow-xs space-y-5">
                    <div className="flex items-center justify-between border-b border-[#222222]/10 pb-2">
                      <h3 className="font-serif text-xl font-bold text-[#1E5336]">
                        {box.name} · <span className="text-sm font-sans text-[#6B756B]">{box.divisionKey}</span>
                      </h3>
                      <span className="text-[10px] font-bold uppercase text-[#1E5336] bg-[#1E5336]/10 px-2.5 py-0.5 rounded">
                        Top {box.qualifiersCount || rules.qualifiersPerBracket} Qualify
                      </span>
                    </div>

                    {/* Standings Table */}
                    <div className="overflow-x-auto bg-white border border-[#222222]/10 rounded">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#1E5336] text-[#FDFBF7] text-[10px] uppercase font-bold">
                          <tr>
                            <th className="p-2">Rank</th>
                            <th className="p-2">Pair</th>
                            <th className="p-2 text-center">P</th>
                            <th className="p-2 text-center">W</th>
                            <th className="p-2 text-center">L</th>
                            <th className="p-2 text-center">Diff</th>
                            <th className="p-2 text-center">Pts</th>
                            <th className="p-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#222222]/10">
                          {boxStandings.map((r) => (
                            <tr key={r.pairId} className={r.qualified ? 'bg-emerald-50/50' : ''}>
                              <td className="p-2 font-mono font-bold text-[#1E5336]">#{r.rank}</td>
                              <td className="p-2 font-semibold">{r.pairLabel}</td>
                              <td className="p-2 text-center">{r.played}</td>
                              <td className="p-2 text-center font-bold text-emerald-700">{r.wins}</td>
                              <td className="p-2 text-center font-bold text-rose-700">{r.losses}</td>
                              <td className="p-2 text-center font-mono">{r.pointDiff > 0 ? `+${r.pointDiff}` : r.pointDiff}</td>
                              <td className="p-2 text-center font-mono font-bold text-[#1E5336]">{r.standingPoints}</td>
                              <td className="p-2">
                                {r.qualified ? (
                                  <span className="rounded bg-emerald-100 text-emerald-900 px-2 py-0.5 text-[9px] font-bold uppercase">
                                    Qualified ✓
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-[#6B756B]">Group</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Box Match Schedule & Results */}
                    {boxMatches.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] uppercase font-bold tracking-wider text-[#6B756B]">
                          {box.name} Match Schedule & Scores
                        </p>
                        <div className="divide-y divide-[#222222]/10 border border-[#222222]/10 bg-white rounded text-xs">
                          {boxMatches.map((m) => (
                            <div key={m.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="font-mono text-[10px] text-[#6B756B] mr-2">#{m.matchNumber}</span>
                                <span className={m.winner === m.team1 ? 'font-bold text-[#1E5336]' : ''}>{m.team1}</span>
                                <span className="mx-1.5 text-[#6B756B]">vs</span>
                                <span className={m.winner === m.team2 ? 'font-bold text-[#1E5336]' : ''}>{m.team2}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-[#1E5336]">
                                  {m.isBye ? 'BYE' : m.score1 !== undefined ? `${m.score1} – ${m.score2}` : `${m.court} · ${m.time}`}
                                </span>
                                <span className={`px-1.5 py-0.5 text-[9px] uppercase font-bold rounded ${m.status === 'completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-stone-600'
                                  }`}>
                                  {m.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* KNOCKOUT STAGE TREE */}
        <div>
          <div className="flex items-center gap-2 border-b border-[#222222]/10 pb-3 mb-4">
            <Swords size={18} className="text-[#1E5336]" />
            <h2 className="font-serif text-2xl text-[#1E5336]">Knockout Playoffs & Finals</h2>
          </div>

          {knockoutMatches.length === 0 ? (
            <div className="rounded-xl border border-[#222222]/15 bg-[#FDFBF7] p-12 text-center shadow-xs">
              <Trophy size={40} className="mx-auto text-[#E1A728] mb-3" />
              <h3 className="font-serif text-xl text-[#1E5336]">Knockout Matches Not Yet Generated</h3>
              <p className="mt-1 text-xs text-[#6B756B] max-w-md mx-auto">
                Top qualified pairs from each Group Stage bracket box will appear here once Tournament Administration advances the round.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto pb-8 pt-2">
              <div className="flex items-start gap-6 px-1" style={{ minWidth: `${roundsInOrder.length * 280}px` }}>
                {roundsInOrder.map((roundKey) => {
                  const roundMatches = knockoutMatches
                    .filter((m) => m.round === roundKey)
                    .sort((a, b) => a.matchNumber - b.matchNumber)
                  const isFinalRound = roundKey === 'Final'
                  const roundTitle = ROUND_NAMES[roundKey] || roundKey

                  return (
                    <div key={roundKey} className="flex-1 min-w-[260px] space-y-4">
                      <div
                        className={`text-center py-2.5 px-3 rounded-lg border text-[10px] uppercase tracking-[0.18em] font-black ${isFinalRound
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
      className={`rounded-xl border bg-[#FDFBF7] p-4 transition shadow-xs ${isFinal ? 'border-2 border-[#E1A728] ring-2 ring-[#E1A728]/10' : 'border-[#222222]/15'
        }`}
    >
      <div className="flex items-center justify-between text-[10px] text-[#6B756B] border-b border-[#222222]/10 pb-2 mb-2">
        <span className="font-semibold">{match.court || 'Before'} · {match.time || 'TBD'}</span>
        <span
          className={`px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold rounded ${isCompleted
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
        <div
          className={`flex items-center justify-between p-2 rounded ${match.winner === match.team1 && !isBye1 ? 'bg-[#1E5336]/10 font-bold text-[#1E5336]' : 'text-[#222222]'
            }`}
        >
          <span className="truncate max-w-[170px]">
            {match.homeSourceType === 'SLOT' && match.homeSourceRef && (
              <span className="mr-1.5 rounded bg-[#1E5336]/10 px-1 py-0.5 font-mono text-[9px] font-bold text-[#1E5336]">
                {match.homeSourceRef}
              </span>
            )}
            {match.team1}
          </span>
          <span className="font-serif font-extrabold text-sm text-[#222222]">
            {match.score1 !== undefined ? match.score1 : '—'}
          </span>
        </div>

        <div
          className={`flex items-center justify-between p-2 rounded ${match.winner === match.team2 && !isBye2 ? 'bg-[#1E5336]/10 font-bold text-[#1E5336]' : 'text-[#222222]'
            }`}
        >
          <span className="truncate max-w-[170px]">
            {match.awaySourceType === 'SLOT' && match.awaySourceRef && (
              <span className="mr-1.5 rounded bg-[#1E5336]/10 px-1 py-0.5 font-mono text-[9px] font-bold text-[#1E5336]">
                {match.awaySourceRef}
              </span>
            )}
            {match.team2}
          </span>
          <span className="font-serif font-extrabold text-sm text-[#222222]">
            {match.score2 !== undefined ? match.score2 : '—'}
          </span>
        </div>
      </div>

      {match.setScores && match.setScores.length > 0 && (
        <div className="mt-1.5 text-[10px] font-mono text-[#6B756B]">
          Sets: {match.setScores.map((s) => `${s.score1}-${s.score2}`).join(' · ')}
        </div>
      )}

      {isCompleted && match.winner && match.winner !== 'BYE' && (
        <div className="mt-2 border-t border-[#222222]/10 pt-2 text-[10px] font-bold text-[#1E5336]">
          Winner: {match.winner}
        </div>
      )}
    </div>
  )
}

export default function TournamentBracketPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F3F0EC] pt-24 text-center text-sm text-[#6B756B]">Loading Bracket...</div>}>
      <TournamentBracketContent />
    </Suspense>
  )
}
