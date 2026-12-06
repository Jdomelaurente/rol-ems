'use client'

import React, { useState, useMemo } from 'react'
import { usePickleball } from '@/context/PickleballContext'
import { type PlayerStat } from '@/lib/data'
import {
  Plus,
  Search,
  Edit,
  Trash2,
  ShieldCheck,
  ExternalLink,
  X,
} from 'lucide-react'
import AdminPageHeader, {
  adminPrimaryButton,
  adminSecondaryButton,
} from '@/components/admin/AdminPageHeader'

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
    <div className="min-h-screen bg-[#F3F0EC] pb-16 text-[#222222]">
      <AdminPageHeader
        eyebrow="Pickleball · Player desk"
        title="Player directory & stats"
        description="Track ratings, skill levels, match records, rankings, and active tournament participants."
        actions={
          <button onClick={handleOpenAdd} className={adminPrimaryButton}>
            <Plus size={14} /> Register new player
          </button>
        }
      />

      <div className="mx-auto max-w-7xl px-6 py-8">
        {/* Stat Cards */}
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Registered Players</p>
            <p className="mt-1 font-serif text-3xl text-[#1E5336]">{totalPlayers}</p>
            <p className="mt-1 text-[10px] text-[#6B756B]">In active database</p>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Total Matches Won</p>
            <p className="mt-1 font-serif text-3xl text-[#E1A728]">{totalWins}</p>
            <p className="mt-1 text-[10px] text-[#6B756B]">Across all sessions</p>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Cumulative Points</p>
            <p className="mt-1 font-serif text-3xl text-[#1E5336]">{totalPoints}</p>
            <p className="mt-1 text-[10px] text-[#6B756B]">Leaderboard ranking score</p>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Active in Open Play</p>
            <p className="mt-1 font-serif text-3xl text-[#222222]">{activeInQueue}</p>
            <p className="mt-1 text-[10px] text-[#6B756B]">Currently queued or paired</p>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="mb-4 flex flex-col justify-between gap-4 border border-[#222222]/15 bg-[#FDFBF7] p-4 sm:flex-row sm:items-center">
          <label className="flex flex-1 items-center gap-2 border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2">
            <Search size={14} className="text-[#6B756B]" />
            <input
              type="text"
              placeholder="Search players by name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-transparent text-xs outline-none placeholder:text-[#6B756B]/60"
            />
          </label>
          <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B756B]">
            Showing {filteredPlayers.length} players
          </span>
        </div>

        {/* Players Table */}
        <div className="overflow-hidden border border-[#222222]/15 bg-[#FDFBF7]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#222222]/10 bg-[#F3F0EC]/60 text-[10px] uppercase tracking-[0.12em] text-[#6B756B]">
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
                    <tr key={player.id || idx} className="transition hover:bg-[#F3F0EC]/50">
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
                              className="inline-flex items-center gap-0.5 border border-[#1E5336]/30 bg-[#1E5336]/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-[#1E5336] transition hover:bg-[#1E5336] hover:text-[#FDFBF7]"
                              title="Inspect verified government ID"
                            >
                              <ShieldCheck size={10} /> View ID
                            </button>
                          ) : (
                            <span className="text-[9px] font-normal italic text-[#6B756B]/60">No ID</span>
                          )}
                        </div>
                        <span className="block text-[10px] font-normal text-[#6B756B]">
                          Pickleball Athlete
                        </span>
                      </td>
                      <td className="p-4">
                        <span className="inline-block border border-[#1E5336]/30 bg-[#1E5336]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#1E5336]">
                          {player.rating ? player.rating.toFixed(1) : '3.5'} DUPR
                        </span>
                      </td>
                      <td className="p-4 text-center font-bold text-[#1E5336]">{player.wins}</td>
                      <td className="p-4 text-center font-bold text-rose-700">{player.losses}</td>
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
                            className="border border-[#1E5336]/30 bg-[#1E5336]/10 px-2 py-0.5 text-[10px] font-bold text-[#1E5336] transition hover:bg-[#1E5336] hover:text-[#FDFBF7]"
                            title="Add Win"
                          >
                            +W
                          </button>
                          <button
                            onClick={() => adjustPlayerLosses(player.id, 1)}
                            className="border border-rose-500/30 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 transition hover:bg-rose-700 hover:text-white"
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
                            className="border border-[#1E5336]/30 p-1.5 text-[#1E5336] transition hover:bg-[#1E5336] hover:text-[#FDFBF7]"
                            title="Edit Player Stats"
                          >
                            <Edit size={13} />
                          </button>
                          <button
                            onClick={() => handleDelete(player.id, player.name)}
                            className="border border-rose-500/40 p-1.5 text-rose-700 transition hover:bg-rose-700 hover:text-white"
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
          <div className="w-full max-w-md border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#E1A728]">Player desk</p>
                <h3 className="mt-1 font-serif text-2xl text-[#1E5336]">Register New Player</h3>
              </div>
              <button onClick={() => setIsAddModalOpen(false)} className="font-bold text-[#6B756B] hover:text-[#222222]">✕</button>
            </div>

            <form onSubmit={handleSaveAdd} className="space-y-4 text-xs">
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Full Name</label>
                <input
                  type="text"
                  placeholder="e.g. Rafael Cruz"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336] font-bold"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">DUPR Rating</label>
                  <input
                    type="number"
                    step="0.1"
                    min="1.0"
                    max="6.0"
                    value={newRating}
                    onChange={(e) => setNewRating(Number(e.target.value))}
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Initial Points</label>
                  <input
                    type="number"
                    value={newPoints}
                    onChange={(e) => setNewPoints(Number(e.target.value))}
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Wins</label>
                  <input
                    type="number"
                    min="0"
                    value={newWins}
                    onChange={(e) => setNewWins(Number(e.target.value))}
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Losses</label>
                  <input
                    type="number"
                    min="0"
                    value={newLosses}
                    onChange={(e) => setNewLosses(Number(e.target.value))}
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Preferred Partner (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Maria Santos"
                  value={newPartner}
                  onChange={(e) => setNewPartner(e.target.value)}
                  className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
                />
              </div>

              <div className="pt-4 border-t border-[#222222]/10 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className={adminSecondaryButton}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={adminPrimaryButton}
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
          <div className="w-full max-w-md border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#E1A728]">Player desk</p>
                <h3 className="mt-1 font-serif text-2xl text-[#1E5336]">Edit Stats: {editingPlayer.name}</h3>
              </div>
              <button onClick={() => setEditingPlayer(null)} className="font-bold text-[#6B756B] hover:text-[#222222]">✕</button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Wins</label>
                  <input
                    type="number"
                    min="0"
                    value={editWins}
                    onChange={(e) => setEditWins(Number(e.target.value))}
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336] font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Losses</label>
                  <input
                    type="number"
                    min="0"
                    value={editLosses}
                    onChange={(e) => setEditLosses(Number(e.target.value))}
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336] font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Leaderboard Points</label>
                <input
                  type="number"
                  value={editPoints}
                  onChange={(e) => setEditPoints(Number(e.target.value))}
                  className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
                />
              </div>

              <div className="pt-4 border-t border-[#222222]/10 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPlayer(null)}
                  className={adminSecondaryButton}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={adminPrimaryButton}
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
          <div className="w-full max-w-xl border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div className="flex items-start gap-2">
                <ShieldCheck size={20} className="mt-0.5 text-[#1E5336]" />
                <div>
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#E1A728]">Player verification</p>
                  <h3 className="mt-1 font-serif text-xl text-[#1E5336]">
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
                className="p-1 text-[#6B756B] transition hover:text-[#222222]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
              <div className="flex max-h-[60vh] items-center justify-center overflow-hidden border border-[#222222]/15 bg-[#F3F0EC] p-2">
                <img
                  src={viewingPlayerId.idUrl}
                  alt={`Government ID of ${viewingPlayerId.name}`}
                  className="max-h-[55vh] max-w-full object-contain"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <a
                  href={viewingPlayerId.idUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#1E5336] hover:underline"
                >
                  <ExternalLink size={14} /> Open Full Size in New Tab
                </a>

                <button
                  type="button"
                  onClick={() => setViewingPlayerId(null)}
                  className={adminPrimaryButton}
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
