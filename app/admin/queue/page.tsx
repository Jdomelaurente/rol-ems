'use client'

import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import { usePickleball } from '@/context/PickleballContext'
import {
  AIQueuePlayer,
  QUEUE_SKILL_LEVELS,
  QueueMatchup,
  QueuePairingMode,
  QueueSkillLevel,
  getPickleballCourtNames,
  isSamePickleballCourt,
} from '@/lib/data'
import {
  buildSuggestedNextMatch,
  computeQueueLeaderboard,
  getSkillBadgeClasses,
  normalizeSkillLevel,
} from '@/lib/queue-engine'
import {
  ArrowLeft,
  CheckCircle2,
  Edit,
  ExternalLink,
  Loader2,
  Medal,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Shuffle,
  Swords,
  Trash2,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react'

type QueueTab = 'players' | 'queue' | 'leaderboard'

function PlayerWithBadge({
  name,
  level,
  highlight,
}: {
  name: string
  level?: string | null
  highlight?: boolean
}) {
  const norm = normalizeSkillLevel(level)
  return (
    <span className={`inline-flex items-center gap-1.5 flex-wrap ${highlight ? 'font-bold text-[#1E5336]' : ''}`}>
      <span>{name}</span>
      <span
        className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold leading-none ${getSkillBadgeClasses(norm)}`}
      >
        {norm}
      </span>
    </span>
  )
}

export default function AdminPickleballQueuePage() {
  const {
    aiQueuePlayers = [],
    queuePairs = [],
    queueMatchups = [],
    opponentHistory = [],
    queueSettings,
    queueAction,
  } = usePickleball()

  const [activeTab, setActiveTab] = useState<QueueTab>('players')
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // Confirmation modal (reset queue / delete confirmation)
  const [confirmationModal, setConfirmationModal] = useState<{
    isOpen: boolean
    title: string
    description: string
    confirmLabel: string
    isDestructive?: boolean
    onConfirm: () => Promise<void> | void
  } | null>(null)

  // Player Valid ID preview (preserved for Open Play registered players)
  const [viewingPlayerId, setViewingPlayerId] = useState<{ name: string; idUrl: string } | null>(null)

  // ── TAB 1: PLAYER REGISTRATION & ROSTER STATE ──────────────────────────────
  const [playerNameInput, setPlayerNameInput] = useState('')
  const [playerSkillInput, setPlayerSkillInput] = useState<QueueSkillLevel>('Intermediate')
  const [playerSearch, setPlayerSearch] = useState('')
  const [editingPlayer, setEditingPlayer] = useState<AIQueuePlayer | null>(null)
  const [editName, setEditName] = useState('')
  const [editSkill, setEditSkill] = useState<QueueSkillLevel>('Intermediate')
  const [editStatus, setEditStatus] = useState<'waiting' | 'resting'>('waiting')
  const [editFixedPartner, setEditFixedPartner] = useState('')

  // Fixed team quick-pair bar (in Fixed Pairing mode)
  const [fixedP1, setFixedP1] = useState('')
  const [fixedP2, setFixedP2] = useState('')

  // ── TAB 2: QUEUE, COURTS & SCORING STATE ───────────────────────────────────
  const [inlineScores, setInlineScores] = useState<Record<string, { scoreA: number; scoreB: number }>>({})
  const [editingMatch, setEditingMatch] = useState<QueueMatchup | null>(null)
  const [modalScoreA, setModalScoreA] = useState(11)
  const [modalScoreB, setModalScoreB] = useState(7)
  const [modalScoreError, setModalScoreError] = useState<string | null>(null)
  const [autoSuggestedMatch, setAutoSuggestedMatch] = useState<QueueMatchup | null>(null)

  // ── TAB 3: LEADERBOARD STATE ───────────────────────────────────────────────
  const [levelFilter, setLevelFilter] = useState<QueueSkillLevel | 'ALL'>('ALL')
  const [leaderboardSearch, setLeaderboardSearch] = useState('')

  const playerLevelMap = useMemo(() => {
    const map = new Map<string, QueueSkillLevel>()
    aiQueuePlayers.forEach((p) => {
      map.set(p.name.trim().toLowerCase(), normalizeSkillLevel(p.skillLevel))
    })
    return map
  }, [aiQueuePlayers])

  const getPlayerLevel = (name: string): QueueSkillLevel => {
    return playerLevelMap.get(name.trim().toLowerCase()) || 'Intermediate'
  }

  const filteredPlayers = useMemo(() => {
    const q = playerSearch.trim().toLowerCase()
    return aiQueuePlayers.filter((p) => !q || p.name.toLowerCase().includes(q))
  }, [aiQueuePlayers, playerSearch])

  const activePlayers = useMemo(
    () => aiQueuePlayers.filter((p) => p.status !== 'resting'),
    [aiQueuePlayers]
  )

  const restingPlayers = useMemo(
    () => aiQueuePlayers.filter((p) => p.status === 'resting'),
    [aiQueuePlayers]
  )

  const courtNames = useMemo(
    () => getPickleballCourtNames(queueSettings.courtCount || 3),
    [queueSettings.courtCount]
  )

  const ongoingMatches = useMemo(
    () => queueMatchups.filter((m) => m.status === 'ongoing'),
    [queueMatchups]
  )

  const upNextMatches = useMemo(
    () => queueMatchups.filter((m) => m.status === 'ready' || m.status === 'waiting'),
    [queueMatchups]
  )

  const completedMatches = useMemo(
    () =>
      queueMatchups
        .filter((m) => m.status === 'completed')
        .sort((a, b) => b.matchNumber - a.matchNumber),
    [queueMatchups]
  )

  const waitingForMatchPlayers = useMemo(() => {
    const busy = new Set<string>()
    ongoingMatches.forEach((m) => {
      busy.add(m.pairA.player1.trim().toLowerCase())
      busy.add(m.pairA.player2.trim().toLowerCase())
      busy.add(m.pairB.player1.trim().toLowerCase())
      busy.add(m.pairB.player2.trim().toLowerCase())
    })
    return activePlayers
      .filter((p) => !busy.has(p.name.trim().toLowerCase()))
      .sort((a, b) => (a.gamesPlayed || 0) - (b.gamesPlayed || 0))
  }, [activePlayers, ongoingMatches])

  const computedSuggestedMatch = useMemo(() => {
    if (autoSuggestedMatch) return autoSuggestedMatch
    return buildSuggestedNextMatch(
      aiQueuePlayers,
      queuePairs,
      queueMatchups,
      opponentHistory,
      queueSettings,
      courtNames.find((c) => !ongoingMatches.some((m) => isSamePickleballCourt(m.court, c))) || courtNames[0]
    )
  }, [autoSuggestedMatch, aiQueuePlayers, queuePairs, queueMatchups, opponentHistory, queueSettings, courtNames, ongoingMatches])

  const filteredLeaderboard = useMemo(() => {
    const rows = computeQueueLeaderboard(aiQueuePlayers, [], opponentHistory, levelFilter)
    const q = leaderboardSearch.trim().toLowerCase()
    return rows.filter((r) => !q || r.name.toLowerCase().includes(q))
  }, [aiQueuePlayers, opponentHistory, levelFilter, leaderboardSearch])

  const notify = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message })
  }

  // ── HANDLERS: PLAYERS ──────────────────────────────────────────────────────
  const handleAddPlayer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!playerNameInput.trim()) return
    setBusyAction('add_player')
    const res = await queueAction({
      action: 'add_player',
      name: playerNameInput.trim(),
      skillLevel: playerSkillInput,
    })
    setBusyAction(null)
    if (!res.success) {
      notify('error', res.error || 'Could not add player.')
      return
    }
    setPlayerNameInput('')
    notify('success', res.message || 'Player added to queue.')
  }

  const handleOpenEditPlayer = (p: AIQueuePlayer) => {
    setEditingPlayer(p)
    setEditName(p.name)
    setEditSkill(normalizeSkillLevel(p.skillLevel))
    setEditStatus(p.status === 'resting' ? 'resting' : 'waiting')
    setEditFixedPartner(p.fixedPartner || '')
  }

  const handleSaveEditPlayer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingPlayer) return
    setBusyAction('update_player')
    const res = await queueAction({
      action: 'update_player',
      playerId: editingPlayer.id,
      name: editName.trim(),
      skillLevel: editSkill,
      status: editStatus,
      fixedPartner: editFixedPartner || null,
    })
    setBusyAction(null)
    if (!res.success) {
      notify('error', res.error || 'Could not update player.')
      return
    }
    setEditingPlayer(null)
    notify('success', res.message || 'Player updated.')
  }

  const handleToggleResting = async (p: AIQueuePlayer) => {
    const nextStatus = p.status === 'resting' ? 'waiting' : 'resting'
    setBusyAction(`toggle-${p.id}`)
    const res = await queueAction({
      action: 'toggle_player_status',
      playerId: p.id,
      status: nextStatus,
    })
    setBusyAction(null)
    if (!res.success) {
      notify('error', res.error || 'Failed to update player status.')
      return
    }
    notify('success', res.message || 'Updated status.')
  }

  const handleRemovePlayer = async (p: AIQueuePlayer) => {
    setBusyAction(`remove-${p.id}`)
    const res = await queueAction({
      action: 'remove_player',
      playerId: p.id,
    })
    setBusyAction(null)
    if (!res.success) {
      notify('error', res.error || 'Failed to remove player.')
      return
    }
    notify('success', res.message || `Removed ${p.name}.`)
  }

  const handleSetFixedTeam = async () => {
    if (!fixedP1 || !fixedP2 || fixedP1 === fixedP2) {
      notify('error', 'Choose two different players to pair as a Fixed Team.')
      return
    }
    setBusyAction('set_fixed_pair')
    const res = await queueAction({
      action: 'set_fixed_pair',
      player1Name: fixedP1,
      player2Name: fixedP2,
    })
    setBusyAction(null)
    if (!res.success) {
      notify('error', res.error || 'Could not lock fixed team.')
      return
    }
    setFixedP1('')
    setFixedP2('')
    notify('success', res.message || 'Fixed team locked!')
  }

  const handleConfirmResetQueue = () => {
    setConfirmationModal({
      isOpen: true,
      title: 'Reset Queue Session?',
      description: 'This clears all queue players, teams, and active court matches. Completed match history & stats stay preserved.',
      confirmLabel: 'Clear Active Queue',
      isDestructive: true,
      onConfirm: async () => {
        setBusyAction('reset_queue')
        const res = await queueAction({ action: 'reset_queue' })
        setBusyAction(null)
        setConfirmationModal(null)
        setAutoSuggestedMatch(null)
        if (res.success) notify('success', res.message || 'Queue reset.')
        else notify('error', res.error || 'Reset failed.')
      },
    })
  }

  // ── HANDLERS: SETTINGS, SHUFFLE & MATCHES ──────────────────────────────────
  const handleUpdateSettings = async (patch: Partial<typeof queueSettings>) => {
    setBusyAction('settings')
    setAutoSuggestedMatch(null)
    const res = await queueAction({
      action: 'update_settings',
      settings: patch,
    })
    setBusyAction(null)
    if (!res.success) notify('error', res.error || 'Could not save settings.')
    else notify('success', res.message || 'Settings updated.')
  }

  const handleShufflePartners = async () => {
    setBusyAction('shuffle_partners')
    setAutoSuggestedMatch(null)
    const res = await queueAction({ action: 'shuffle_pairs', autoSave: true })
    setBusyAction(null)
    if (!res.success) notify('error', res.error || 'Failed to shuffle partners.')
    else notify('success', res.message || 'Partners shuffled!')
  }

  const handleShuffleOpponents = async () => {
    setBusyAction('shuffle_opponents')
    setAutoSuggestedMatch(null)
    const res = await queueAction({ action: 'shuffle_opponents', autoSave: true })
    setBusyAction(null)
    if (!res.success) notify('error', res.error || 'Failed to shuffle opponents.')
    else notify('success', res.message || 'Opponents shuffled!')
  }

  const handleShuffleAll = async () => {
    setBusyAction('shuffle_all')
    setAutoSuggestedMatch(null)
    const res = await queueAction({ action: 'shuffle_all' })
    setBusyAction(null)
    if (!res.success) notify('error', res.error || 'Failed to shuffle all matchups.')
    else notify('success', res.message || 'Shuffled fresh partners & opponents!')
  }

  const handleGenerateNextMatch = async (court?: string, explicitMatch?: QueueMatchup) => {
    setBusyAction('generate_next')
    const res = await queueAction({
      action: 'generate_next_match',
      ...(court ? { court } : {}),
      ...(explicitMatch ? { match: explicitMatch } : {}),
    })
    setBusyAction(null)
    if (!res.success) {
      notify('error', res.error || 'Could not generate next match.')
      return
    }
    setAutoSuggestedMatch(res.suggestedMatch || null)
    notify('success', res.message || 'Match ready!')
  }

  const getCourtScoreInput = (matchId: string) => {
    return inlineScores[matchId] || { scoreA: queueSettings.pointsToWin || 11, scoreB: 7 }
  }

  const setCourtScoreField = (matchId: string, side: 'scoreA' | 'scoreB', val: number) => {
    const cur = getCourtScoreInput(matchId)
    setInlineScores((prev) => ({
      ...prev,
      [matchId]: { ...cur, [side]: Math.max(0, Number.isFinite(val) ? val : 0) },
    }))
  }

  const handleSaveInlineScore = async (match: QueueMatchup) => {
    const { scoreA, scoreB } = getCourtScoreInput(match.id)
    setBusyAction(`score-${match.id}`)
    const res = await queueAction({
      action: 'complete_match',
      matchId: match.id,
      match,
      scoreA,
      scoreB,
    })
    setBusyAction(null)
    if (!res.success) {
      notify('error', res.error || 'Could not save result.')
      return
    }
    setAutoSuggestedMatch(res.suggestedMatch || null)
    notify('success', res.message || `Saved ${scoreA} - ${scoreB}!`)
  }

  const handleOpenEditScoreModal = (match: QueueMatchup) => {
    setEditingMatch(match)
    setModalScoreA(match.team1Score || queueSettings.pointsToWin || 11)
    setModalScoreB(match.team2Score || 7)
    setModalScoreError(null)
  }

  const handleSaveModalScore = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingMatch) return
    setBusyAction('modal_score')
    const res = await queueAction({
      action: editingMatch.status === 'completed' ? 'edit_match_score' : 'complete_match',
      matchId: editingMatch.id,
      match: editingMatch,
      scoreA: modalScoreA,
      scoreB: modalScoreB,
    })
    setBusyAction(null)
    if (!res.success) {
      setModalScoreError(res.error || 'Invalid score.')
      return
    }
    if (res.suggestedMatch) setAutoSuggestedMatch(res.suggestedMatch)
    setEditingMatch(null)
    notify('success', res.message || 'Score updated!')
  }

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pb-20">
      {/* Header Banner */}
      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-4 sm:px-6 py-6">
        <div className="mx-auto max-w-6xl">
          <Link
            href="/admin/dashboard"
            className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#1E5336] hover:underline mb-2"
          >
            <ArrowLeft size={14} /> Dashboard
          </Link>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="font-serif text-3xl sm:text-4xl text-[#1E5336]">
                Pickleball Queue Manager
              </h1>
              <p className="mt-1 text-xs text-[#6B756B]">
                Register players, pick Fixed or Mix pairing, generate fair court matches, enter scores, and track Wins.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[#1E5336]/20 bg-[#1E5336]/10 px-3 py-1.5 text-xs font-bold text-[#1E5336]">
                {queueSettings.pairingMode === 'fixed' ? 'Fixed Pairing' : 'Mix Pairing'} · {queueSettings.courtCount} Courts
              </span>
              <Link
                href="/pickleball/tournament/queue"
                className="flex items-center gap-1.5 rounded-lg bg-[#1E5336] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#153b26] transition"
              >
                <ExternalLink size={14} /> Public View
              </Link>
            </div>
          </div>

          {/* ONLY 3 MAIN TABS: Players | Queue | Leaderboard */}
          <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
            {[
              { id: 'players' as const, label: 'Players', count: aiQueuePlayers.length, icon: Users },
              { id: 'queue' as const, label: 'Queue', count: ongoingMatches.length + upNextMatches.length, icon: Swords },
              { id: 'leaderboard' as const, label: 'Leaderboard', count: filteredLeaderboard.length, icon: Medal },
            ].map(({ id, label, count, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex items-center justify-center gap-2 py-3 px-3 sm:px-5 rounded-xl text-sm font-bold border-2 transition ${
                  activeTab === id
                    ? 'bg-[#1E5336] text-white border-[#1E5336] shadow-sm'
                    : 'bg-white text-[#1E5336] border-[#1E5336]/20 hover:border-[#1E5336]'
                }`}
              >
                <Icon size={17} className={activeTab === id ? 'text-[#E1A728]' : ''} />
                <span>{label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-black ${
                    activeTab === id ? 'bg-white/20 text-white' : 'bg-[#1E5336]/10 text-[#1E5336]'
                  }`}
                >
                  {count}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 space-y-6">
        {/* Feedback Toast Banner */}
        {feedback && (
          <div
            className={`rounded-xl border p-4 flex items-center justify-between gap-3 text-sm font-semibold shadow-xs ${
              feedback.type === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-rose-300 bg-rose-50 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <X size={18} />}
              <span>{feedback.message}</span>
            </div>
            <button type="button" onClick={() => setFeedback(null)} className="text-xs font-bold px-2">
              ✕
            </button>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════ */}
        {/* TAB 1: PLAYERS (Short Form + Colored Badges + Active/Resting + Edit) */}
        {/* ════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'players' && (
          <div className="space-y-6">
            {/* Simple 2-Field Player Registration Form */}
            <form
              onSubmit={handleAddPlayer}
              className="rounded-2xl border border-[#222222]/15 bg-[#FDFBF7] p-5 sm:p-6 shadow-xs space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-2xl text-[#1E5336]">Add Player to Queue</h2>
                  <p className="text-xs text-[#6B756B]">Enter player name and pick their skill level.</p>
                </div>
                {aiQueuePlayers.length > 0 && (
                  <button
                    type="button"
                    onClick={handleConfirmResetQueue}
                    className="rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50"
                  >
                    Clear Active Queue
                  </button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-12 items-end">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Player Name
                  </label>
                  <input
                    type="text"
                    required
                    value={playerNameInput}
                    onChange={(e) => setPlayerNameInput(e.target.value)}
                    placeholder="e.g. Maria Santos"
                    className="w-full rounded-xl border-2 border-[#222222]/15 bg-white px-4 py-3 text-sm font-semibold outline-none focus:border-[#1E5336]"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Skill Level
                  </label>
                  <select
                    value={playerSkillInput}
                    onChange={(e) => setPlayerSkillInput(e.target.value as QueueSkillLevel)}
                    className="w-full rounded-xl border-2 border-[#222222]/15 bg-white px-3 py-3 text-sm font-bold outline-none focus:border-[#1E5336]"
                  >
                    {QUEUE_SKILL_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={busyAction === 'add_player' || !playerNameInput.trim()}
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1E5336] py-3.5 px-4 text-sm font-bold uppercase tracking-wider text-white hover:bg-[#153b26] disabled:opacity-50 transition shadow-sm"
                  >
                    {busyAction === 'add_player' ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                    <span>Add Player</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Fixed Pairing Helper (Visible when Fixed Mode is selected) */}
            {queueSettings.pairingMode === 'fixed' && activePlayers.length >= 2 && (
              <div className="rounded-2xl border-2 border-[#1E5336]/20 bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#E1A728]">
                      Fixed Pairing Mode Active
                    </span>
                    <h3 className="font-serif text-xl text-[#1E5336]">
                      Lock Partner Teams ({queuePairs.length} Teams)
                    </h3>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleShufflePartners}
                    className="flex items-center gap-1.5 rounded-xl border border-[#1E5336] bg-[#FDFBF7] px-4 py-2 text-xs font-bold uppercase text-[#1E5336] hover:bg-[#1E5336] hover:text-white transition"
                  >
                    <Shuffle size={14} /> Auto-Pair Partners
                  </button>
                </div>

                <div className="grid gap-2 sm:grid-cols-12 items-center">
                  <select
                    value={fixedP1}
                    onChange={(e) => setFixedP1(e.target.value)}
                    className="sm:col-span-4 rounded-xl border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2.5 text-sm font-semibold"
                  >
                    <option value="">Select Player A...</option>
                    {activePlayers.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name} ({normalizeSkillLevel(p.skillLevel)})
                      </option>
                    ))}
                  </select>
                  <select
                    value={fixedP2}
                    onChange={(e) => setFixedP2(e.target.value)}
                    className="sm:col-span-4 rounded-xl border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2.5 text-sm font-semibold"
                  >
                    <option value="">Select Player B...</option>
                    {activePlayers
                      .filter((p) => p.name !== fixedP1)
                      .map((p) => (
                        <option key={p.id} value={p.name}>
                          {p.name} ({normalizeSkillLevel(p.skillLevel)})
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!fixedP1 || !fixedP2 || busyAction !== null}
                    onClick={handleSetFixedTeam}
                    className="sm:col-span-4 rounded-xl bg-[#E1A728] py-2.5 px-4 text-xs font-extrabold uppercase tracking-wider text-[#111827] hover:bg-[#c48e1a] disabled:opacity-50"
                  >
                    Lock Fixed Team (A + B)
                  </button>
                </div>

                {queuePairs.length > 0 && (
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 pt-1">
                    {queuePairs.map((pair) => (
                      <div
                        key={pair.id}
                        className="rounded-xl border border-[#1E5336]/20 bg-[#FDFBF7] p-3 flex items-center justify-between text-xs"
                      >
                        <div className="space-y-1">
                          <span className="text-[10px] font-black uppercase text-[#1E5336]">
                            Team #{pair.pairNumber}
                          </span>
                          <div className="flex flex-col gap-1">
                            <PlayerWithBadge name={pair.player1} level={getPlayerLevel(pair.player1)} highlight />
                            <PlayerWithBadge name={pair.player2} level={getPlayerLevel(pair.player2)} highlight />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Player Roster Table / Cards */}
            <div className="rounded-2xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <h3 className="font-serif text-xl text-[#1E5336]">
                    Players ({aiQueuePlayers.length})
                  </h3>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                    {activePlayers.length} Active
                  </span>
                  <span className="rounded-full bg-stone-200 px-2.5 py-0.5 text-xs font-bold text-stone-700">
                    {restingPlayers.length} Resting
                  </span>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B756B]" />
                  <input
                    type="text"
                    value={playerSearch}
                    onChange={(e) => setPlayerSearch(e.target.value)}
                    placeholder="Search player..."
                    className="w-full rounded-xl border border-[#222222]/20 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-[#1E5336]"
                  />
                </div>
              </div>

              {filteredPlayers.length === 0 ? (
                <div className="py-12 text-center text-[#6B756B]">
                  <Users size={34} className="mx-auto text-[#E1A728] mb-2" />
                  <p className="text-sm font-bold text-[#1E5336]">No Players Yet</p>
                  <p className="text-xs mt-1">Add players above with Name and Skill Level to start.</p>
                </div>
              ) : (
                <div className="overflow-x-auto bg-white rounded-xl border border-[#222222]/10">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F3F0EC] border-b border-[#222222]/10 text-[10px] uppercase font-extrabold tracking-wider text-[#6B756B]">
                      <tr>
                        <th className="p-3">Player</th>
                        <th className="p-3 text-center">Games</th>
                        <th className="p-3 text-center">Wins</th>
                        <th className="p-3 text-center">Losses</th>
                        <th className="p-3 text-center">Status</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222222]/10">
                      {filteredPlayers.map((p) => {
                        const isResting = p.status === 'resting'
                        const isPlaying = p.status === 'playing' || p.status === 'in-match'
                        const gp = Math.max(p.gamesPlayed || 0, (p.wins || 0) + (p.losses || 0))
                        return (
                          <tr key={p.id} className={isResting ? 'opacity-65 bg-stone-50' : 'hover:bg-amber-50/30'}>
                            <td className="p-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <PlayerWithBadge name={p.name} level={p.skillLevel} highlight />
                                {p.validIdUrl && (
                                  <button
                                    type="button"
                                    onClick={() => setViewingPlayerId({ name: p.name, idUrl: p.validIdUrl! })}
                                    className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800 hover:bg-emerald-200"
                                  >
                                    <ShieldCheck size={10} /> ID
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="p-3 text-center font-mono font-bold text-[#222222]">{gp}</td>
                            <td className="p-3 text-center font-mono font-bold text-emerald-700">{p.wins || 0}</td>
                            <td className="p-3 text-center font-mono font-bold text-rose-700">{p.losses || 0}</td>
                            <td className="p-3 text-center">
                              <button
                                type="button"
                                disabled={isPlaying || busyAction === `toggle-${p.id}`}
                                onClick={() => handleToggleResting(p)}
                                className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                                  isPlaying
                                    ? 'bg-emerald-600 text-white cursor-default'
                                    : isResting
                                    ? 'bg-stone-200 text-stone-700 hover:bg-emerald-100 hover:text-emerald-800'
                                    : 'bg-emerald-100 text-emerald-800 hover:bg-stone-200 hover:text-stone-800'
                                }`}
                              >
                                {isPlaying ? 'Playing' : isResting ? 'Resting' : 'Active'}
                              </button>
                            </td>
                            <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleOpenEditPlayer(p)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#1E5336]/30 px-2.5 py-1.5 text-[11px] font-bold text-[#1E5336] hover:bg-[#1E5336] hover:text-white"
                              >
                                <Edit size={12} /> Edit
                              </button>
                              <button
                                type="button"
                                disabled={busyAction === `remove-${p.id}`}
                                onClick={() => handleRemovePlayer(p)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-600 hover:text-white"
                              >
                                <Trash2 size={12} />
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════ */}
        {/* TAB 2: QUEUE (Settings + Shuffle + Generate + Now Playing + Up Next) */}
        {/* ════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'queue' && (
          <div className="space-y-6">
            {/* Session Mode & Court Settings Bar */}
            <div className="rounded-2xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#1E5336]">
                  <Settings size={15} className="text-[#E1A728]" />
                  <span>Session Mode &amp; Court Settings</span>
                </div>

                {/* Two Pairing Modes: Fixed Pairing vs Mix Pairing */}
                <div className="inline-flex rounded-xl border border-[#1E5336]/25 bg-white p-1">
                  {(['fixed', 'mix'] as QueuePairingMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      disabled={busyAction === 'settings'}
                      onClick={() => handleUpdateSettings({ pairingMode: mode })}
                      className={`px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wider transition ${
                        queueSettings.pairingMode === mode
                          ? 'bg-[#1E5336] text-white shadow-xs'
                          : 'text-[#6B756B] hover:text-[#1E5336]'
                      }`}
                    >
                      {mode === 'fixed' ? 'Fixed Pairing' : 'Mix Pairing'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-xl border border-[#222222]/10 bg-white p-3 flex items-center justify-between">
                  <span className="font-bold text-[#6B756B]">Courts</span>
                  <select
                    aria-label="Number of Courts"
                    value={queueSettings.courtCount}
                    onChange={(e) => handleUpdateSettings({ courtCount: Number(e.target.value) })}
                    className="rounded-lg border border-[#222222]/20 px-2.5 py-1 font-extrabold text-[#1E5336] bg-[#FDFBF7]"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'Court' : 'Courts'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="rounded-xl border border-[#222222]/10 bg-white p-3 flex items-center justify-between">
                  <span className="font-bold text-[#6B756B]">Points to Win</span>
                  <select
                    aria-label="Points to Win"
                    value={queueSettings.pointsToWin}
                    onChange={(e) => handleUpdateSettings({ pointsToWin: Number(e.target.value) })}
                    className="rounded-lg border border-[#222222]/20 px-2.5 py-1 font-extrabold text-[#1E5336] bg-[#FDFBF7]"
                  >
                    {[7, 11, 15, 21].map((pts) => (
                      <option key={pts} value={pts}>
                        {pts} pts
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => handleUpdateSettings({ winByTwo: !queueSettings.winByTwo })}
                  className={`rounded-xl border p-3 flex items-center justify-between font-bold transition ${
                    queueSettings.winByTwo
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : 'border-[#222222]/15 bg-white text-[#6B756B]'
                  }`}
                >
                  <span>Win by 2</span>
                  <span className="rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase bg-white border">
                    {queueSettings.winByTwo ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleUpdateSettings({ balanceByLevel: !queueSettings.balanceByLevel })}
                  className={`rounded-xl border p-3 flex items-center justify-between font-bold transition ${
                    queueSettings.balanceByLevel
                      ? 'border-amber-300 bg-amber-50 text-amber-900'
                      : 'border-[#222222]/15 bg-white text-[#6B756B]'
                  }`}
                >
                  <span>Balance by Level</span>
                  <span className="rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase bg-white border">
                    {queueSettings.balanceByLevel ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>

              {/* Primary Match & Shuffle Action Buttons */}
              <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 pt-2 border-t border-[#222222]/10">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => handleGenerateNextMatch()}
                  className="flex-1 min-w-[220px] flex items-center justify-center gap-2 rounded-xl bg-[#1E5336] py-3.5 px-5 text-sm font-extrabold uppercase tracking-wider text-white hover:bg-[#153b26] disabled:opacity-50 shadow-sm transition"
                >
                  {busyAction === 'generate_next' ? <Loader2 size={18} className="animate-spin" /> : <Zap size={18} className="text-[#E1A728]" />}
                  <span>Generate Next Match</span>
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleShufflePartners}
                  className="flex items-center justify-center gap-2 rounded-xl border-2 border-[#1E5336] bg-white py-3 px-4 text-xs font-extrabold uppercase tracking-wider text-[#1E5336] hover:bg-[#1E5336] hover:text-white disabled:opacity-50 transition"
                >
                  <Shuffle size={15} />
                  <span>Shuffle Partners</span>
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleShuffleOpponents}
                  className="flex items-center justify-center gap-2 rounded-xl border-2 border-[#E1A728] bg-[#FFFDF5] py-3 px-4 text-xs font-extrabold uppercase tracking-wider text-[#111827] hover:bg-[#E1A728] disabled:opacity-50 transition"
                >
                  <Swords size={15} />
                  <span>Shuffle Opponents</span>
                </button>

                {queueSettings.pairingMode === 'mix' && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleShuffleAll}
                    className="flex items-center justify-center gap-2 rounded-xl bg-[#E1A728] py-3 px-4 text-xs font-extrabold uppercase tracking-wider text-[#111827] hover:bg-[#c48e1a] disabled:opacity-50 transition"
                  >
                    <RefreshCw size={15} />
                    <span>Shuffle All</span>
                  </button>
                )}
              </div>
            </div>

            {/* NOW PLAYING (PER COURT) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-2xl text-[#1E5336] flex items-center gap-2">
                  <PlayCircle size={22} className="text-emerald-700" />
                  <span>Now Playing ({ongoingMatches.length}/{courtNames.length} Courts)</span>
                </h2>
              </div>

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {courtNames.map((courtName) => {
                  const courtMatch = ongoingMatches.find((m) => isSamePickleballCourt(m.court, courtName))

                  if (!courtMatch) {
                    const suggestion =
                      upNextMatches[0] ||
                      (computedSuggestedMatch
                        ? { ...computedSuggestedMatch, court: courtName }
                        : null)
                    return (
                      <div
                        key={courtName}
                        className="rounded-2xl border-2 border-dashed border-[#1E5336]/25 bg-[#FDFBF7] p-5 flex flex-col justify-between space-y-4"
                      >
                        <div className="flex items-center justify-between">
                          <span className="rounded-lg bg-[#1E5336]/10 px-3 py-1 text-xs font-extrabold text-[#1E5336]">
                            {courtName}
                          </span>
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                            Open
                          </span>
                        </div>

                        {suggestion ? (
                          <div className="rounded-xl border border-[#E1A728]/50 bg-white p-3.5 space-y-2 text-xs">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#b8850f] block">
                              Auto-Suggested Next Match
                            </span>
                            <div className="space-y-1">
                              <div className="font-bold text-[#1E5336]">Team 1:</div>
                              <div className="flex flex-col gap-1">
                                <PlayerWithBadge name={suggestion.pairA.player1} level={getPlayerLevel(suggestion.pairA.player1)} />
                                <PlayerWithBadge name={suggestion.pairA.player2} level={getPlayerLevel(suggestion.pairA.player2)} />
                              </div>
                            </div>
                            <div className="text-[10px] font-extrabold text-[#6B756B] text-center">VS</div>
                            <div className="space-y-1">
                              <div className="font-bold text-[#1E5336]">Team 2:</div>
                              <div className="flex flex-col gap-1">
                                <PlayerWithBadge name={suggestion.pairB.player1} level={getPlayerLevel(suggestion.pairB.player1)} />
                                <PlayerWithBadge name={suggestion.pairB.player2} level={getPlayerLevel(suggestion.pairB.player2)} />
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => handleGenerateNextMatch(courtName, suggestion)}
                              className="w-full mt-2 rounded-xl bg-[#1E5336] py-2.5 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#153b26]"
                            >
                              Put on {courtName}
                            </button>
                          </div>
                        ) : (
                          <div className="py-6 text-center text-xs text-[#6B756B]">
                            Add at least 4 active players, then tap <strong>Generate Next Match</strong>.
                          </div>
                        )}
                      </div>
                    )
                  }

                  const scoreVal = getCourtScoreInput(courtMatch.id)
                  return (
                    <div
                      key={courtName}
                      className="rounded-2xl border-2 border-[#1E5336] bg-white p-5 shadow-sm flex flex-col justify-between space-y-4"
                    >
                      <div className="flex items-center justify-between border-b border-[#222222]/10 pb-2.5">
                        <span className="rounded-lg bg-[#1E5336] px-3 py-1 text-xs font-extrabold text-white">
                          {courtName} · Match #{courtMatch.matchNumber}
                        </span>
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-amber-900">
                          Playing
                        </span>
                      </div>

                      {/* Teams & Direct Inline Score Inputs */}
                      <div className="space-y-3 text-xs">
                        <div className="rounded-xl bg-[#FDFBF7] border border-[#222222]/10 p-3 flex items-center justify-between gap-3">
                          <div className="min-w-0 flex flex-col gap-1">
                            <span className="text-[10px] font-bold uppercase text-[#6B756B]">Team 1</span>
                            <PlayerWithBadge name={courtMatch.pairA.player1} level={getPlayerLevel(courtMatch.pairA.player1)} highlight />
                            <PlayerWithBadge name={courtMatch.pairA.player2} level={getPlayerLevel(courtMatch.pairA.player2)} highlight />
                          </div>
                          <input
                            type="number"
                            min={0}
                            aria-label={`${courtName} Team 1 Score`}
                            value={scoreVal.scoreA}
                            onChange={(e) => setCourtScoreField(courtMatch.id, 'scoreA', Number(e.target.value))}
                            className="w-16 rounded-xl border-2 border-[#1E5336]/30 bg-white py-2 text-center font-mono text-xl font-black text-[#1E5336] outline-none focus:border-[#1E5336]"
                          />
                        </div>

                        <div className="rounded-xl bg-[#FDFBF7] border border-[#222222]/10 p-3 flex items-center justify-between gap-3">
                          <div className="min-w-0 flex flex-col gap-1">
                            <span className="text-[10px] font-bold uppercase text-[#6B756B]">Team 2</span>
                            <PlayerWithBadge name={courtMatch.pairB.player1} level={getPlayerLevel(courtMatch.pairB.player1)} highlight />
                            <PlayerWithBadge name={courtMatch.pairB.player2} level={getPlayerLevel(courtMatch.pairB.player2)} highlight />
                          </div>
                          <input
                            type="number"
                            min={0}
                            aria-label={`${courtName} Team 2 Score`}
                            value={scoreVal.scoreB}
                            onChange={(e) => setCourtScoreField(courtMatch.id, 'scoreB', Number(e.target.value))}
                            className="w-16 rounded-xl border-2 border-[#1E5336]/30 bg-white py-2 text-center font-mono text-xl font-black text-[#1E5336] outline-none focus:border-[#1E5336]"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busyAction === `score-${courtMatch.id}`}
                        onClick={() => handleSaveInlineScore(courtMatch)}
                        className="w-full rounded-xl bg-emerald-700 py-3 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-emerald-800 disabled:opacity-50 shadow-xs"
                      >
                        {busyAction === `score-${courtMatch.id}` ? 'Saving...' : 'Save Result'}
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* UP NEXT (QUEUED MATCHES & WAITING PLAYERS BY FEWEST GAMES) */}
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-xs space-y-3">
                <h3 className="font-serif text-xl text-[#1E5336]">
                  Up Next Matches ({upNextMatches.length})
                </h3>
                {upNextMatches.length === 0 ? (
                  <p className="text-xs text-[#6B756B] py-4">
                    No queued matches waiting. Tap <strong>Generate Next Match</strong> or <strong>Shuffle Opponents</strong> to queue rounds.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {upNextMatches.map((m, idx) => (
                      <div key={m.id} className="rounded-xl border border-[#222222]/10 bg-white p-3.5 text-xs space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-[#1E5336]">
                            Up Next #{idx + 1} · Match #{m.matchNumber} ({m.court})
                          </span>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleGenerateNextMatch(m.court, m)}
                            className="rounded-lg bg-[#1E5336] px-3 py-1.5 text-[11px] font-bold uppercase text-white hover:bg-[#153b26]"
                          >
                            Start Now
                          </button>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-2 pt-1">
                          <div className="rounded bg-[#FDFBF7] p-2 space-y-1">
                            <PlayerWithBadge name={m.pairA.player1} level={getPlayerLevel(m.pairA.player1)} />
                            <PlayerWithBadge name={m.pairA.player2} level={getPlayerLevel(m.pairA.player2)} />
                          </div>
                          <div className="rounded bg-[#FDFBF7] p-2 space-y-1">
                            <PlayerWithBadge name={m.pairB.player1} level={getPlayerLevel(m.pairB.player1)} />
                            <PlayerWithBadge name={m.pairB.player2} level={getPlayerLevel(m.pairB.player2)} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Waiting Players Queue (Ordered by Fewest Games Played) */}
              <div className="rounded-2xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-xl text-[#1E5336]">
                    Waiting Priority ({waitingForMatchPlayers.length})
                  </h3>
                  <span className="text-[10px] font-bold uppercase text-[#6B756B]">
                    Fewest games play next
                  </span>
                </div>
                {waitingForMatchPlayers.length === 0 ? (
                  <p className="text-xs text-[#6B756B] py-4">No active players waiting right now.</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {waitingForMatchPlayers.map((p, idx) => (
                      <div
                        key={p.id}
                        className="rounded-xl border border-[#222222]/10 bg-white px-3 py-2.5 flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-bold text-[#1E5336]">#{idx + 1}</span>
                          <PlayerWithBadge name={p.name} level={p.skillLevel} />
                        </div>
                        <span className="font-mono text-[11px] font-bold text-[#6B756B] shrink-0">
                          {p.gamesPlayed || 0}G
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Completed Matches (with Edit Score Later) */}
            {completedMatches.length > 0 && (
              <div className="rounded-2xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-xs space-y-3">
                <h3 className="font-serif text-xl text-[#1E5336]">
                  Completed Matches ({completedMatches.length})
                </h3>
                <div className="space-y-2">
                  {completedMatches.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-[#222222]/10 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase text-[#6B756B]">
                          Match #{m.matchNumber} · {m.court}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={m.team1Score > m.team2Score ? 'font-extrabold text-[#1E5336]' : ''}>
                            {m.pairA.player1} &amp; {m.pairA.player2}
                          </span>
                          <span className="rounded bg-[#1E5336] px-2.5 py-0.5 font-mono text-sm font-black text-white">
                            {m.team1Score} – {m.team2Score}
                          </span>
                          <span className={m.team2Score > m.team1Score ? 'font-extrabold text-[#1E5336]' : ''}>
                            {m.pairB.player1} &amp; {m.pairB.player2}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenEditScoreModal(m)}
                        className="rounded-lg border border-[#1E5336] px-3 py-1.5 text-[11px] font-bold uppercase text-[#1E5336] hover:bg-[#1E5336] hover:text-white"
                      >
                        Edit Score
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════ */}
        {/* TAB 3: LEADERBOARD (Ranked by Wins -> Win Rate % -> Point Diff)     */}
        {/* ════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'leaderboard' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif text-2xl text-[#1E5336]">Wins &amp; Leaderboard</h2>
                  <p className="text-xs text-[#6B756B]">
                    Ranked by <strong>Wins</strong> first, then <strong>Win Rate %</strong>, then <strong>Point Difference</strong>.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(['ALL', ...QUEUE_SKILL_LEVELS] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setLevelFilter(lvl)}
                      className={`rounded-full px-3 py-1.5 text-xs font-bold border transition ${
                        levelFilter === lvl
                          ? 'bg-[#1E5336] text-white border-[#1E5336]'
                          : 'bg-white text-[#1E5336] border-[#222222]/15 hover:border-[#1E5336]'
                      }`}
                    >
                      {lvl === 'ALL' ? 'All Levels' : lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative max-w-xs">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B756B]" />
                <input
                  type="text"
                  value={leaderboardSearch}
                  onChange={(e) => setLeaderboardSearch(e.target.value)}
                  placeholder="Find player..."
                  className="w-full rounded-xl border border-[#222222]/20 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-[#1E5336]"
                />
              </div>

              {filteredLeaderboard.length === 0 ? (
                <div className="py-12 text-center text-[#6B756B]">
                  <Trophy size={34} className="mx-auto text-[#E1A728] mb-2" />
                  <p className="text-sm font-bold text-[#1E5336]">No Leaderboard Entries</p>
                  <p className="text-xs mt-1">Record match scores to update Wins, Win Rate %, and Point Difference.</p>
                </div>
              ) : (
                <div className="overflow-x-auto bg-white rounded-xl border border-[#222222]/10">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F3F0EC] border-b border-[#222222]/10 text-[10px] uppercase font-extrabold tracking-wider text-[#6B756B]">
                      <tr>
                        <th className="p-3 text-center">Rank</th>
                        <th className="p-3">Player</th>
                        <th className="p-3">Level</th>
                        <th className="p-3 text-center">Games Played</th>
                        <th className="p-3 text-center">Wins</th>
                        <th className="p-3 text-center">Losses</th>
                        <th className="p-3 text-center">Win Rate %</th>
                        <th className="p-3 text-center">Points For</th>
                        <th className="p-3 text-center">Points Against</th>
                        <th className="p-3 text-center">Point Difference</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222222]/10">
                      {filteredLeaderboard.map((row) => {
                        const diff = row.pointDiff ?? 0
                        return (
                          <tr key={row.id} className={row.rank <= 3 ? 'bg-amber-50/35' : 'hover:bg-black/2'}>
                            <td className="p-3 text-center font-mono font-black text-[#1E5336]">#{row.rank}</td>
                            <td className="p-3 font-bold text-[#222222]">{row.name}</td>
                            <td className="p-3">
                              <span
                                className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${getSkillBadgeClasses(row.skillLevel)}`}
                              >
                                {row.skillLevel || 'Intermediate'}
                              </span>
                            </td>
                            <td className="p-3 text-center font-mono">{row.matches}</td>
                            <td className="p-3 text-center font-mono font-extrabold text-emerald-700">{row.wins}</td>
                            <td className="p-3 text-center font-mono font-bold text-rose-700">{row.losses}</td>
                            <td className="p-3 text-center font-mono font-bold">{row.winRate}%</td>
                            <td className="p-3 text-center font-mono">{row.pointsFor ?? 0}</td>
                            <td className="p-3 text-center font-mono">{row.pointsAgainst ?? 0}</td>
                            <td
                              className={`p-3 text-center font-mono font-bold ${
                                diff > 0 ? 'text-emerald-700' : diff < 0 ? 'text-rose-700' : 'text-[#6B756B]'
                              }`}
                            >
                              {diff > 0 ? `+${diff}` : diff}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Edit Player Modal */}
      {editingPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <h3 className="font-serif text-xl text-[#1E5336]">Edit Player</h3>
              <button type="button" onClick={() => setEditingPlayer(null)} className="font-bold text-gray-500">
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveEditPlayer} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Player Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-[#222222]/20 bg-white p-2.5 font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Skill Level</label>
                <select
                  value={editSkill}
                  onChange={(e) => setEditSkill(e.target.value as QueueSkillLevel)}
                  className="w-full rounded-xl border border-[#222222]/20 bg-white p-2.5 font-bold"
                >
                  {QUEUE_SKILL_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Availability</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as 'waiting' | 'resting')}
                  className="w-full rounded-xl border border-[#222222]/20 bg-white p-2.5 font-bold"
                >
                  <option value="waiting">Active (In Queue)</option>
                  <option value="resting">Resting (Paused)</option>
                </select>
              </div>
              {queueSettings.pairingMode === 'fixed' && (
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Fixed Partner (Optional)</label>
                  <select
                    value={editFixedPartner}
                    onChange={(e) => setEditFixedPartner(e.target.value)}
                    className="w-full rounded-xl border border-[#222222]/20 bg-white p-2.5 font-semibold"
                  >
                    <option value="">None</option>
                    {aiQueuePlayers
                      .filter((p) => p.id !== editingPlayer.id)
                      .map((p) => (
                        <option key={p.id} value={p.name}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-3 border-t border-[#222222]/10">
                <button
                  type="button"
                  onClick={() => setEditingPlayer(null)}
                  className="rounded-xl border px-4 py-2 font-bold uppercase text-[#6B756B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'update_player'}
                  className="rounded-xl bg-[#1E5336] px-5 py-2 font-bold uppercase text-white hover:bg-[#153b26]"
                >
                  Save Player
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Score Modal */}
      {editingMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <h3 className="font-serif text-xl text-[#1E5336]">
                {editingMatch.status === 'completed' ? 'Edit Match Score' : 'Enter Score'} · Match #{editingMatch.matchNumber}
              </h3>
              <button type="button" onClick={() => setEditingMatch(null)} className="font-bold text-gray-500">
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveModalScore} className="space-y-4 text-xs">
              {modalScoreError && (
                <div className="rounded-lg border border-rose-300 bg-rose-50 p-2.5 text-rose-900 font-semibold">
                  {modalScoreError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border bg-white p-3 space-y-2 text-center">
                  <span className="font-bold text-[#1E5336] block">
                    {editingMatch.pairA.player1} &amp; {editingMatch.pairA.player2}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={modalScoreA}
                    onChange={(e) => setModalScoreA(Number(e.target.value))}
                    className="w-full rounded-xl border-2 border-[#1E5336]/30 p-2 text-center font-mono text-2xl font-black text-[#1E5336]"
                  />
                </div>
                <div className="rounded-xl border bg-white p-3 space-y-2 text-center">
                  <span className="font-bold text-[#1E5336] block">
                    {editingMatch.pairB.player1} &amp; {editingMatch.pairB.player2}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={modalScoreB}
                    onChange={(e) => setModalScoreB(Number(e.target.value))}
                    className="w-full rounded-xl border-2 border-[#1E5336]/30 p-2 text-center font-mono text-2xl font-black text-[#1E5336]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMatch(null)}
                  className="rounded-xl border px-4 py-2 font-bold uppercase text-[#6B756B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'modal_score'}
                  className="rounded-xl bg-[#1E5336] px-5 py-2 font-bold uppercase text-white hover:bg-[#153b26]"
                >
                  Save Result
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ID Viewer Modal (Preserved for Open Play Registered Players) */}
      {viewingPlayerId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <h3 className="font-serif text-xl text-[#1E5336]">{viewingPlayerId.name} — Verified ID</h3>
              <button type="button" onClick={() => setViewingPlayerId(null)} className="font-bold text-gray-500">
                ✕
              </button>
            </div>
            <img
              src={viewingPlayerId.idUrl}
              alt={`${viewingPlayerId.name} Valid ID`}
              className="max-h-96 w-full object-contain rounded-lg border bg-black/5"
            />
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmationModal && confirmationModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-xl space-y-4">
            <h3 className="font-serif text-xl font-bold text-[#1E5336]">{confirmationModal.title}</h3>
            <p className="text-xs text-[#6B756B] leading-relaxed">{confirmationModal.description}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmationModal(null)}
                className="rounded-xl border border-[#222222]/20 px-4 py-2 text-xs font-bold uppercase text-[#6B756B]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => confirmationModal.onConfirm()}
                className={`rounded-xl px-5 py-2 text-xs font-bold uppercase text-white ${
                  confirmationModal.isDestructive ? 'bg-rose-700 hover:bg-rose-800' : 'bg-[#1E5336] hover:bg-[#153b26]'
                }`}
              >
                {confirmationModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
