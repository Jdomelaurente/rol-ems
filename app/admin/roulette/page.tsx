'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { usePickleball } from '@/context/PickleballContext'
import {
  Dices,
  RotateCw,
  Trash2,
  Plus,
  CheckCircle2,
  Sparkles,
  Layers,
  Volleyball,
} from 'lucide-react'
import AdminPageHeader, { adminOutlineButton } from '@/components/admin/AdminPageHeader'

const DEFAULT_COURTS = [
  'Court 1 (Before)',
  'Court 2 (Patience)',
  'Court 3 (Power)',
]

export default function AdminRoulettePage() {
  const { rouletteResults, spinRoulettePairing, deleteRouletteResult, aiQueuePlayers } = usePickleball()

  // Bracket Configuration (Alphabetical: A, B, C, D...)
  const [bracketCount, setBracketCount] = useState<number>(4)

  // Player Pools
  const [poolA, setPoolA] = useState<string[]>([
    'Maria Santos',
    'Coach Mark Rivera',
    'Pedro Cruz',
    'Coach Elena Vance',
    'Dave Gibson',
  ])
  const [poolB, setPoolB] = useState<string[]>([
    'Ana Lopez',
    'Mike Tan',
    'Lisa Mendoza',
    'Carlo Delos Santos',
    'Art Santiago',
  ])

  // New player inputs
  const [newPlayerA, setNewPlayerA] = useState('')
  const [newPlayerB, setNewPlayerB] = useState('')

  // Court assignment preference
  const [selectedCourt, setSelectedCourt] = useState<string>('random')

  // Auto remove from pool option
  const [autoRemoveFromPool, setAutoRemoveFromPool] = useState(false)

  // Spin animation state
  const [isSpinning, setIsSpinning] = useState(false)
  const [tempPlayerA, setTempPlayerA] = useState('')
  const [tempPlayerB, setTempPlayerB] = useState('')
  const [tempBracket, setTempBracket] = useState('')
  const [lastGenerated, setLastGenerated] = useState<{
    playerA: string
    playerB: string
    bracket: string
    court: string
  } | null>(null)

  // Generate alphabetical bracket list: 1 -> ['Bracket A'], 4 -> ['Bracket A', 'Bracket B', 'Bracket C', 'Bracket D']
  const getBrackets = () => {
    const count = Math.max(1, Math.min(26, bracketCount || 1))
    return Array.from({ length: count }, (_, i) => `Bracket ${String.fromCharCode(65 + i)}`)
  }

  const openBrackets = getBrackets()

  // Add to Pool A
  const handleAddPlayerA = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newPlayerA.trim()
    if (!trimmed) return
    if (!poolA.includes(trimmed)) {
      setPoolA((prev) => [...prev, trimmed])
    }
    setNewPlayerA('')
  }

  // Add to Pool B
  const handleAddPlayerB = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newPlayerB.trim()
    if (!trimmed) return
    if (!poolB.includes(trimmed)) {
      setPoolB((prev) => [...prev, trimmed])
    }
    setNewPlayerB('')
  }

  // Remove from Pool A
  const handleRemoveFromPoolA = (name: string) => {
    setPoolA((prev) => prev.filter((p) => p !== name))
  }

  // Remove from Pool B
  const handleRemoveFromPoolB = (name: string) => {
    setPoolB((prev) => prev.filter((p) => p !== name))
  }

  // Quick import from AI Queue
  const handleImportFromQueue = () => {
    const queueNames = aiQueuePlayers.map((p: { name: string }) => p.name)
    if (queueNames.length === 0) return
    const half = Math.ceil(queueNames.length / 2)
    const firstHalf = queueNames.slice(0, half)
    const secondHalf = queueNames.slice(half)

    setPoolA((prev) => Array.from(new Set([...prev, ...firstHalf])))
    setPoolB((prev) => Array.from(new Set([...prev, ...secondHalf])))
  }

  // Spin & generate pairing
  const handleSpinPairing = () => {
    if (isSpinning) return
    if (poolA.length === 0 || poolB.length === 0) {
      alert('Please ensure both Pool A and Pool B have at least one player.')
      return
    }

    setIsSpinning(true)
    setLastGenerated(null)

    let step = 0
    const interval = setInterval(() => {
      const randA = poolA[Math.floor(Math.random() * poolA.length)]
      const randB = poolB[Math.floor(Math.random() * poolB.length)]
      const randBracket = openBrackets[Math.floor(Math.random() * openBrackets.length)]

      setTempPlayerA(randA)
      setTempPlayerB(randB)
      setTempBracket(randBracket)
      step++

      if (step >= 20) {
        clearInterval(interval)
        setIsSpinning(false)

        const finalA = poolA[Math.floor(Math.random() * poolA.length)]
        const finalB = poolB[Math.floor(Math.random() * poolB.length)]
        const finalBracket = openBrackets[Math.floor(Math.random() * openBrackets.length)]
        const finalCourt =
          selectedCourt === 'random'
            ? DEFAULT_COURTS[Math.floor(Math.random() * DEFAULT_COURTS.length)]
            : selectedCourt

        const fullPlacement = `${finalBracket} • ${finalCourt}`

        spinRoulettePairing(finalA, finalB, fullPlacement, 'Pickleball', finalCourt)

        setLastGenerated({
          playerA: finalA,
          playerB: finalB,
          bracket: finalBracket,
          court: finalCourt,
        })

        if (autoRemoveFromPool) {
          setPoolA((prev) => prev.filter((p) => p !== finalA))
          setPoolB((prev) => prev.filter((p) => p !== finalB))
        }
      }
    }, 80)
  }

  return (
    <div className="min-h-screen bg-[#F3F0EC] pb-16 text-[#222222]">
      <AdminPageHeader
        eyebrow="Pickleball · Open play"
        title="Roulette pairing"
        description="Spin blind pairings from two player pools and assign each team a bracket and court."
        actions={
          <>
            <Link href="/pickleball/roulette" className={adminOutlineButton}>
              View public page
            </Link>
            <span className="inline-block border border-[#E1A728]/50 bg-[#E1A728]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[#8a6412]">
              Admin only access
            </span>
          </>
        }
      />

      <div className="mx-auto max-w-7xl px-6 py-8">
        {/* TOP CONFIGURATION ROW */}
        <div className="mb-8 grid gap-6 md:grid-cols-3">
          {/* 1. BRACKET COUNT SETTER */}
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6">
            <div className="mb-3 flex items-center gap-2">
              <Layers size={18} className="text-[#1E5336]" />
              <h3 className="font-serif text-xl text-[#1E5336]">
                Alphabetical brackets
              </h3>
            </div>
            <p className="mb-4 text-xs leading-5 text-[#6B756B]">
              Set how many brackets are currently open. Generates Bracket A, B, C...
            </p>

            <div className="flex items-center gap-3">
              <label className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B756B]">
                Open brackets
              </label>
              <input
                type="number"
                min="1"
                max="26"
                value={bracketCount}
                onChange={(e) => setBracketCount(Math.max(1, Math.min(26, parseInt(e.target.value) || 1)))}
                className="w-24 border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-center text-xs font-bold text-[#1E5336] outline-none focus:border-[#1E5336]"
              />
            </div>

            {/* Rendered Bracket Badges */}
            <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#222222]/10 pt-3">
              {openBrackets.map((brk) => (
                <span
                  key={brk}
                  className="inline-block border border-[#1E5336]/30 bg-[#1E5336]/10 px-2 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[#1E5336]"
                >
                  {brk}
                </span>
              ))}
            </div>
          </div>

          {/* 2. COURT SETTING */}
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6">
            <div className="mb-3 flex items-center gap-2">
              <Volleyball size={18} className="text-[#1E5336]" />
              <h3 className="font-serif text-xl text-[#1E5336]">
                Court assignment
              </h3>
            </div>
            <p className="mb-4 text-xs leading-5 text-[#6B756B]">
              Designate which court receives newly spun pairs.
            </p>

            <select
              value={selectedCourt}
              onChange={(e) => setSelectedCourt(e.target.value)}
              className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
            >
              <option value="random">Randomize (Courts 1, 2, or 3)</option>
              {DEFAULT_COURTS.map((court) => (
                <option key={court} value={court}>
                  {court}
                </option>
              ))}
            </select>

            <div className="mt-4 flex items-center gap-2 border-t border-[#222222]/10 pt-3">
              <input
                type="checkbox"
                id="autoRemove"
                checked={autoRemoveFromPool}
                onChange={(e) => setAutoRemoveFromPool(e.target.checked)}
                className="h-4 w-4 border border-[#222222]/40 accent-[#1E5336]"
              />
              <label htmlFor="autoRemove" className="select-none text-xs text-[#6B756B]">
                Remove players from pool after spinning
              </label>
            </div>
          </div>

          {/* 3. GENERATOR ACTION CARD */}
          <div className="flex flex-col justify-between border border-[#222222]/15 bg-[#FDFBF7] p-6">
            <div>
              <span className="inline-flex items-center gap-1 border border-[#E1A728]/50 bg-[#E1A728]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#8a6412]">
                <Sparkles size={12} /> Live generator
              </span>
              <h3 className="mt-2 font-serif text-xl text-[#1E5336]">
                Generate blind pair
              </h3>
              <p className="mt-1 text-xs leading-5 text-[#6B756B]">
                Randomly pairs 1 player from Pool A with 1 from Pool B and assigns an alphabetical bracket slot.
              </p>
            </div>

            <div className="mt-4">
              <button
                disabled={isSpinning || poolA.length === 0 || poolB.length === 0}
                onClick={handleSpinPairing}
                className="flex w-full items-center justify-center gap-2 bg-[#1E5336] px-4 py-3.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#FDFBF7] transition hover:bg-[#153d27] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCw size={16} className={isSpinning ? 'animate-spin' : ''} />
                {isSpinning ? 'Spinning wheels...' : 'Generate / spin pair'}
              </button>
            </div>
          </div>
        </div>

        {/* SPINNING ANIMATION / RESULT PREVIEW */}
        {isSpinning && (
          <div className="mb-8 animate-pulse border border-[#E1A728]/50 bg-[#FDFBF7] p-6 text-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#8a6412]">
              Roulette wheels spinning
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-6 font-serif text-xl font-bold">
              <span className="border border-[#222222]/15 bg-[#F3F0EC] px-4 py-2 text-[#222222]">
                {tempPlayerA || 'Pool A...'}
              </span>
              <span className="text-2xl text-[#E1A728]">&</span>
              <span className="border border-[#222222]/15 bg-[#F3F0EC] px-4 py-2 text-[#222222]">
                {tempPlayerB || 'Pool B...'}
              </span>
              <span className="border border-[#1E5336]/30 bg-[#1E5336]/10 px-4 py-2 font-sans text-sm text-[#1E5336]">
                {tempBracket || 'Bracket...'}
              </span>
            </div>
          </div>
        )}

        {/* RECENTLY GENERATED RESULT BANNER */}
        {lastGenerated && !isSpinning && (
          <div className="mb-8 animate-in zoom-in-95 border border-[#1E5336]/30 bg-[#1E5336]/5 p-6 duration-200">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#1E5336]">
                  <CheckCircle2 size={12} /> Successfully paired & saved
                </span>
                <h3 className="mt-1 font-serif text-2xl text-[#1E5336]">
                  {lastGenerated.playerA} <span className="text-[#E1A728]">&</span> {lastGenerated.playerB}
                </h3>
                <p className="mt-1 text-xs text-[#6B756B]">
                  Assigned to <strong className="text-[#222222]">{lastGenerated.bracket}</strong> on {lastGenerated.court}
                </p>
              </div>
              <button
                onClick={() => setLastGenerated(null)}
                className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B756B] transition hover:text-[#1E5336]"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* POOL MANAGEMENT SECTION */}
        <div className="mb-8 grid gap-6 md:grid-cols-2">
          {/* POOL A */}
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div>
                <h3 className="font-serif text-xl text-[#1E5336]">
                  Pool A ({poolA.length} Players)
                </h3>
                <p className="text-[11px] text-[#6B756B]">First member of blind pair</p>
              </div>
              {aiQueuePlayers.length > 0 && (
                <button
                  type="button"
                  onClick={handleImportFromQueue}
                  className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#1E5336] hover:underline"
                >
                  Import from AI Queue
                </button>
              )}
            </div>

            {/* Add Player A Form */}
            <form onSubmit={handleAddPlayerA} className="mb-4 flex gap-2">
              <input
                type="text"
                placeholder="Add player name to Pool A..."
                value={newPlayerA}
                onChange={(e) => setNewPlayerA(e.target.value)}
                className="flex-1 border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
              />
              <button
                type="submit"
                className="flex items-center gap-1 bg-[#1E5336] px-3 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#FDFBF7] transition hover:bg-[#153d27]"
              >
                <Plus size={14} /> Add
              </button>
            </form>

            {/* Player List */}
            {poolA.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#6B756B]">Pool A is empty. Add players above.</p>
            ) : (
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {poolA.map((player) => (
                  <div
                    key={player}
                    className="flex items-center justify-between border border-[#222222]/15 bg-[#FDFBF7] px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-[#222222]">{player}</span>
                    <button
                      onClick={() => handleRemoveFromPoolA(player)}
                      className="text-[#6B756B]/70 transition hover:text-rose-700"
                      title="Remove from pool"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* POOL B */}
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div>
                <h3 className="font-serif text-xl text-[#1E5336]">
                  Pool B ({poolB.length} Players)
                </h3>
                <p className="text-[11px] text-[#6B756B]">Second member of blind pair</p>
              </div>
              {aiQueuePlayers.length > 0 && (
                <button
                  type="button"
                  onClick={handleImportFromQueue}
                  className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#1E5336] hover:underline"
                >
                  Import from AI Queue
                </button>
              )}
            </div>

            {/* Add Player B Form */}
            <form onSubmit={handleAddPlayerB} className="mb-4 flex gap-2">
              <input
                type="text"
                placeholder="Add player name to Pool B..."
                value={newPlayerB}
                onChange={(e) => setNewPlayerB(e.target.value)}
                className="flex-1 border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
              />
              <button
                type="submit"
                className="flex items-center gap-1 bg-[#1E5336] px-3 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#FDFBF7] transition hover:bg-[#153d27]"
              >
                <Plus size={14} /> Add
              </button>
            </form>

            {/* Player List */}
            {poolB.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#6B756B]">Pool B is empty. Add players above.</p>
            ) : (
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {poolB.map((player) => (
                  <div
                    key={player}
                    className="flex items-center justify-between border border-[#222222]/15 bg-[#FDFBF7] px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-[#222222]">{player}</span>
                    <button
                      onClick={() => handleRemoveFromPoolB(player)}
                      className="text-[#6B756B]/70 transition hover:text-rose-700"
                      title="Remove from pool"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* GENERATED ROULETTE LOG TABLE WITH DELETE ACTIONS */}
        <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-4 border-b border-[#222222]/10 pb-4">
            <div>
              <h3 className="font-serif text-xl text-[#1E5336]">
                Roulette Pairings History ({rouletteResults.length})
              </h3>
              <p className="text-xs leading-5 text-[#6B756B]">
                Review all blind pairs generated. Admins can delete or remove any pairing entry.
              </p>
            </div>
            <span className="inline-block border border-[#1E5336]/30 bg-[#1E5336]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#1E5336]">
              Synced with Public Page
            </span>
          </div>

          {rouletteResults.length === 0 ? (
            <div className="py-12 text-center">
              <Dices size={36} className="mx-auto mb-2 text-[#6B756B]/40" />
              <p className="text-sm font-semibold text-[#6B756B]">No roulette pairings generated yet.</p>
              <p className="mt-1 text-xs text-[#6B756B]/70">
                Add players to Pool A and B and click "Generate / Spin Pair" above to create official blind matchups.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#222222]/10 bg-[#F3F0EC]/60 text-[10px] uppercase tracking-[0.12em] text-[#6B756B]">
                  <tr>
                    <th className="p-3">Pairing / Matchup</th>
                    <th className="p-3">Bracket & Court Allocation</th>
                    <th className="p-3">Date & Time</th>
                    <th className="p-3 text-right">Admin Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222222]/10">
                  {rouletteResults.map((res) => (
                    <tr key={res.id} className="transition hover:bg-[#F3F0EC]/50">
                      <td className="py-3 font-semibold text-[#222222]">
                        <span className="text-[#1E5336]">{res.playerA}</span>
                        <span className="mx-1 font-bold text-[#E1A728]">&</span>
                        <span className="text-[#1E5336]">{res.playerB}</span>
                      </td>
                      <td className="py-3">
                        <span className="inline-block border border-[#1E5336]/30 bg-[#1E5336]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#1E5336]">
                          {res.bracketPlacement}
                        </span>
                      </td>
                      <td className="py-3 font-mono text-[11px] text-[#6B756B]">
                        {res.timestamp}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => deleteRouletteResult(res.id)}
                          className="inline-flex items-center gap-1 border border-rose-500/40 px-2 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-rose-700 transition hover:bg-rose-700 hover:text-white"
                          title="Delete this pairing"
                        >
                          <Trash2 size={12} /> Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
