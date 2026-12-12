'use client'

import { use, useMemo } from 'react'
import Link from 'next/link'
import { usePickleball } from '@/context/PickleballContext'
import { getPairDisplayName } from '@/lib/data'
import { buildDivisionKey, normalizeMainCategory } from '@/lib/tournament-engine'
import { ArrowLeft, Info, Trophy } from 'lucide-react'

export default function TournamentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params)
  const { tournaments } = usePickleball()

  const tournament = useMemo(
    () => tournaments.find((t) => t.id === resolvedParams.id) || tournaments[0],
    [tournaments, resolvedParams.id]
  )

  if (!tournament) {
    return (
      <div className="min-h-screen bg-[#F3F0EC] flex items-center justify-center p-6">
        <div className="text-center">
          <Trophy size={40} className="mx-auto text-[#E1A728] mb-2" />
          <h2 className="font-serif text-2xl font-bold text-[#1E5336]">Tournament Not Found</h2>
          <Link href="/tournaments" className="mt-3 inline-block text-xs font-bold text-[#1E5336] underline">
            Back to Tournaments
          </Link>
        </div>
      </div>
    )
  }

  const pairs = tournament.pairs || []

  return (
    <div className="min-h-screen bg-[#F3F0EC] pb-16">
      <div className="bg-[#1E5336] px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <Link href="/tournaments" className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#E1A728] hover:underline mb-4">
            <ArrowLeft size={14} /> Back to Tournaments
          </Link>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <span className="inline-block rounded-full bg-[#E1A728]/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#E1A728]">
                {tournament.type}
              </span>
              <h1 className="mt-2 font-serif text-3xl font-bold text-white sm:text-4xl lg:text-5xl">{tournament.name}</h1>
            </div>
            <Link
              href={`/tournaments/bracket?id=${encodeURIComponent(tournament.id)}`}
              className="rounded-xl bg-[#E1A728] px-6 py-3 text-sm font-bold text-[#111] hover:bg-[#c9901f] transition-all shrink-0"
            >
              View Live Bracket & Standings
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
        <div className="rounded-xl border border-[#1E5336]/20 bg-emerald-50 p-4 flex items-center gap-2.5 text-xs">
          <Info size={18} className="shrink-0 text-[#1E5336]" />
          <p className="text-[#111827]">
            <strong className="text-[#1E5336]">Display-Only Official View:</strong> Registrations and bracket assignments are managed exclusively by Tournament Administrators.
          </p>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-[#111] mb-4">
            Official Registered Fixed Pairs ({pairs.length})
          </h2>
          {pairs.length === 0 ? (
            <p className="text-xs text-[#6B756B]">No fixed pairs registered yet.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {pairs.map((p, idx) => {
                const divKey = p.divisionKey || buildDivisionKey(p.category || 'Beginner', p.division)
                return (
                  <div key={p.id} className="flex items-center justify-between rounded-xl bg-[#F3F0EC]/70 p-3 text-xs">
                    <div>
                      <p className="font-bold text-[#111]">#{idx + 1} · {getPairDisplayName(p)}</p>
                      <p className="text-[#6B756B]">
                        {p.player1} & {p.player2} · {normalizeMainCategory(p.category)}
                        {divKey ? ` · ${divKey}` : ''}
                        {p.bracketLabel ? ` · Bracket ${p.bracketLabel}` : ''}
                      </p>
                    </div>
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase bg-emerald-100 text-emerald-700">
                      {p.status}
                    </span>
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
