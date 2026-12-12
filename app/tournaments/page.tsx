'use client'

import React from 'react'
import Link from 'next/link'
import { usePickleball } from '@/context/PickleballContext'
import { Trophy, TrendingUp, Info } from 'lucide-react'

export default function TournamentsPage() {
  const { tournaments, clubTeams } = usePickleball()
  const publishedTournaments = tournaments.filter((t) => t.published !== false)

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#111827] pb-16">
      <section className="bg-[#111827] text-white px-6 py-12 shadow-xl border-b border-[#E1A728]/30">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E1A728]/40 bg-[#1F2937] px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#E1A728]">
                <Trophy size={14} /> Official Pickleball Competitive Portal
              </span>
              <h1 className="mt-2 font-serif text-4xl sm:text-5xl font-bold text-white">
                Pickleball Tournaments, Brackets & Standings
              </h1>
              <p className="mt-2 text-sm text-gray-300 max-w-2xl">
                View-only official tournament categories, divisions, independent bracket boxes, live standings, and championship brackets.
              </p>
            </div>

            <Link
              href="/tournaments/bracket"
              className="inline-flex items-center gap-2 rounded-xl bg-[#1E5336] px-5 py-3 text-xs font-bold uppercase tracking-wider text-white shadow hover:bg-[#153d27] transition shrink-0"
            >
              <TrendingUp size={16} className="text-[#E1A728]" />
              View Live Bracket & Standings
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-10 space-y-10">
        <div className="rounded-xl border border-[#1E5336]/20 bg-emerald-50 p-4 flex items-center gap-2.5 text-xs">
          <Info size={18} className="shrink-0 text-[#1E5336]" />
          <p className="text-[#111827]">
            <strong className="text-[#1E5336]">Display-Only Official Portal:</strong> Tournament pairs, division assignments, brackets, and scores are managed exclusively by authorized Administrators.
          </p>
        </div>

        <div>
          <div className="mb-6 flex items-center justify-between">
            <h2 className="font-serif text-2xl font-bold text-[#1E5336]">Official Pickleball Tournaments</h2>
            <span className="text-xs text-[#6B756B]">{publishedTournaments.length} Events Listed</span>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {publishedTournaments.map((t) => (
              <div key={t.id} className="rounded-2xl border border-[#111827]/10 bg-white p-6 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-4">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#1E5336]/10 px-2 py-0.5 text-[9px] font-extrabold uppercase text-[#1E5336]">
                        Pickleball
                      </span>
                      <span className="rounded bg-[#FDF6E7] px-2 py-0.5 text-[9px] font-bold uppercase text-[#C48E1A] border border-[#E1A728]/30">
                        Level: {t.selectedLevel || t.type || 'Beginner'}
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 text-[9px] font-extrabold uppercase rounded bg-emerald-100 text-emerald-800">
                      {t.status}
                    </span>
                  </div>

                  <h3 className="font-serif text-2xl font-bold text-[#111827]">{t.name}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#6B756B]">{t.description}</p>

                  {t.championPairName && (
                    <div className="mt-3 rounded border border-[#E1A728] bg-[#FDF6E7] px-3 py-2 text-xs font-bold text-[#1E5336]">
                      🏆 Champion: {t.championPairName}
                    </div>
                  )}

                  <div className="mt-6 border-t border-gray-100 pt-4 space-y-2 text-xs">
                    <div className="flex justify-between"><span className="text-[#6B756B]">Date & Time</span><span className="font-bold text-[#111827]">{t.date} · {t.time}</span></div>
                    <div className="flex justify-between"><span className="text-[#6B756B]">Location</span><span>{t.location}</span></div>
                    <div className="flex justify-between"><span className="text-[#6B756B]">Fixed Pairs</span><span className="font-bold text-[#111827]">{t.pairs?.length || t.registeredTeams || 0}</span></div>
                  </div>
                </div>

                <div className="mt-6 border-t border-gray-100 pt-4 flex gap-3">
                  <Link
                    href={`/tournaments/${t.id}`}
                    className="flex-1 rounded-lg border border-[#1E5336] py-2.5 text-center text-xs font-bold uppercase tracking-wider text-[#1E5336] hover:bg-[#1E5336] hover:text-white transition"
                  >
                    View Pairs & Divisions
                  </Link>
                  <Link
                    href={`/tournaments/bracket?id=${encodeURIComponent(t.id)}`}
                    className="flex-1 rounded-lg bg-[#E1A728] py-2.5 text-center text-xs font-bold uppercase tracking-wider text-[#111827] hover:bg-[#c48e1a] transition"
                  >
                    View Bracket
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>

        {clubTeams.length > 0 && (
          <div className="rounded-2xl border border-[#111827]/10 bg-white p-6 shadow-sm">
            <h2 className="font-serif text-2xl font-bold text-[#1E5336] border-b border-gray-100 pb-4">
              Registered Club Team Slots (View Only)
            </h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {clubTeams.map((club) => (
                <div key={club.id} className="rounded-xl border border-gray-100 bg-[#F3F0EC]/60 p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-2xl shadow-sm">
                        {club.logoBadge}
                      </span>
                      <div>
                        <h3 className="font-serif text-lg font-bold text-[#111827]">{club.name}</h3>
                        <span className="text-[10px] font-bold text-[#6B756B]">Pickleball Club</span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 border-t border-gray-200/60 pt-3 text-xs space-y-1.5">
                    <p><strong className="text-gray-600">Record:</strong> {club.wins} Wins - {club.losses} Losses</p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {club.squadMembers.map((m, idx) => (
                        <span key={idx} className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-[#111827] border border-gray-200">
                          {m}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
