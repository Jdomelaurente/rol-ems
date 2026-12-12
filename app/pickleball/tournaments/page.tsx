'use client'

import React from 'react'
import Link from 'next/link'
import { usePickleball } from '@/context/PickleballContext'
import { TrendingUp, Info, Trophy } from 'lucide-react'
import Navbar from '@/components/layout/Navbar'
import TournamentTabs from '@/components/tournament/TournamentTabs'

export default function TournamentsPage() {
  const { tournaments, clubTeams } = usePickleball()

  const publishedTournaments = tournaments.filter((t) => t.published !== false)

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pt-[64px] pb-16">
      <Navbar />

      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-6 py-10">
        <div className="mx-auto max-w-7xl">
          <p className="text-xs uppercase tracking-[0.18em] text-[#E1A728]">Competitive Calendar</p>
          <h1 className="mt-2 font-serif text-4xl text-[#1E5336] sm:text-5xl">Tournaments, Brackets & Standings</h1>
          <p className="mt-2 text-sm text-[#6B756B]">
            Official tournament divisions, independent bracket boxes, live match scores, standings, and championship progress.
          </p>
          <div className="mt-5">
            <Link
              href="/pickleball/tournaments/bracket"
              className="inline-flex items-center gap-2 bg-[#1E5336] px-5 py-3 text-[10px] uppercase tracking-[0.16em] font-bold text-[#FDFBF7] hover:bg-[#153d27]"
            >
              <TrendingUp size={14} /> View Live Brackets & Standings
            </Link>
          </div>
        </div>
      </section>

      <TournamentTabs currentTab="tournaments" />

      <div className="mx-auto max-w-7xl px-6 py-8 space-y-10">
        {/* Display-Only Official Notice */}
        <div className="rounded-xl border border-[#1E5336]/20 bg-linear-to-r from-emerald-50 to-[#FDFBF7] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs">
          <div className="flex items-center gap-2.5 text-[#1E5336]">
            <Info size={18} className="shrink-0 text-[#1E5336]" />
            <p className="font-medium text-[#222222]">
              <strong className="text-[#1E5336]">Display-Only Official Portal:</strong> Tournament pairs, division roulette, bracket boxes, match schedules, and scores are managed exclusively by authorized Tournament Administrators.
            </p>
          </div>
        </div>

        <div>
          <div className="mb-6 flex items-end justify-between border-b border-[#222222]/10 pb-4">
            <h2 className="font-serif text-2xl text-[#1E5336]">Official Tournaments</h2>
            <span className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">{publishedTournaments.length} Events</span>
          </div>

          {publishedTournaments.length === 0 ? (
            <div className="border border-[#222222]/10 bg-[#FDFBF7] p-12 text-center">
              <Trophy size={36} className="mx-auto text-[#E1A728] mb-2" />
              <p className="font-serif text-lg text-[#1E5336]">No Published Tournaments Available</p>
              <p className="text-xs text-[#6B756B] mt-1">Check back soon for upcoming club and division events.</p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              {publishedTournaments.map((t) => (
                <div key={t.id} className="flex flex-col justify-between border border-[#222222]/10 bg-[#FDFBF7] p-6">
                  <div>
                    <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3 mb-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="border border-[#1E5336]/20 px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold text-[#1E5336]">
                          Pickleball
                        </span>
                        <span className="border border-[#1E5336]/30 bg-[#1E5336]/10 px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold text-[#1E5336] rounded">
                          Level: {t.selectedLevel || t.type || 'Beginner'}
                        </span>
                        <span className="border border-[#E1A728]/30 px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold text-[#E1A728]">
                          {t.bracketFormat || 'Group + Knockout'}
                        </span>
                      </div>
                      <span className="border border-[#1E5336]/20 px-2.5 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold text-[#1E5336]">
                        {t.status}
                      </span>
                    </div>

                    <h3 className="font-serif text-2xl text-[#1E5336]">{t.name}</h3>
                    <p className="mt-2 text-xs leading-5 text-[#6B756B]">{t.description}</p>

                    {t.championPairName && (
                      <div className="mt-3 rounded border border-[#E1A728] bg-[#FDF6E7] px-3 py-2 text-xs font-bold text-[#1E5336]">
                        🏆 Champion: {t.championPairName}
                      </div>
                    )}

                    <div className="mt-6 border-t border-[#222222]/10 pt-4 space-y-2 text-xs">
                      <div className="flex justify-between"><span className="text-[#6B756B]">Selected Level</span><span className="font-bold text-[#1E5336]">{t.selectedLevel || t.type || 'Beginner'}</span></div>
                      <div className="flex justify-between"><span className="text-[#6B756B]">Date & Time</span><span className="font-bold text-[#222222]">{t.date} · {t.time}</span></div>
                      <div className="flex justify-between"><span className="text-[#6B756B]">Location</span><span className="font-bold text-[#222222]">{t.location}</span></div>
                      <div className="flex justify-between"><span className="text-[#6B756B]">Registered Pairs</span><span className="font-bold text-[#222222]">{t.pairs?.length || t.registeredTeams || 0}</span></div>
                    </div>
                  </div>

                  <div className="mt-6 flex gap-3 border-t border-[#222222]/10 pt-4">
                    <Link
                      href={`/pickleball/tournaments/${t.id}`}
                      className="flex-1 border border-[#1E5336] py-2.5 text-center text-[10px] uppercase tracking-[0.14em] font-bold text-[#1E5336] hover:bg-[#1E5336] hover:text-[#FDFBF7]"
                    >
                      View Divisions & Pairs
                    </Link>
                    <Link
                      href={`/pickleball/tournaments/bracket?id=${encodeURIComponent(t.id)}`}
                      className="flex-1 bg-[#E1A728] py-2.5 text-center text-[10px] uppercase tracking-[0.14em] font-bold text-[#1E5336] hover:bg-[#c48e1a]"
                    >
                      View Bracket & Standings
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {clubTeams.length > 0 && (
          <div className="border border-[#222222]/10 bg-[#FDFBF7] p-6">
            <div className="border-b border-[#222222]/10 pb-4">
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#E1A728]">Squad Roster System</p>
              <h2 className="mt-1 font-serif text-2xl text-[#1E5336]">Registered Club Team Slots (View Only)</h2>
            </div>

            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {clubTeams.map((club) => (
                <div key={club.id} className="border border-[#222222]/10 bg-[#F3F0EC] p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center border border-[#222222]/10 bg-[#FDFBF7] text-xl">
                        {club.logoBadge}
                      </span>
                      <div>
                        <h3 className="font-serif text-lg text-[#1E5336]">{club.name}</h3>
                        <span className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Pickleball Club</span>
                      </div>
                    </div>
                    <span className="border border-[#1E5336]/20 px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold text-[#1E5336]">
                      {club.status}
                    </span>
                  </div>

                  <div className="mt-4 border-t border-[#222222]/10 pt-3 text-xs space-y-1.5">
                    <p><strong className="text-[#6B756B]">Captain:</strong> {club.captain}</p>
                    <p><strong className="text-[#6B756B]">Record:</strong> {club.wins} W - {club.losses} L</p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {club.squadMembers.map((m, idx) => (
                        <span key={idx} className="border border-[#222222]/10 bg-[#FDFBF7] px-2 py-0.5 text-[10px] font-semibold text-[#222222]">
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
