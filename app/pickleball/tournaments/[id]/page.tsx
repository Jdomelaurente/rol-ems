'use client'

import { use, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePickleball } from '@/context/PickleballContext'
import { OFFICIAL_6_DIVISIONS, getPairDisplayName } from '@/lib/data'
import { buildDivisionKey, normalizeMainCategory, computeBracketStandings, DEFAULT_SCORING_RULES } from '@/lib/tournament-engine'
import Navbar from '@/components/layout/Navbar'
import { ArrowLeft, Info, Award, Trophy } from 'lucide-react'

export default function TournamentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params)
  const { tournaments, bracketMatches } = usePickleball()

  const tournament = useMemo(
    () => tournaments.find((t) => t.id === resolvedParams.id) || tournaments[0],
    [tournaments, resolvedParams.id]
  )

  const [selectedDiv, setSelectedDiv] = useState<string>('ALL')

  if (!tournament) {
    return (
      <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pt-[64px] pb-16">
        <Navbar />
        <div className="mx-auto max-w-4xl px-6 py-16 text-center">
          <Trophy size={40} className="mx-auto text-[#E1A728] mb-3" />
          <h1 className="font-serif text-3xl text-[#1E5336]">Tournament Not Found</h1>
          <Link href="/pickleball/tournaments" className="mt-4 inline-block text-xs font-bold text-[#1E5336] underline">
            Back to Tournaments
          </Link>
        </div>
      </div>
    )
  }

  const pairs = tournament.pairs || []
  const boxes = tournament.bracketBoxes || []
  const rules = { ...DEFAULT_SCORING_RULES, ...(tournament.scoringRules || {}) }
  const pairsById = new Map(pairs.map((p) => [p.id, p]))
  const matches = bracketMatches.filter((m) => m.tournamentId === tournament.id)

  const filteredPairs =
    selectedDiv === 'ALL'
      ? pairs
      : pairs.filter((p) => (p.divisionKey || buildDivisionKey(p.category || 'Beginner', p.division)) === selectedDiv)

  const filteredBoxes =
    selectedDiv === 'ALL' ? boxes : boxes.filter((b) => b.divisionKey === selectedDiv)

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pt-[64px] pb-16">
      <Navbar />

      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-6 py-10">
        <div className="mx-auto max-w-6xl">
          <Link
            href="/pickleball/tournaments"
            className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.14em] font-bold text-[#E1A728] hover:text-[#1E5336] mb-4"
          >
            <ArrowLeft size={12} /> Back to Tournaments
          </Link>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-[#E1A728]">Selected Level: {tournament.selectedLevel || tournament.type}</p>
              <h1 className="mt-2 font-serif text-4xl text-[#1E5336] sm:text-5xl">{tournament.name}</h1>
              <span className="mt-2 inline-block border border-[#222222]/15 bg-[#FDFBF7] px-2.5 py-1 text-[9px] uppercase tracking-[0.12em] font-bold text-[#6B756B]">
                Display-Only Official View · {pairs.length} Fixed Pairs
              </span>
            </div>
            <Link
              href={`/pickleball/tournaments/bracket?id=${encodeURIComponent(tournament.id)}`}
              className="bg-[#1E5336] px-6 py-3 text-[10px] uppercase tracking-[0.16em] font-bold text-[#FDFBF7] hover:bg-[#153d27] shrink-0"
            >
              View Live Brackets & Standings →
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-6 py-8 space-y-8">
        <div className="rounded-xl border border-[#1E5336]/20 bg-linear-to-r from-emerald-50 to-[#FDFBF7] p-4 flex items-center gap-2.5 text-xs">
          <Info size={18} className="shrink-0 text-[#1E5336]" />
          <p className="text-[#222222]">
            <strong className="text-[#1E5336]">Read-Only Official Roster:</strong> Pair registrations, division assignments, and bracket boxes are managed by authorized Tournament Administrators.
          </p>
        </div>

        {tournament.championPairName && (
          <div className="rounded-xl border-2 border-[#E1A728] bg-[#FDF6E7] p-6 text-center">
            <Award size={36} className="mx-auto text-[#E1A728] mb-1" />
            <span className="text-[10px] uppercase font-bold tracking-[0.18em] text-[#b8850f]">Official Champion</span>
            <h2 className="font-serif text-3xl text-[#1E5336] font-bold mt-1">{tournament.championPairName}</h2>
          </div>
        )}

        {/* Division Filter (shown only when tournament contains multiple divisions) */}
        {(() => {
          const present = new Set(pairs.map((p) => p.divisionKey || buildDivisionKey(p.category || 'Beginner', p.division)).filter(Boolean) as string[])
          if (present.size <= 1) return null
          return (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setSelectedDiv('ALL')}
                className={`px-3 py-1.5 text-xs font-bold uppercase border rounded ${
                  selectedDiv === 'ALL' ? 'bg-[#1E5336] text-white border-[#1E5336]' : 'bg-white text-[#1E5336] border-[#222222]/15'
                }`}
              >
                All Divisions ({pairs.length})
              </button>
              {Array.from(present).map((d) => {
                const count = pairs.filter((p) => (p.divisionKey || buildDivisionKey(p.category || 'Beginner', p.division)) === d).length
                return (
                  <button
                    key={d}
                    onClick={() => setSelectedDiv(d)}
                    className={`px-3 py-1.5 text-xs font-bold uppercase border rounded ${
                      selectedDiv === d ? 'bg-[#1E5336] text-white border-[#1E5336]' : 'bg-white text-[#1E5336] border-[#222222]/15'
                    }`}
                  >
                    {d} ({count})
                  </button>
                )
              })}
            </div>
          )
        })()}

        {/* Registered Fixed Pairs (Read-Only) */}
        <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6">
          <h2 className="font-serif text-2xl text-[#1E5336] mb-4">
            Official Fixed Pairs ({filteredPairs.length})
          </h2>
          {filteredPairs.length === 0 ? (
            <p className="text-xs text-[#6B756B] py-4">No fixed pairs assigned to this division yet.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredPairs.map((p, idx) => {
                const divKey = p.divisionKey || buildDivisionKey(p.category || 'Beginner', p.division)
                return (
                  <div key={p.id} className="border border-[#222222]/10 bg-white p-4 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#1E5336]">#{idx + 1} · {getPairDisplayName(p)}</span>
                      <span className="border px-2 py-0.5 text-[9px] font-bold uppercase text-[#1E5336]">
                        {p.status}
                      </span>
                    </div>
                    <p className="text-[#6B756B]">{p.player1} & {p.player2}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <span className="bg-[#F3F0EC] px-2 py-0.5 text-[10px] font-bold">
                        {normalizeMainCategory(p.category)}
                      </span>
                      {divKey && (
                        <span className="bg-emerald-50 text-emerald-900 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold">
                          {divKey}
                        </span>
                      )}
                      {p.bracketLabel && (
                        <span className="bg-[#1E5336] text-white px-2 py-0.5 text-[10px] font-bold">
                          Bracket {p.bracketLabel}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Bracket Box Standings Preview */}
        {filteredBoxes.length > 0 && (
          <div className="space-y-4">
            <h2 className="font-serif text-2xl text-[#1E5336]">Bracket Box Standings</h2>
            <div className="grid gap-6 md:grid-cols-2">
              {filteredBoxes.map((box) => {
                const rows = computeBracketStandings(box, pairsById, matches, rules)
                return (
                  <div key={box.id} className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
                    <div className="flex items-center justify-between border-b border-[#222222]/10 pb-2 mb-3">
                      <h3 className="font-serif text-lg font-bold text-[#1E5336]">{box.name} ({box.divisionKey})</h3>
                      <span className="text-[10px] font-bold uppercase text-[#6B756B]">{box.pairIds.length} Pairs</span>
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F3F0EC] text-[10px] uppercase font-bold text-[#6B756B]">
                        <tr>
                          <th className="p-2">#</th>
                          <th className="p-2">Pair</th>
                          <th className="p-2 text-center">W-L</th>
                          <th className="p-2 text-center">Diff</th>
                          <th className="p-2 text-center">Pts</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#222222]/10 bg-white">
                        {rows.map((r) => (
                          <tr key={r.pairId} className={r.qualified ? 'bg-emerald-50/50' : ''}>
                            <td className="p-2 font-bold text-[#1E5336]">{r.rank}</td>
                            <td className="p-2 font-semibold">
                              {r.pairLabel}
                              {r.qualified && <span className="ml-1.5 text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded font-bold">Q</span>}
                            </td>
                            <td className="p-2 text-center">{r.wins}-{r.losses}</td>
                            <td className="p-2 text-center">{r.pointDiff > 0 ? `+${r.pointDiff}` : r.pointDiff}</td>
                            <td className="p-2 text-center font-bold text-[#1E5336]">{r.standingPoints}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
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
