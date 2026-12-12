'use client'

import React, { useState, useMemo, useEffect } from 'react'
import Link from 'next/link'
import { usePickleball } from '@/context/PickleballContext'
import {
  TournamentMainCategory,
  TournamentDivisionTier,
  TournamentBracketBox,
  TOURNAMENT_MAIN_CATEGORIES,
  OFFICIAL_6_DIVISIONS,
  getPairDisplayName,
} from '@/lib/data'
import { buildDivisionKey, normalizeMainCategory } from '@/lib/tournament-engine'
import {
  Dices,
  RotateCw,
  Trash2,
  Plus,
  ArrowLeft,
  CheckCircle2,
  Trophy,
  AlertCircle,
  Sparkles,
  Layers,
  Volleyball,
  Lock,
} from 'lucide-react'

const DEFAULT_COURTS = [
  'Before',
  'Patience',
  'Power',
]

export default function AdminRoulettePage() {
  const {
    rouletteResults,
    spinRoulettePairing,
    deleteRouletteResult,
    aiQueuePlayers,
    tournaments,
    tournamentAction,
  } = usePickleball()

  const [rouletteMode, setRouletteMode] = useState<'tournament' | 'blind'>('tournament')

  // Tournament Two-Stage Roulette State
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>('')
  const [selectedCategory, setSelectedCategory] = useState<TournamentMainCategory>('Beginner')
  const [selectedDivisionKey, setSelectedDivisionKey] = useState<string>('Low Beginner')
  const [maxPairsPerBox, setMaxPairsPerBox] = useState<number>(4)
  const [qualifiersPerBox, setQualifiersPerBox] = useState<number>(2)

  const [tournFeedback, setTournFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [isDivSpinning, setIsDivSpinning] = useState(false)
  const [divSpinLabel, setDivSpinLabel] = useState('')
  const [pendingDivAssignments, setPendingDivAssignments] = useState<
    Array<{
      pairId: string
      pairLabel: string
      player1: string
      player2: string
      category: TournamentMainCategory
      division: TournamentDivisionTier
      divisionKey: string
    }>
  >([])

  const [isBoxSpinning, setIsBoxSpinning] = useState(false)
  const [boxSpinLabel, setBoxSpinLabel] = useState('')
  const [pendingBoxes, setPendingBoxes] = useState<TournamentBracketBox[]>([])
  const [isSavingTourn, setIsSavingTourn] = useState(false)

  useEffect(() => {
    if (!selectedTournamentId && tournaments.length > 0) {
      setSelectedTournamentId(tournaments[0].id)
    }
  }, [tournaments, selectedTournamentId])

  const activeTournament = useMemo(
    () => tournaments.find((t) => t.id === selectedTournamentId) || tournaments[0] || null,
    [tournaments, selectedTournamentId]
  )

  const activePairs = activeTournament?.pairs || []
  const activeBoxes = activeTournament?.bracketBoxes || []
  const pairsById = useMemo(() => new Map(activePairs.map((p) => [p.id, p])), [activePairs])

  const divEligibleCount = useMemo(
    () =>
      activePairs.filter(
        (p) =>
          normalizeMainCategory(p.category) === selectedCategory &&
          !p.divisionLocked &&
          !(p.divisionSource === 'manual' && p.division)
      ).length,
    [activePairs, selectedCategory]
  )

  const divisionPairs = useMemo(
    () =>
      activePairs.filter(
        (p) =>
          p.divisionKey === selectedDivisionKey ||
          buildDivisionKey(p.category || 'Beginner', p.division) === selectedDivisionKey
      ),
    [activePairs, selectedDivisionKey]
  )

  const divisionBoxes = useMemo(
    () => activeBoxes.filter((b) => b.divisionKey === selectedDivisionKey),
    [activeBoxes, selectedDivisionKey]
  )

  const handleRunDivisionRoulette = async () => {
    if (!activeTournament || isDivSpinning || isSavingTourn) return
    setIsSavingTourn(true)
    const res = await tournamentAction({
      action: 'run_division_roulette',
      tournamentId: activeTournament.id,
      category: selectedCategory,
    })
    setIsSavingTourn(false)

    if (!res.success) {
      setTournFeedback({ type: 'error', message: res.error || 'No eligible pairs found for division roulette.' })
      return
    }

    const list = res.assignments || []
    setIsDivSpinning(true)
    let tick = 0
    const timer = setInterval(() => {
      const sample = list[tick % list.length]
      setDivSpinLabel(`${sample.pairLabel} → ${tick % 2 === 0 ? 'Low' : 'High'} ${selectedCategory}`)
      tick++
      if (tick >= 15) {
        clearInterval(timer)
        setIsDivSpinning(false)
        setPendingDivAssignments(list)
        setTournFeedback({
          type: 'success',
          message: `Division Roulette generated assignments for ${list.length} fixed pairs! Review and click "Finalize & Lock Divisions".`,
        })
      }
    }, 65)
  }

  const handleFinalizeDivisionRoulette = async () => {
    if (!activeTournament || pendingDivAssignments.length === 0 || isSavingTourn) return
    setIsSavingTourn(true)
    const res = await tournamentAction({
      action: 'finalize_divisions',
      tournamentId: activeTournament.id,
      assignments: pendingDivAssignments,
    })
    setIsSavingTourn(false)
    if (!res.success) {
      setTournFeedback({ type: 'error', message: res.error || 'Failed to finalize division assignments.' })
      return
    }
    setPendingDivAssignments([])
    setTournFeedback({ type: 'success', message: 'Division assignments locked and saved to Supabase!' })
  }

  const handleRunBracketRoulette = async () => {
    if (!activeTournament || isBoxSpinning || isSavingTourn) return
    setIsSavingTourn(true)
    const res = await tournamentAction({
      action: 'run_bracket_roulette',
      tournamentId: activeTournament.id,
      divisionKey: selectedDivisionKey,
      maxPairsPerBracket: maxPairsPerBox,
      qualifiersPerBracket: qualifiersPerBox,
    })
    setIsSavingTourn(false)
    if (!res.success) {
      setTournFeedback({ type: 'error', message: res.error || 'Bracket Box Roulette failed.' })
      return
    }

    const boxes: TournamentBracketBox[] = res.boxes || []
    setIsBoxSpinning(true)
    let tick = 0
    const timer = setInterval(() => {
      const b = boxes[tick % boxes.length]
      setBoxSpinLabel(`Distributing fixed pairs into ${b?.name || 'Bracket A'}...`)
      tick++
      if (tick >= 15) {
        clearInterval(timer)
        setIsBoxSpinning(false)
        setPendingBoxes(boxes)
        setTournFeedback({
          type: 'success',
          message: `Bracket Box Roulette created ${boxes.length} box(es) for ${selectedDivisionKey}. Review & click "Finalize & Lock Bracket Boxes".`,
        })
      }
    }, 65)
  }

  const handleFinalizeBracketBoxes = async () => {
    if (!activeTournament || pendingBoxes.length === 0 || isSavingTourn) return
    setIsSavingTourn(true)
    const res = await tournamentAction({
      action: 'finalize_brackets',
      tournamentId: activeTournament.id,
      divisionKey: selectedDivisionKey,
      boxes: pendingBoxes,
    })
    setIsSavingTourn(false)
    if (!res.success) {
      setTournFeedback({ type: 'error', message: res.error || 'Failed to lock bracket boxes.' })
      return
    }
    setPendingBoxes([])
    setTournFeedback({
      type: 'success',
      message: `Bracket boxes finalized and saved to Supabase for ${selectedDivisionKey}! Open Tournament Control Center to generate group matches.`,
    })
  }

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
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pb-16">
      {/* Header */}
      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-6 py-8">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <Link
                href="/admin/dashboard"
                className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#1E5336] hover:underline mb-2"
              >
                <ArrowLeft size={14} /> Back to Dashboard
              </Link>
              <p className="text-xs uppercase tracking-[0.18em] text-[#E1A728]">Roulette Pairing</p>
              <h1 className="mt-1 font-serif text-4xl text-[#1E5336]">
                Admin Roulette Pairing
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/admin/tournaments"
                className="flex items-center border border-[#1E5336] bg-white px-4 py-2.5 text-[10px] uppercase tracking-[0.14em] font-bold text-[#1E5336] shadow-sm hover:bg-[#1E5336] hover:text-white transition"
              >
                Tournament Control Center
              </Link>
              <span className="rounded border border-[#E1A728] bg-[#E1A728]/20 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#111827]">
                Admin Only Access
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-8 space-y-6">
        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-4 border border-[#222222]/15 bg-[#FDFBF7] p-3">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setRouletteMode('tournament')}
              className={`px-4 py-2 text-xs font-bold uppercase tracking-wider border transition ${rouletteMode === 'tournament'
                ? 'bg-[#1E5336] text-white border-[#1E5336]'
                : 'bg-white text-[#1E5336] border-[#1E5336]/30'
                }`}
            >
              Tournament Division & Bracket Box Roulette
            </button>
            <button
              onClick={() => setRouletteMode('blind')}
              className={`px-4 py-2 text-xs font-bold uppercase tracking-wider border transition ${rouletteMode === 'blind'
                ? 'bg-[#1E5336] text-white border-[#1E5336]'
                : 'bg-white text-[#1E5336] border-[#1E5336]/30'
                }`}
            >
              Quick Blind Pair Roulette (Pools A & B)
            </button>
          </div>
          <Link
            href="/admin/tournaments"
            className="text-xs font-bold uppercase tracking-wider text-[#1E5336] hover:underline"
          >
            Go to Tournament Control Center →
          </Link>
        </div>

        {rouletteMode === 'tournament' && (
          <div className="space-y-6">
            {tournFeedback && (
              <div
                className={`flex items-center justify-between rounded border p-3.5 text-xs font-semibold ${tournFeedback.type === 'success'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-rose-300 bg-rose-50 text-rose-900'
                  }`}
              >
                <div className="flex items-center gap-2">
                  {tournFeedback.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                  <span>{tournFeedback.message}</span>
                </div>
                <button onClick={() => setTournFeedback(null)} className="font-bold">✕</button>
              </div>
            )}

            {/* Tournament Selector */}
            <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="text-[10px] uppercase font-bold text-[#6B756B]">Target Tournament</span>
                <select
                  value={activeTournament?.id || ''}
                  onChange={(e) => {
                    setSelectedTournamentId(e.target.value)
                    setPendingDivAssignments([])
                    setPendingBoxes([])
                  }}
                  className="block font-serif text-xl text-[#1E5336] bg-transparent border-b border-[#1E5336] outline-none mt-1"
                >
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.pairs?.length || 0} Fixed Pairs)
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-xs text-[#6B756B]">
                Fixed pairs always stay intact across Division & Bracket Roulette.
              </span>
            </div>

            {activeTournament && (
              <div className="grid gap-6 lg:grid-cols-2">
                {/* STAGE 1: DIVISION ROULETTE */}
                <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6 space-y-4">
                  <div className="border-b border-[#222222]/10 pb-3">
                    <span className="text-[10px] uppercase tracking-[0.16em] font-bold text-[#E1A728]">Stage 1</span>
                    <h2 className="font-serif text-xl text-[#1E5336]">Division Assignment Roulette</h2>
                    <p className="text-xs text-[#6B756B]">
                      Assign unassigned fixed pairs in a category to Low or High. Manual assignments remain locked.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {TOURNAMENT_MAIN_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        onClick={() => {
                          setSelectedCategory(cat)
                          setPendingDivAssignments([])
                        }}
                        className={`px-3 py-1.5 text-xs font-bold uppercase border ${selectedCategory === cat
                          ? 'bg-[#1E5336] text-white border-[#1E5336]'
                          : 'bg-white text-[#1E5336] border-[#222222]/20'
                          }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <p className="text-xs text-[#6B756B]">
                    Eligible pairs in <strong>{selectedCategory}</strong>: <strong className="text-[#1E5336]">{divEligibleCount}</strong>
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <button
                      disabled={isDivSpinning || isSavingTourn || divEligibleCount === 0}
                      onClick={handleRunDivisionRoulette}
                      className="flex-1 bg-[#E1A728] text-[#111827] py-2.5 px-4 text-xs font-bold uppercase tracking-wider hover:bg-[#c48e1a] disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      <RotateCw size={14} className={isDivSpinning ? 'animate-spin' : ''} />
                      {isDivSpinning ? 'Spinning...' : 'Run Division Roulette'}
                    </button>
                    {pendingDivAssignments.length > 0 && (
                      <button
                        disabled={isSavingTourn}
                        onClick={handleFinalizeDivisionRoulette}
                        className="bg-[#1E5336] text-white py-2.5 px-4 text-xs font-bold uppercase tracking-wider hover:bg-[#153b26] flex items-center gap-1.5"
                      >
                        <Lock size={14} /> Finalize & Lock
                      </button>
                    )}
                  </div>

                  {isDivSpinning && (
                    <div className="bg-[#111827] text-white p-4 rounded text-center animate-pulse">
                      <p className="text-[10px] uppercase text-[#E1A728] font-bold">Spinning Divisions</p>
                      <p className="font-serif text-lg mt-1">{divSpinLabel}</p>
                    </div>
                  )}

                  {pendingDivAssignments.length > 0 && !isDivSpinning && (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto">
                      {pendingDivAssignments.map((a) => (
                        <div key={a.pairId} className="flex items-center justify-between bg-white border p-2.5 text-xs rounded">
                          <span className="font-bold text-[#1E5336]">{a.pairLabel}</span>
                          <span className="px-2 py-0.5 bg-[#E1A728]/20 text-[#111827] font-bold rounded text-[10px]">
                            {a.divisionKey}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* STAGE 2: BRACKET BOX ROULETTE */}
                <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6 space-y-4">
                  <div className="border-b border-[#222222]/10 pb-3">
                    <span className="text-[10px] uppercase tracking-[0.16em] font-bold text-[#E1A728]">Stage 2</span>
                    <h2 className="font-serif text-xl text-[#1E5336]">Bracket Box Roulette (A, B, C...)</h2>
                    <p className="text-xs text-[#6B756B]">
                      Randomly distribute fixed pairs in the selected division into balanced Bracket Boxes.
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">Division</label>
                      <select
                        value={selectedDivisionKey}
                        onChange={(e) => {
                          setSelectedDivisionKey(e.target.value)
                          setPendingBoxes([])
                        }}
                        className="w-full border border-[#222222]/20 bg-white p-2 text-xs font-bold text-[#1E5336]"
                      >
                        {OFFICIAL_6_DIVISIONS.map((d) => (
                          <option key={d} value={d}>
                            {d} ({activePairs.filter((p) => (p.divisionKey || buildDivisionKey(p.category || 'Beginner', p.division)) === d).length} pairs)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">Max / Box</label>
                      <input
                        type="number"
                        min={2}
                        max={16}
                        value={maxPairsPerBox}
                        onChange={(e) => setMaxPairsPerBox(Math.max(2, Number(e.target.value) || 4))}
                        className="w-full border border-[#222222]/20 bg-white p-2 text-xs font-bold text-center"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      disabled={isBoxSpinning || isSavingTourn || divisionPairs.length < 2 || divisionBoxes.some((b) => b.locked)}
                      onClick={handleRunBracketRoulette}
                      className="flex-1 bg-[#E1A728] text-[#111827] py-2.5 px-4 text-xs font-bold uppercase tracking-wider hover:bg-[#c48e1a] disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      <RotateCw size={14} className={isBoxSpinning ? 'animate-spin' : ''} />
                      {divisionBoxes.some((b) => b.locked)
                        ? 'Brackets Locked'
                        : isBoxSpinning
                          ? 'Shuffling...'
                          : 'Shuffle Bracket Boxes'}
                    </button>
                    {pendingBoxes.length > 0 && (
                      <button
                        disabled={isSavingTourn}
                        onClick={handleFinalizeBracketBoxes}
                        className="bg-[#1E5336] text-white py-2.5 px-4 text-xs font-bold uppercase tracking-wider hover:bg-[#153b26] flex items-center gap-1.5"
                      >
                        <Lock size={14} /> Lock Brackets
                      </button>
                    )}
                  </div>

                  {isBoxSpinning && (
                    <div className="bg-[#111827] text-white p-4 rounded text-center animate-pulse">
                      <p className="text-[10px] uppercase text-[#E1A728] font-bold">Distributing Pairs</p>
                      <p className="font-serif text-lg mt-1">{boxSpinLabel}</p>
                    </div>
                  )}

                  {(pendingBoxes.length > 0 ? pendingBoxes : divisionBoxes).length > 0 && !isBoxSpinning && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(pendingBoxes.length > 0 ? pendingBoxes : divisionBoxes).map((box) => (
                        <div key={box.id} className="border bg-white p-3 rounded text-xs">
                          <div className="flex justify-between font-bold text-[#1E5336] border-b pb-1 mb-2">
                            <span>{box.name}</span>
                            <span>{box.pairIds.length} pairs</span>
                          </div>
                          <ul className="space-y-1">
                            {box.pairIds.map((pid) => {
                              const p = pairsById.get(pid)
                              return (
                                <li key={pid} className="text-[11px] font-medium text-[#222222]">
                                  • {p ? getPairDisplayName(p) : pid}
                                </li>
                              )
                            })}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {rouletteMode === 'blind' && (
          <div>
            {/* TOP CONFIGURATION ROW */}
            <div className="grid gap-6 md:grid-cols-3 mb-8">
              {/* 1. BRACKET COUNT SETTER */}
              <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <Layers size={18} className="text-[#1E5336]" />
                  <h3 className="font-serif text-base font-bold text-[#1E5336]">
                    Alphabetical Brackets
                  </h3>
                </div>
                <p className="text-xs text-[#6B756B] mb-4">
                  Set how many brackets are currently open. Generates Bracket A, B, C...
                </p>

                <div className="flex items-center gap-3">
                  <label className="text-xs font-bold text-[#6B756B]">Open Brackets:</label>
                  <input
                    type="number"
                    min="1"
                    max="26"
                    value={bracketCount}
                    onChange={(e) => setBracketCount(Math.max(1, Math.min(26, parseInt(e.target.value) || 1)))}
                    className="w-24 border border-[#222222]/20 bg-white px-3 py-2 text-sm font-bold text-center text-[#1E5336] focus:border-[#1E5336] focus:outline-none"
                  />
                </div>

                {/* Rendered Bracket Badges */}
                <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#222222]/10 pt-3">
                  {openBrackets.map((brk) => (
                    <span
                      key={brk}
                      className="rounded bg-[#1E5336]/10 px-2 py-1 text-[11px] font-extrabold text-[#1E5336]"
                    >
                      {brk}
                    </span>
                  ))}
                </div>
              </div>

              {/* 2. COURT SETTING */}
              <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <Volleyball size={18} className="text-[#1E5336]" />
                  <h3 className="font-serif text-base font-bold text-[#1E5336]">
                    Court Assignment
                  </h3>
                </div>
                <p className="text-xs text-[#6B756B] mb-4">
                  Designate which court receives newly spun pairs.
                </p>

                <select
                  value={selectedCourt}
                  onChange={(e) => setSelectedCourt(e.target.value)}
                  className="w-full border border-[#222222]/20 bg-white px-3 py-2 text-xs font-medium text-[#222222] focus:border-[#1E5336] focus:outline-none"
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
                    className="h-4 w-4 rounded border border-[#222222]/40 text-[#1E5336] focus:ring-[#1E5336]"
                  />
                  <label htmlFor="autoRemove" className="text-xs text-[#6B756B] select-none">
                    Remove players from pool after spinning
                  </label>
                </div>
              </div>

              {/* 3. GENERATOR ACTION CARD */}
              <div className="rounded-xl border-2 border-[#E1A728] bg-gradient-to-br from-[#111827] to-[#1F2937] p-6 text-white shadow-lg flex flex-col justify-between">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E1A728]/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#E1A728] border border-[#E1A728]/30">
                    <Sparkles size={12} /> Live Generator
                  </span>
                  <h3 className="mt-2 font-serif text-xl font-bold text-white">
                    Generate Blind Pair
                  </h3>
                  <p className="mt-1 text-xs text-gray-300">
                    Randomly pairs 1 player from Pool A with 1 from Pool B and assigns an alphabetical bracket slot.
                  </p>
                </div>

                <div className="mt-4">
                  <button
                    disabled={isSpinning || poolA.length === 0 || poolB.length === 0}
                    onClick={handleSpinPairing}
                    className={`w-full rounded-xl bg-[#E1A728] py-3.5 px-4 font-serif text-sm font-extrabold text-[#111827] shadow transition hover:bg-[#c48e1a] flex items-center justify-center gap-2 ${isSpinning || poolA.length === 0 || poolB.length === 0
                      ? 'opacity-50 cursor-not-allowed'
                      : 'active:scale-95'
                      }`}
                  >
                    <RotateCw size={16} className={isSpinning ? 'animate-spin' : ''} />
                    {isSpinning ? 'SPINNING WHEELS...' : 'GENERATE / SPIN PAIR'}
                  </button>
                </div>
              </div>
            </div>

            {/* SPINNING ANIMATION / RESULT PREVIEW */}
            {isSpinning && (
              <div className="mb-8 rounded-2xl border-2 border-[#E1A728] bg-[#111827] p-6 text-center text-white shadow-xl animate-pulse">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#E1A728]">
                  ROULETTE WHEELS SPINNING
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-6 text-xl font-serif font-bold">
                  <span className="text-white bg-gray-800 px-4 py-2 rounded-lg border border-gray-700">
                    {tempPlayerA || 'Pool A...'}
                  </span>
                  <span className="text-[#E1A728] text-2xl">&</span>
                  <span className="text-[#E1A728] bg-gray-800 px-4 py-2 rounded-lg border border-gray-700">
                    {tempPlayerB || 'Pool B...'}
                  </span>
                  <span className="text-emerald-400 bg-emerald-950/80 px-4 py-2 rounded-lg border border-emerald-600/40 text-sm font-sans">
                    {tempBracket || 'Bracket...'}
                  </span>
                </div>
              </div>
            )}

            {/* RECENTLY GENERATED RESULT BANNER */}
            {lastGenerated && !isSpinning && (
              <div className="mb-8 rounded-2xl border-2 border-emerald-500 bg-emerald-950/90 p-6 text-white shadow-xl animate-in zoom-in-95 duration-200">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.2em] text-emerald-400">
                      <CheckCircle2 size={12} /> Successfully Paired & Saved
                    </span>
                    <h3 className="mt-1 font-serif text-2xl font-extrabold">
                      {lastGenerated.playerA} <span className="text-[#E1A728]">&</span> {lastGenerated.playerB}
                    </h3>
                    <p className="mt-1 text-xs text-emerald-300">
                      Assigned to <strong className="text-white">{lastGenerated.bracket}</strong> on {lastGenerated.court}
                    </p>
                  </div>
                  <button
                    onClick={() => setLastGenerated(null)}
                    className="text-xs text-gray-400 hover:text-white"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* POOL MANAGEMENT SECTION */}
            <div className="mb-8 grid gap-6 md:grid-cols-2">
              {/* POOL A */}
              <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm">
                <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3 mb-4">
                  <div>
                    <h3 className="font-serif text-lg font-bold text-[#1E5336]">
                      Pool A ({poolA.length} Players)
                    </h3>
                    <p className="text-[11px] text-[#6B756B]">First member of blind pair</p>
                  </div>
                  {aiQueuePlayers.length > 0 && (
                    <button
                      type="button"
                      onClick={handleImportFromQueue}
                      className="text-[10px] font-bold text-[#1E5336] hover:underline"
                    >
                      Import from AI Queue
                    </button>
                  )}
                </div>

                {/* Add Player A Form */}
                <form onSubmit={handleAddPlayerA} className="flex gap-2 mb-4">
                  <input
                    type="text"
                    placeholder="Add player name to Pool A..."
                    value={newPlayerA}
                    onChange={(e) => setNewPlayerA(e.target.value)}
                    className="flex-1 border border-[#222222]/20 bg-white px-3 py-2.5 text-xs focus:border-[#1E5336] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="flex items-center gap-1 rounded bg-[#1E5336] px-3 py-2 text-xs font-bold uppercase tracking-wider text-[#FDFBF7] hover:bg-[#153b26] transition"
                  >
                    <Plus size={14} /> Add
                  </button>
                </form>

                {/* Player List */}
                {poolA.length === 0 ? (
                  <p className="text-xs text-[#6B756B] py-4 text-center">Pool A is empty. Add players above.</p>
                ) : (
                  <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                    {poolA.map((player) => (
                      <div
                        key={player}
                        className="flex items-center justify-between rounded border border-[#222222]/15 bg-white px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-[#222222]">{player}</span>
                        <button
                          onClick={() => handleRemoveFromPoolA(player)}
                          className="text-[#6B756B]/70 hover:text-red-600 transition"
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
              <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm">
                <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3 mb-4">
                  <div>
                    <h3 className="font-serif text-lg font-bold text-[#1E5336]">
                      Pool B ({poolB.length} Players)
                    </h3>
                    <p className="text-[11px] text-[#6B756B]">Second member of blind pair</p>
                  </div>
                  {aiQueuePlayers.length > 0 && (
                    <button
                      type="button"
                      onClick={handleImportFromQueue}
                      className="text-[10px] font-bold text-[#1E5336] hover:underline"
                    >
                      Import from AI Queue
                    </button>
                  )}
                </div>

                {/* Add Player B Form */}
                <form onSubmit={handleAddPlayerB} className="flex gap-2 mb-4">
                  <input
                    type="text"
                    placeholder="Add player name to Pool B..."
                    value={newPlayerB}
                    onChange={(e) => setNewPlayerB(e.target.value)}
                    className="flex-1 border border-[#222222]/20 bg-white px-3 py-2.5 text-xs focus:border-[#1E5336] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="flex items-center gap-1 rounded bg-[#E1A728] px-3 py-2 text-xs font-bold uppercase tracking-wider text-[#111827] hover:bg-[#c48e1a] transition"
                  >
                    <Plus size={14} /> Add
                  </button>
                </form>

                {/* Player List */}
                {poolB.length === 0 ? (
                  <p className="text-xs text-[#6B756B] py-4 text-center">Pool B is empty. Add players above.</p>
                ) : (
                  <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                    {poolB.map((player) => (
                      <div
                        key={player}
                        className="flex items-center justify-between rounded border border-[#222222]/15 bg-white px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-[#222222]">{player}</span>
                        <button
                          onClick={() => handleRemoveFromPoolB(player)}
                          className="text-[#6B756B]/70 hover:text-red-600 transition"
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
            <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222222]/10 pb-4 mb-4">
                <div>
                  <h3 className="font-serif text-xl font-bold text-[#1E5336]">
                    Roulette Pairings History ({rouletteResults.length})
                  </h3>
                  <p className="text-xs text-[#6B756B]">
                    Review all blind pairs generated. Admins can delete or remove any pairing entry.
                  </p>
                </div>
                <span className="rounded bg-emerald-100 px-2 py-0.5 text-[9px] font-bold uppercase text-emerald-800">
                  Synced with Public Page
                </span>
              </div>

              {rouletteResults.length === 0 ? (
                <div className="py-12 text-center">
                  <Dices size={36} className="mx-auto text-[#6B756B]/40 mb-2" />
                  <p className="text-sm font-semibold text-[#6B756B]">No roulette pairings generated yet.</p>
                  <p className="text-xs text-[#6B756B]/70 mt-1">
                    Add players to Pool A and B and click "Generate / Spin Pair" above to create official blind matchups.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#222222]/10 bg-[#F3F0EC] text-[#6B756B] uppercase font-bold tracking-wider">
                        <th className="p-3">Pairing / Matchup</th>
                        <th className="p-3">Bracket & Court Allocation</th>
                        <th className="p-3">Date & Time</th>
                        <th className="p-3 text-right">Admin Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222222]/10">
                      {rouletteResults.map((res) => (
                        <tr key={res.id} className="hover:bg-[#F3F0EC]/40 transition">
                          <td className="py-3 font-semibold text-[#111827]">
                            <span className="text-[#1E5336]">{res.playerA}</span>
                            <span className="mx-1 text-[#E1A728] font-bold">&</span>
                            <span className="text-[#1E5336]">{res.playerB}</span>
                          </td>
                          <td className="py-3">
                            <span className="inline-block rounded bg-[#1E5336]/10 px-2 py-0.5 font-bold text-[#1E5336]">
                              {res.bracketPlacement}
                            </span>
                          </td>
                          <td className="py-3 text-[#6B756B] font-mono text-[11px]">
                            {res.timestamp}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              onClick={() => deleteRouletteResult(res.id)}
                              className="inline-flex items-center gap-1 rounded bg-red-50 px-2 py-1 text-[10px] font-bold uppercase text-red-600 hover:bg-red-100 transition"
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
        )}
      </div>
    </div>
  )
}
