'use client'

import React, { useState, useMemo } from 'react'
import Link from 'next/link'
import { usePickleball } from '@/context/PickleballContext'
import { type PlayerStat } from '@/lib/data'
import {
  Users,
  Plus,
  ArrowLeft,
  Search,
  Trophy,
  Flame,
  Award,
  Edit,
  Trash2,
  CheckCircle2,
  TrendingUp,
  Percent,
  ShieldCheck,
  ExternalLink,
  X,
} from 'lucide-react'

export default function AdminPlayersPage() {
  const {
    playerStats,
    aiQueuePlayers,
    addPlayerToAIQueue,
    updatePlayerWinsLosses,
    adjustPlayerWins,
    adjustPlayerLosses,
    removePlayerFromAIQueue,
  } = usePickleball()

  const [search, setSearch] = useState('')
  const [filterLevel, setFilterLevel] = useState('All')
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [editingPlayer, setEditingPlayer] = useState<PlayerStat | null>(null)
  const [viewingPlayerId, setViewingPlayerId] = useState<{ name: string; idUrl: string } | null>(null)

  // Add form state
  const [newName, setNewName] = useState('')
  const [newRating, setNewRating] = useState(3.5)
  const [newWins, setNewWins] = useState(0)
  const [newLosses, setNewLosses] = useState(0)
  const [newPoints, setNewPoints] = useState(50)
  const [newPartner, setNewPartner] = useState('')

  // Edit form state
  const [editWins, setEditWins] = useState(0)
  const [editLosses, setEditLosses] = useState(0)
  const [editPoints, setEditPoints] = useState(0)

  // Merge playerStats with aiQueuePlayers
  const mergedPlayers = useMemo(() => {
    const map = new Map<string, PlayerStat>()

    playerStats.forEach((p) => {
      map.set(p.name.toLowerCase().trim(), { ...p })
    })

    aiQueuePlayers.forEach((qp) => {
      const cleanName = qp.name.toLowerCase().trim()
      if (!map.has(cleanName)) {
        const totalGames = (qp.wins || 0) + (qp.losses || 0)
        const winRate = totalGames > 0 ? Math.round(((qp.wins || 0) / totalGames) * 100) : 0
        map.set(cleanName, {
          id: qp.id,
          name: qp.name,
          sport: qp.sport || 'Pickleball',
          wins: qp.wins || 0,
          losses: qp.losses || 0,
          winRate,
          pointDiff: (qp.wins || 0) * 3 - (qp.losses || 0) * 2,
          streak: (qp.wins || 0) > (qp.losses || 0) ? 2 : 0,
          points: qp.points || 0,
          rank: map.size + 1,
          rating: 3.5,
          recentMatches: [],
        })
      }
    })

    return Array.from(map.values()).sort((a, b) => (b.points || 0) - (a.points || 0) || b.wins - a.wins)
  }, [playerStats, aiQueuePlayers])

  const filteredPlayers = useMemo(() => {
    return mergedPlayers.filter((p) => {
      const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase())
      return matchesSearch
    })
  }, [mergedPlayers, search])

  // Summary Metrics
  const totalPlayers = mergedPlayers.length
  const totalPoints = mergedPlayers.reduce((acc, p) => acc + (p.points || 0), 0)
  const totalWins = mergedPlayers.reduce((acc, p) => acc + p.wins, 0)
  const activeInQueue = aiQueuePlayers.length

  const handleOpenAdd = () => {
    setNewName('')
    setNewRating(3.5)
    setNewWins(0)
    setNewLosses(0)
    setNewPoints(50)
    setNewPartner('')
    setIsAddModalOpen(true)
  }

  const handleSaveAdd = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) return

    addPlayerToAIQueue(
      newName.trim(),
      'Pickleball',
      newWins,
      newLosses,
      newPoints,
      newPartner ? newPartner.trim() : undefined
    )

    // Also persist via API
    fetch('/api/pickleball/players', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newName.trim(),
        rating: newRating,
        wins: newWins,
        losses: newLosses,
        points: newPoints,
      }),
    }).catch(() => {})

    setIsAddModalOpen(false)
  }

  const handleOpenEdit = (player: PlayerStat) => {
    setEditingPlayer(player)
    setEditWins(player.wins)
    setEditLosses(player.losses)
    setEditPoints(player.points || 0)
  }

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingPlayer) return

    updatePlayerWinsLosses(editingPlayer.id, editWins, editLosses)

    fetch('/api/pickleball/players', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: editingPlayer.id,
        name: editingPlayer.name,
        wins: editWins,
        losses: editLosses,
        points: editPoints,
      }),
    }).catch(() => {})

    setEditingPlayer(null)
  }

  const handleDelete = (id: string, name: string) => {
    if (confirm(`Are you sure you want to remove player "${name}"?`)) {
      removePlayerFromAIQueue(id)
      fetch(`/api/pickleball/players?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {})
    }
  }

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pb-16">
      {/* Subheader */}
      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-6 py-8">
        <div className="mx-auto max-w-7xl">
          <Link
            href="/admin/dashboard"
            className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#1E5336] hover:underline mb-2"
          >
            <ArrowLeft size={14} /> Back to Dashboard
          </Link>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-[#E1A728]">Pickleball Management</p>
              <h1 className="mt-1 font-serif text-4xl text-[#1E5336]">Player Directory & Stats</h1>
              <p className="mt-1 text-xs text-[#6B756B]">
                Track player performance ratings, skill levels, match records, rankings, and active tournament participants.
              </p>
            </div>
            <button
              onClick={handleOpenAdd}
              className="bg-[#1E5336] text-white px-5 py-3 text-xs font-bold uppercase tracking-wider hover:bg-[#153b26] transition flex items-center gap-2 shadow-sm rounded-sm"
            >
              <Plus size={16} /> Register New Player
            </button>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-8">
        {/* Stat Cards */}
        <div className="mb-8 grid gap-4 sm:grid-cols-4">
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Registered Players</p>
            <p className="mt-2 font-serif text-3xl text-[#1E5336]">{totalPlayers}</p>
            <p className="mt-1 text-xs text-[#6B756B]">In active database</p>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Total Matches Won</p>
            <p className="mt-2 font-serif text-3xl text-[#E1A728]">{totalWins}</p>
            <p className="mt-1 text-xs text-[#6B756B]">Across all sessions</p>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Cumulative Points</p>
            <p className="mt-2 font-serif text-3xl text-emerald-800">{totalPoints}</p>
            <p className="mt-1 text-xs text-[#6B756B]">Leaderboard ranking score</p>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Active in Open Play</p>
            <p className="mt-2 font-serif text-3xl text-blue-800">{activeInQueue}</p>
            <p className="mt-1 text-xs text-[#6B756B]">Currently queued or paired</p>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FDFBF7] p-4 border border-[#222222]/15 shadow-sm">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 text-[#6B756B]" size={16} />
            <input
              type="text"
              placeholder="Search players by name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-white border border-[#222222]/20 pl-9 pr-4 py-2 text-xs outline-none focus:border-[#1E5336]"
            />
          </div>
          <span className="text-xs text-[#6B756B] font-bold">
            Showing {filteredPlayers.length} players
          </span>
        </div>

        {/* Players Table */}
        <div className="border border-[#222222]/15 bg-[#FDFBF7] shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#222222]/10 bg-[#F3F0EC] text-[#6B756B] uppercase font-bold tracking-wider">
                <tr>
                  <th className="p-4">Rank</th>
                  <th className="p-4">Player Name</th>
                  <th className="p-4">Rating</th>
                  <th className="p-4 text-center">Wins</th>
                  <th className="p-4 text-center">Losses</th>
                  <th className="p-4 text-center">Win Rate</th>
                  <th className="p-4 text-center">Points</th>
                  <th className="p-4 text-center">Quick Adjust</th>
                  <th className="p-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222222]/10">
                {filteredPlayers.map((player, idx) => {
                  const totalGames = player.wins + player.losses
                  const winRate = totalGames > 0 ? Math.round((player.wins / totalGames) * 100) : 0

                  const matchedQueue = aiQueuePlayers.find((q) => q.name.toLowerCase().trim() === player.name.toLowerCase().trim())
                  const idUrl = (player as any).validIdUrl || matchedQueue?.validIdUrl || matchedQueue?.photo

                  return (
                    <tr key={player.id || idx} className="hover:bg-amber-50/20">
                      <td className="p-4 font-mono font-bold text-[#1E5336]">
                        {idx === 0 ? '🥇 #1' : idx === 1 ? '🥈 #2' : idx === 2 ? '🥉 #3' : `#${idx + 1}`}
                      </td>
                      <td className="p-4 font-bold text-[#222222]">
                        <div className="flex items-center gap-2">
                          <span>{player.name}</span>
                          {idUrl ? (
                            <button
                              type="button"
                              onClick={() => setViewingPlayerId({ name: player.name, idUrl })}
                              className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800 hover:bg-emerald-200 shadow-2xs"
                              title="Inspect verified government ID"
                            >
                              <ShieldCheck size={10} /> View ID
                            </button>
                          ) : (
                            <span className="text-[9px] text-gray-400 font-normal italic">No ID</span>
                          )}
                        </div>
                        <span className="block text-[10px] font-normal text-[#6B756B]">
                          Pickleball Athlete
                        </span>
                      </td>
                      <td className="p-4">
                        <span className="border border-[#1E5336]/30 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#1E5336] rounded">
                          {player.rating ? player.rating.toFixed(1) : '3.5'} DUPR
                        </span>
                      </td>
                      <td className="p-4 text-center font-bold text-emerald-800">{player.wins}</td>
                      <td className="p-4 text-center font-bold text-rose-800">{player.losses}</td>
                      <td className="p-4 text-center font-semibold text-[#6B756B]">
                        {winRate}%
                      </td>
                      <td className="p-4 text-center font-mono font-bold text-[#1E5336]">
                        {player.points || 0} pts
                      </td>
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => adjustPlayerWins(player.id, 1)}
                            className="bg-emerald-100 hover:bg-emerald-200 text-emerald-800 px-2 py-0.5 font-bold rounded text-[10px]"
                            title="Add Win"
                          >
                            +W
                          </button>
                          <button
                            onClick={() => adjustPlayerLosses(player.id, 1)}
                            className="bg-rose-100 hover:bg-rose-200 text-rose-800 px-2 py-0.5 font-bold rounded text-[10px]"
                            title="Add Loss"
                          >
                            +L
                          </button>
                        </div>
                      </td>
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => handleOpenEdit(player)}
                            className="rounded bg-blue-600 p-1.5 text-white hover:bg-blue-700 transition"
                            title="Edit Player Stats"
                          >
                            <Edit size={13} />
                          </button>
                          <button
                            onClick={() => handleDelete(player.id, player.name)}
                            className="rounded bg-red-600 p-1.5 text-white hover:bg-red-700 transition"
                            title="Remove Player"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Add Player Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3 mb-4">
              <h3 className="font-serif text-2xl text-[#1E5336]">Register New Player</h3>
              <button onClick={() => setIsAddModalOpen(false)} className="font-bold text-gray-500">✕</button>
            </div>

            <form onSubmit={handleSaveAdd} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Full Name</label>
                <input
                  type="text"
                  placeholder="e.g. Rafael Cruz"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full border border-[#222222]/20 p-2.5 bg-white text-[#222222] outline-none font-bold"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">DUPR Rating</label>
                  <input
                    type="number"
                    step="0.1"
                    min="1.0"
                    max="6.0"
                    value={newRating}
                    onChange={(e) => setNewRating(Number(e.target.value))}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white text-[#222222] outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Initial Points</label>
                  <input
                    type="number"
                    value={newPoints}
                    onChange={(e) => setNewPoints(Number(e.target.value))}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white text-[#222222] outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Wins</label>
                  <input
                    type="number"
                    min="0"
                    value={newWins}
                    onChange={(e) => setNewWins(Number(e.target.value))}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white text-[#222222] outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Losses</label>
                  <input
                    type="number"
                    min="0"
                    value={newLosses}
                    onChange={(e) => setNewLosses(Number(e.target.value))}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white text-[#222222] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Preferred Partner (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Maria Santos"
                  value={newPartner}
                  onChange={(e) => setNewPartner(e.target.value)}
                  className="w-full border border-[#222222]/20 p-2.5 bg-white text-[#222222] outline-none"
                />
              </div>

              <div className="pt-4 border-t border-[#222222]/10 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="border border-[#222222]/20 px-4 py-2 font-bold uppercase text-[#6B756B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-[#1E5336] text-white px-5 py-2 font-bold uppercase tracking-wider hover:bg-[#153b26]"
                >
                  Save Player
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Player Modal */}
      {editingPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3 mb-4">
              <h3 className="font-serif text-2xl text-[#1E5336]">Edit Stats: {editingPlayer.name}</h3>
              <button onClick={() => setEditingPlayer(null)} className="font-bold text-gray-500">✕</button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Wins</label>
                  <input
                    type="number"
                    min="0"
                    value={editWins}
                    onChange={(e) => setEditWins(Number(e.target.value))}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white text-[#222222] outline-none font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Losses</label>
                  <input
                    type="number"
                    min="0"
                    value={editLosses}
                    onChange={(e) => setEditLosses(Number(e.target.value))}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white text-[#222222] outline-none font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Leaderboard Points</label>
                <input
                  type="number"
                  value={editPoints}
                  onChange={(e) => setEditPoints(Number(e.target.value))}
                  className="w-full border border-[#222222]/20 p-2.5 bg-white text-[#222222] outline-none"
                />
              </div>

              <div className="pt-4 border-t border-[#222222]/10 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPlayer(null)}
                  className="border border-[#222222]/20 px-4 py-2 font-bold uppercase text-[#6B756B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-[#1E5336] text-white px-5 py-2 font-bold uppercase tracking-wider hover:bg-[#153b26]"
                >
                  Update Stats
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Player Valid ID Modal */}
      {viewingPlayerId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="w-full max-w-xl rounded-xl border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <ShieldCheck size={20} className="text-[#1E5336]" />
                <div>
                  <h3 className="font-serif text-xl font-bold text-[#1E5336]">
                    Player Government ID
                  </h3>
                  <p className="text-xs text-[#6B756B]">
                    Player: <strong className="text-[#222222]">{viewingPlayerId.name}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingPlayerId(null)}
                className="rounded p-1 text-gray-500 hover:bg-gray-200 hover:text-black transition"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
              <div className="rounded-lg border border-gray-200 bg-black/5 p-2 flex items-center justify-center max-h-[60vh] overflow-hidden">
                <img
                  src={viewingPlayerId.idUrl}
                  alt={`Government ID of ${viewingPlayerId.name}`}
                  className="max-h-[55vh] max-w-full rounded object-contain shadow-sm"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <a
                  href={viewingPlayerId.idUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E5336] hover:underline"
                >
                  <ExternalLink size={14} /> Open Full Size in New Tab
                </a>

                <button
                  type="button"
                  onClick={() => setViewingPlayerId(null)}
                  className="rounded-md bg-[#1E5336] px-5 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#153d27]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
