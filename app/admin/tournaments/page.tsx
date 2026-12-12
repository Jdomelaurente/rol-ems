'use client'

import React, { useState, useMemo, useEffect } from 'react'
import Link from 'next/link'
import { usePickleball } from '@/context/PickleballContext'
import {
  Tournament,
  BracketMatch,
  BracketRound,
  BracketSlot,
  BracketSetScore,
  KnockoutSourceType,
  KnockoutTemplateType,
  TournamentPair,
  TournamentFormat,
  TournamentMainCategory,
  TournamentDivisionTier,
  TournamentBracketBox,
  TOURNAMENT_MAIN_CATEGORIES,
  TOURNAMENT_DIVISION_TIERS,
  OFFICIAL_6_DIVISIONS,
  SINGLE_TOURNAMENT_LEVELS,
  TOURNAMENT_SKILL_CATEGORIES,
  getPairDisplayName,
} from '@/lib/data'
import {
  DEFAULT_SCORING_RULES,
  normalizeMainCategory,
  normalizeSingleTournamentLevel,
  resolveLevelParts,
  buildDivisionKey,
  computeBracketStandings,
  isBoxGroupStageComplete,
  suggestStartingRound,
  generateQualifierSlotsFromStandings,
  generatePresetKnockoutBlueprint,
  validateKnockoutBlueprint,
} from '@/lib/tournament-engine'
import {
  Trophy,
  Plus,
  ArrowLeft,
  Edit,
  Award,
  UserPlus,
  Users,
  CheckCircle2,
  AlertCircle,
  Zap,
  Layers,
  Trash2,
  Dices,
  RotateCw,
  Lock,
  Unlock,
  Swords,
  History,
  Settings,
  ShieldCheck,
  Loader2,
  Check,
  X,
} from 'lucide-react'

type AdminTournTab =
  | 'pairs'
  | 'division-roulette'
  | 'bracket-roulette'
  | 'group-stage'
  | 'bracket'
  | 'rules'
  | 'create'

export default function AdminTournamentsPage() {
  const {
    tournaments,
    bracketMatches,
    createTournament,
    updateTournament,
    deleteTournament,
    addPairToTournament,
    updatePair,
    removePairFromTournament,
    updateMatchTeams,
    updateMatchScore,
    updateMatchSchedule,
    generateBracketFromPairs,
    declareChampion,
    tournamentAction,
    aiQueuePlayers = [],
    playerStats = [],
  } = usePickleball()

  const [selectedTournamentId, setSelectedTournamentId] = useState<string>('')
  const [activeTab, setActiveTab] = useState<AdminTournTab>('pairs')
  const [selectedCategory, setSelectedCategory] = useState<TournamentMainCategory>('Beginner')
  const [selectedDivisionKey, setSelectedDivisionKey] = useState<string>('Low Beginner')

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [busyAction, setBusyAction] = useState<string | null>(null)

  // Confirmation dialog state
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string
    message: string
    confirmLabel: string
    destructive?: boolean
    onConfirm: () => Promise<void> | void
  } | null>(null)

  const currentTournament = useMemo(() => {
    if (selectedTournamentId) {
      const found = tournaments.find((t) => t.id === selectedTournamentId)
      if (found) return found
    }
    return tournaments[0] || null
  }, [tournaments, selectedTournamentId])

  useEffect(() => {
    if (!selectedTournamentId && tournaments.length > 0) {
      setSelectedTournamentId(tournaments[0].id)
    }
  }, [tournaments, selectedTournamentId])

  const rules = useMemo(() => {
    return {
      ...DEFAULT_SCORING_RULES,
      ...(currentTournament?.scoringRules || {}),
      qualifiersPerBracket:
        currentTournament?.qualifiersPerBracket ??
        currentTournament?.scoringRules?.qualifiersPerBracket ??
        2,
      maxPairsPerBracket:
        currentTournament?.maxPairsPerBracket ??
        currentTournament?.scoringRules?.maxPairsPerBracket ??
        4,
    }
  }, [currentTournament])

  const currentPairs = currentTournament?.pairs || []
  const currentBoxes = currentTournament?.bracketBoxes || []
  const currentMatches = useMemo(() => {
    if (!currentTournament) return []
    return bracketMatches.filter((m) => m.tournamentId === currentTournament.id)
  }, [bracketMatches, currentTournament])

  const isTeamEvent = currentTournament?.format === 'team-event'
  const rawTournamentLevel = currentTournament?.selectedLevel || currentTournament?.type || 'Beginner'
  const isLegacyMultiLevel =
    rawTournamentLevel.toLowerCase() === 'open category' ||
    (currentTournament?.divisionMode === 'roulette' && !resolveLevelParts(rawTournamentLevel).division)
  const canonicalTournamentLevel = isLegacyMultiLevel
    ? rawTournamentLevel
    : normalizeSingleTournamentLevel(rawTournamentLevel)

  useEffect(() => {
    if (!currentTournament) return
    if (!isLegacyMultiLevel) {
      const parts = resolveLevelParts(currentTournament.selectedLevel || currentTournament.type)
      setSelectedCategory(parts.category)
      setSelectedDivisionKey(parts.divisionKey)
    } else {
      const cat = normalizeMainCategory(currentTournament.type)
      setSelectedCategory(cat)
      setSelectedDivisionKey(`Low ${cat}`)
    }
    setPendingDivAssignments([])
    setPendingBracketBoxes([])
  }, [currentTournament?.id, currentTournament?.selectedLevel, currentTournament?.type, currentTournament?.divisionMode, isLegacyMultiLevel])

  // Autocomplete player list
  const existingPlayerNames = useMemo(() => {
    const set = new Set<string>()
    aiQueuePlayers.forEach((p) => p.name?.trim() && set.add(p.name.trim()))
    playerStats.forEach((p) => p.name?.trim() && set.add(p.name.trim()))
    return Array.from(set).sort()
  }, [aiQueuePlayers, playerStats])

  // ─── ADD / EDIT PAIR STATE ──────────────────────────────────────────────────
  const [isAddPairModalOpen, setIsAddPairModalOpen] = useState(false)
  const [pairName, setPairName] = useState('')
  const [player1, setPlayer1] = useState('')
  const [player2, setPlayer2] = useState('')
  const [pairCategory, setPairCategory] = useState<TournamentMainCategory>('Beginner')
  const [pairDivision, setPairDivision] = useState<'roulette' | 'Low' | 'High'>('roulette')
  const [extraPlayersText, setExtraPlayersText] = useState('')
  const [pairFormError, setPairFormError] = useState('')
  const [isSavingPair, setIsSavingPair] = useState(false)

  const [editingPair, setEditingPair] = useState<TournamentPair | null>(null)
  const [editPairName, setEditPairName] = useState('')
  const [editPlayer1, setEditPlayer1] = useState('')
  const [editPlayer2, setEditPlayer2] = useState('')
  const [editPairCategory, setEditPairCategory] = useState<TournamentMainCategory>('Beginner')
  const [editPairDivision, setEditPairDivision] = useState<'roulette' | 'Low' | 'High'>('roulette')
  const [editExtraPlayersText, setEditExtraPlayersText] = useState('')
  const [editSeed, setEditSeed] = useState<number>(1)

  // ─── STAGE 1: DIVISION ROULETTE STATE ───────────────────────────────────────
  const [isDivSpinning, setIsDivSpinning] = useState(false)
  const [divSpinPreviewName, setDivSpinPreviewName] = useState('')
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

  // ─── STAGE 2: BRACKET ORGANIZATION STATE ────────────────────────────────────
  const [maxPairsPerBoxInput, setMaxPairsPerBoxInput] = useState<number>(4)
  const [qualifiersPerBoxInput, setQualifiersPerBoxInput] = useState<number>(2)
  const [isBoxSpinning, setIsBoxSpinning] = useState(false)
  const [boxSpinStatusText, setBoxSpinStatusText] = useState('')
  const [pendingBracketBoxes, setPendingBracketBoxes] = useState<TournamentBracketBox[]>([])
  const [selectedQualifierIds, setSelectedQualifierIds] = useState<string[]>([])

  useEffect(() => {
    setMaxPairsPerBoxInput(rules.maxPairsPerBracket || 4)
    setQualifiersPerBoxInput(rules.qualifiersPerBracket || 2)
  }, [rules.maxPairsPerBracket, rules.qualifiersPerBracket])

  // ─── INLINE SCORE ENTRY STATE ───────────────────────────────────────────────
  const [scoringMatch, setScoringMatch] = useState<BracketMatch | null>(null)
  const [score1, setScore1] = useState<number>(0)
  const [score2, setScore2] = useState<number>(0)
  const [setScoresInput, setSetScoresInput] = useState<BracketSetScore[]>([
    { score1: 11, score2: 0 },
    { score1: 11, score2: 0 },
  ])
  const [scoreError, setScoreError] = useState<string>('')
  const [requireScoreConfirm, setRequireScoreConfirm] = useState<boolean>(false)

  // ─── ADMIN-CONFIGURED KNOCKOUT BRACKET BUILDER STATE ────────────────────────
  const [builderTemplate, setBuilderTemplate] = useState<KnockoutTemplateType>('cross-group')
  const [builderStartingRound, setBuilderStartingRound] = useState<'AUTO' | 'FINAL' | 'QF' | 'SF'>('AUTO')
  const [builderIncludeThirdPlace, setBuilderIncludeThirdPlace] = useState<boolean>(true)
  const [builderSlots, setBuilderSlots] = useState<BracketSlot[]>([])
  const [builderMatches, setBuilderMatches] = useState<BracketMatch[]>([])
  const [allowSameGroupOverride, setAllowSameGroupOverride] = useState<boolean>(false)

  // Match Schedule Modal
  const [schedulingMatch, setSchedulingMatch] = useState<BracketMatch | null>(null)
  const [scheduleCourt, setScheduleCourt] = useState('Before')
  const [scheduleDate, setScheduleDate] = useState('2026-08-30')
  const [scheduleTime, setScheduleTime] = useState('8:00 AM')

  // Edit Match Teams Modal
  const [customizingMatch, setCustomizingMatch] = useState<BracketMatch | null>(null)
  const [matchTeam1, setMatchTeam1] = useState('')
  const [matchTeam2, setMatchTeam2] = useState('')
  const [matchTeam1P1, setMatchTeam1P1] = useState('')
  const [matchTeam1P2, setMatchTeam1P2] = useState('')
  const [matchTeam2P1, setMatchTeam2P1] = useState('')
  const [matchTeam2P2, setMatchTeam2P2] = useState('')

  // Scoring Rules Editor
  const [rulesPointsToWin, setRulesPointsToWin] = useState(11)
  const [rulesWinByTwo, setRulesWinByTwo] = useState(true)
  const [rulesAllowTies, setRulesAllowTies] = useState(false)
  const [rulesBestOf, setRulesBestOf] = useState<1 | 3>(1)
  const [rulesIncludeThirdPlace, setRulesIncludeThirdPlace] = useState(false)
  const [rulesQualifiers, setRulesQualifiers] = useState(2)
  const [rulesMaxPairs, setRulesMaxPairs] = useState(4)

  useEffect(() => {
    setRulesPointsToWin(rules.pointsToWin)
    setRulesWinByTwo(rules.winByTwo)
    setRulesAllowTies(rules.allowTies)
    setRulesBestOf(rules.bestOf === 3 ? 3 : 1)
    setRulesIncludeThirdPlace(rules.includeThirdPlace ?? true)
    setBuilderIncludeThirdPlace(rules.includeThirdPlace ?? true)
    setRulesQualifiers(rules.qualifiersPerBracket)
    setRulesMaxPairs(rules.maxPairsPerBracket)
  }, [rules])

  // Create Tournament Form
  const [newTournName, setNewTournName] = useState('')
  const [newTournFormat, setNewTournFormat] = useState<TournamentFormat>('pairing')
  const [newTournType, setNewTournType] = useState('Low Novice')
  const [newTournDivisionMode, setNewTournDivisionMode] = useState<'manual' | 'roulette'>('manual')
  const [newTournDate, setNewTournDate] = useState('2026-09-01')
  const [newTournFee, setNewTournFee] = useState(500)
  const [newTournLocation, setNewTournLocation] = useState('ROL-EMS Resort – Courts 1, 2 & 3')
  const [newTournPointsToWin, setNewTournPointsToWin] = useState(11)
  const [newTournWinByTwo, setNewTournWinByTwo] = useState(true)
  const [newTournMaxPairsPerBox, setNewTournMaxPairsPerBox] = useState(4)
  const [newTournQualifiers, setNewTournQualifiers] = useState(2)

  // Edit Tournament Modal
  const [isEditTournModalOpen, setIsEditTournModalOpen] = useState(false)
  const [editTournName, setEditTournName] = useState('')
  const [editTournType, setEditTournType] = useState('Beginner')
  const [editTournDate, setEditTournDate] = useState('')
  const [editTournTime, setEditTournTime] = useState('')
  const [editTournLocation, setEditTournLocation] = useState('')
  const [editTournFormat, setEditTournFormat] = useState<TournamentFormat>('pairing')
  const [editTournFee, setEditTournFee] = useState(500)
  const [editTournMaxTeams, setEditTournMaxTeams] = useState(16)
  const [editTournPrize, setEditTournPrize] = useState('')
  const [editTournStatus, setEditTournStatus] = useState<Tournament['status']>('upcoming')
  const [editTournPublished, setEditTournPublished] = useState(true)

  const notify = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message })
  }

  // Derived maps for fast lookups
  const pairsById = useMemo(() => {
    const map = new Map<string, TournamentPair>()
    currentPairs.forEach((p) => map.set(p.id, p))
    return map
  }, [currentPairs])

  const divisionCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    OFFICIAL_6_DIVISIONS.forEach((d) => (counts[d] = 0))
    currentPairs.forEach((p) => {
      const key = p.divisionKey || buildDivisionKey(p.category || 'Beginner', p.division)
      if (key && counts[key] !== undefined) counts[key]++
    })
    return counts
  }, [currentPairs])

  const divisionPairs = useMemo(() => {
    if (!isLegacyMultiLevel) return currentPairs
    const normSelected = normalizeSingleTournamentLevel(selectedDivisionKey)
    const isBase = selectedDivisionKey === 'Beginner' || selectedDivisionKey === 'Novice' || selectedDivisionKey === 'Intermediate'
    return currentPairs.filter((p) => {
      if (p.divisionKey === selectedDivisionKey) return true
      const builtKey = buildDivisionKey(p.category || 'Beginner', p.division)
      if (builtKey === selectedDivisionKey) return true
      if (normalizeSingleTournamentLevel(p.divisionKey || builtKey) === normSelected) return true
      if (isBase && normalizeMainCategory(p.category) === selectedDivisionKey && !p.division) return true
      return false
    })
  }, [currentPairs, isLegacyMultiLevel, selectedDivisionKey])

  const divisionBoxes = useMemo(() => {
    const normSelected = normalizeSingleTournamentLevel(selectedDivisionKey)
    const filtered = !isLegacyMultiLevel
      ? currentBoxes
      : currentBoxes.filter(
          (b) =>
            !b.divisionKey ||
            b.divisionKey === selectedDivisionKey ||
            normalizeSingleTournamentLevel(b.divisionKey) === normSelected
        )
    return [...filtered].sort((a, b) => a.label.localeCompare(b.label))
  }, [currentBoxes, isLegacyMultiLevel, selectedDivisionKey])

  const divisionGroupMatches = useMemo(() => {
    const normSelected = normalizeSingleTournamentLevel(selectedDivisionKey)
    return currentMatches.filter((m) => {
      const isGroup =
        m.stage === 'group' || m.stage === 'decider' || m.round === 'Group' || m.round === 'Decider'
      if (!isGroup) return false
      if (!isLegacyMultiLevel) return true
      return (
        !m.divisionKey ||
        m.divisionKey === selectedDivisionKey ||
        normalizeSingleTournamentLevel(m.divisionKey) === normSelected
      )
    })
  }, [currentMatches, isLegacyMultiLevel, selectedDivisionKey])

  const divisionKnockoutMatches = useMemo(() => {
    const normSelected = normalizeSingleTournamentLevel(selectedDivisionKey)
    return currentMatches
      .filter((m) => {
        const isGroup =
          m.stage === 'group' || m.stage === 'decider' || m.round === 'Group' || m.round === 'Decider'
        if (isGroup) return false
        if (!isLegacyMultiLevel) return true
        return (
          !m.divisionKey ||
          m.divisionKey === selectedDivisionKey ||
          normalizeSingleTournamentLevel(m.divisionKey) === normSelected
        )
      })
      .sort((a, b) => a.matchNumber - b.matchNumber)
  }, [currentMatches, isLegacyMultiLevel, selectedDivisionKey])

  const knockoutRoundsInOrder = useMemo(() => {
    const order: BracketRound[] = ['R32', 'R16', 'QF', 'SF', '3rdPlace', 'Final']
    return order.filter((round) => divisionKnockoutMatches.some((m) => m.round === round))
  }, [divisionKnockoutMatches])

  // Standings per bracket box in the active division
  const standingsByBoxId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeBracketStandings>>()
    divisionBoxes.forEach((box) => {
      map.set(box.id, computeBracketStandings(box, pairsById, currentMatches, rules))
    })
    return map
  }, [divisionBoxes, pairsById, currentMatches, rules])

  const recommendedQualifierIds = useMemo(() => {
    const saved = currentTournament?.confirmedQualifierIds?.[selectedDivisionKey]
    if (saved && saved.length > 0) return saved
    const ids: string[] = []
    divisionBoxes.forEach((box) => {
      const q = box.qualifiersCount || rules.qualifiersPerBracket || 2
      const rows = standingsByBoxId.get(box.id) || []
      rows.slice(0, q).forEach((r) => ids.push(r.pairId))
    })
    return ids
  }, [currentTournament?.confirmedQualifierIds, selectedDivisionKey, divisionBoxes, standingsByBoxId, rules.qualifiersPerBracket])

  useEffect(() => {
    setSelectedQualifierIds(recommendedQualifierIds)
  }, [recommendedQualifierIds])

  // ─── TOURNAMENT CRUD HANDLERS ───────────────────────────────────────────────

  const handleOpenEditTournament = () => {
    if (!currentTournament) return
    setEditTournName(currentTournament.name)
    setEditTournType(currentTournament.type || 'Beginner')
    setEditTournDate(currentTournament.date)
    setEditTournTime(currentTournament.time || '8:00 AM')
    setEditTournLocation(currentTournament.location || 'ROL-EMS Resort – Courts 1, 2 & 3')
    setEditTournFormat(currentTournament.format || 'pairing')
    setEditTournFee(currentTournament.registrationFee || 500)
    setEditTournMaxTeams(currentTournament.maxTeams || 16)
    setEditTournPrize(currentTournament.prizePool || '')
    setEditTournStatus(currentTournament.status)
    setEditTournPublished(currentTournament.published !== false)
    setIsEditTournModalOpen(true)
  }

  const handleSaveTournamentEdit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTournament || !editTournName.trim()) return

    const canonical =
      editTournType.toLowerCase() === 'open category' || editTournType.toLowerCase() === 'team event'
        ? editTournType
        : normalizeSingleTournamentLevel(editTournType)

    updateTournament(currentTournament.id, {
      name: editTournName.trim(),
      type: canonical,
      selectedLevel: canonical,
      date: editTournDate,
      time: editTournTime,
      location: editTournLocation,
      format: editTournFormat,
      registrationFee: editTournFee,
      maxTeams: editTournMaxTeams,
      prizePool: editTournPrize,
      status: editTournStatus,
      published: editTournPublished,
    })
    setIsEditTournModalOpen(false)
    notify('success', `Updated tournament "${editTournName.trim()}" (${canonical}).`)
  }

  const handleDeleteCurrentTournament = () => {
    if (!currentTournament) return
    setConfirmDialog({
      title: 'Delete Tournament',
      message: `Are you sure you want to permanently delete "${currentTournament.name}" and all its pairs, brackets, and matches?`,
      confirmLabel: 'Delete Tournament',
      destructive: true,
      onConfirm: () => {
        const idToDelete = currentTournament.id
        const remaining = tournaments.filter((t) => t.id !== idToDelete)
        deleteTournament(idToDelete)
        if (remaining.length > 0) setSelectedTournamentId(remaining[0].id)
        setConfirmDialog(null)
        notify('success', 'Tournament deleted.')
      },
    })
  }

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTournName.trim() || busyAction) return
    setBusyAction('create-tourn')
    try {
      const res = await tournamentAction({
        action: 'create_tournament',
        name: newTournName.trim(),
        type: newTournType,
        format: newTournFormat,
        divisionMode: newTournDivisionMode,
        date: newTournDate,
        time: '8:00 AM',
        location: newTournLocation,
        registrationFee: newTournFee,
        maxTeams: 32,
        registrationDeadline: newTournDate,
        status: 'registration-open',
        description:
          newTournFormat === 'team-event'
            ? 'Official Club Team Event Tournament at ROL-EMS Resort.'
            : 'Official Fixed-Pair Pickleball Tournament with Divisions, Bracket Boxes & Standings.',
        bannerColor: newTournFormat === 'team-event' ? '#E1A728' : '#1E5336',
        published: true,
        scoringRules: {
          ...DEFAULT_SCORING_RULES,
          pointsToWin: newTournPointsToWin,
          winByTwo: newTournWinByTwo,
          qualifiersPerBracket: newTournQualifiers,
          maxPairsPerBracket: newTournMaxPairsPerBox,
        },
        qualifiersPerBracket: newTournQualifiers,
        maxPairsPerBracket: newTournMaxPairsPerBox,
      })

      if (res.success && res.id) {
        setSelectedTournamentId(res.id)
        setActiveTab('pairs')
        setNewTournName('')
        notify('success', `Tournament "${res.name}" created and synced to Supabase!`)
      } else {
        // Fallback if backend returned direct tournament object
        const t = createTournament({
          name: newTournName.trim(),
          type: newTournType,
          format: newTournFormat,
          date: newTournDate,
          time: '8:00 AM',
          location: newTournLocation,
          registrationFee: newTournFee,
          maxTeams: 32,
          registrationDeadline: newTournDate,
          status: 'registration-open',
          description: 'Official Fixed-Pair Pickleball Tournament.',
          bannerColor: '#1E5336',
          published: true,
        })
        setSelectedTournamentId(t.id)
        setActiveTab('pairs')
        setNewTournName('')
      }
    } finally {
      setBusyAction(null)
    }
  }

  // ─── PAIR REGISTRATION HANDLERS ─────────────────────────────────────────────

  const handleOpenAddPairModal = () => {
    setPairFormError('')
    setPairName('')
    setPlayer1('')
    setPlayer2('')
    const parts = resolveLevelParts(canonicalTournamentLevel)
    setPairCategory(parts.category)
    setPairDivision(parts.division || (isLegacyMultiLevel ? 'roulette' : 'roulette'))
    setExtraPlayersText('')
    setIsAddPairModalOpen(true)
  }

  const handleAddPair = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTournament || isSavingPair) return
    setPairFormError('')

    const p1 = player1.trim()
    const p2 = player2.trim()

    if (!p1 || !p2) {
      setPairFormError('Both Player 1 and Player 2 are required.')
      return
    }

    if (p1.toLowerCase() === p2.toLowerCase()) {
      setPairFormError('Player 1 and Player 2 cannot be the same person.')
      return
    }

    const existingDuplicate = currentPairs.find(
      (pair) =>
        pair.status !== 'eliminated' &&
        (pair.player1.trim().toLowerCase() === p1.toLowerCase() ||
          pair.player2.trim().toLowerCase() === p1.toLowerCase() ||
          pair.player1.trim().toLowerCase() === p2.toLowerCase() ||
          pair.player2.trim().toLowerCase() === p2.toLowerCase())
    )
    if (existingDuplicate) {
      setPairFormError(`A player in this pair is already registered in this tournament under "${getPairDisplayName(existingDuplicate)}".`)
      return
    }

    const extras = extraPlayersText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    const levelParts = resolveLevelParts(canonicalTournamentLevel)
    const submitCat = isLegacyMultiLevel ? pairCategory : levelParts.category
    const submitDiv = isLegacyMultiLevel
      ? (pairDivision === 'roulette' ? null : pairDivision)
      : (levelParts.division || (currentTournament.divisionMode === 'roulette' && pairDivision !== 'roulette' ? pairDivision : null))

    setIsSavingPair(true)
    try {
      const res = await tournamentAction({
        action: 'register_pair',
        tournamentId: currentTournament.id,
        player1: p1,
        player2: p2,
        pairName: pairName.trim() || undefined,
        category: submitCat,
        division: submitDiv,
        extraPlayers: extras,
      })

      if (!res.success) {
        setPairFormError(res.error || 'Failed to register fixed pair.')
        return
      }

      setIsAddPairModalOpen(false)
      notify(
        'success',
        `Fixed pair "${p1} & ${p2}" registered under ${!isLegacyMultiLevel ? canonicalTournamentLevel : `${submitCat}${submitDiv ? ` → ${submitDiv} ${submitCat}` : ' (Pending Division Roulette)'}`}.`
      )
    } finally {
      setIsSavingPair(false)
    }
  }

  const handleOpenEditPair = (pair: TournamentPair) => {
    setEditingPair(pair)
    setEditPairName(pair.pairName || '')
    setEditPlayer1(pair.player1)
    setEditPlayer2(pair.player2)
    setEditPairCategory(normalizeMainCategory(pair.category))
    setEditPairDivision(pair.division === 'Low' || pair.division === 'High' ? pair.division : 'roulette')
    setEditExtraPlayersText((pair.extraPlayers || []).join(', '))
    setEditSeed(pair.seed || 1)
  }

  const handleSavePairEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTournament || !editingPair || busyAction) return
    setBusyAction('edit-pair')
    try {
      const extras = editExtraPlayersText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)

      const res = await tournamentAction({
        action: 'update_pair',
        tournamentId: currentTournament.id,
        pairId: editingPair.id,
        player1: editPlayer1.trim(),
        player2: editPlayer2.trim(),
        pairName: editPairName.trim() || undefined,
        category: editPairCategory,
        division: editPairDivision === 'roulette' ? null : editPairDivision,
        seed: editSeed,
        extraPlayers: extras,
      })
      if (!res.success) {
        notify('error', res.error || 'Could not update pair.')
        return
      }
      setEditingPair(null)
      notify('success', 'Fixed pair updated and synced to database.')
    } finally {
      setBusyAction(null)
    }
  }

  const handleDeletePair = (pair: TournamentPair) => {
    if (!currentTournament) return
    setConfirmDialog({
      title: 'Remove Fixed Pair',
      message: `Remove "${getPairDisplayName(pair)}" (${pair.player1} & ${pair.player2}) from ${currentTournament.name}?`,
      confirmLabel: 'Remove Pair',
      destructive: true,
      onConfirm: async () => {
        const res = await tournamentAction({
          action: 'delete_pair',
          tournamentId: currentTournament.id,
          pairId: pair.id,
        })
        setConfirmDialog(null)
        if (!res.success) notify('error', res.error || 'Failed to remove pair.')
        else notify('success', `Removed pair "${getPairDisplayName(pair)}".`)
      },
    })
  }

  // ─── STAGE 1: DIVISION ROULETTE HANDLERS ────────────────────────────────────

  const handleSpinDivisionRoulette = async () => {
    if (!currentTournament || isDivSpinning) return
    setBusyAction('div-roulette')

    // Generate authentic server randomization FIRST; animate purely as visual reveal
    const res = await tournamentAction({
      action: 'run_division_roulette',
      tournamentId: currentTournament.id,
      category: selectedCategory,
    })
    setBusyAction(null)

    if (!res.success) {
      notify('error', res.error || 'No eligible pairs for division roulette.')
      return
    }

    const assignments = res.assignments || []
    setIsDivSpinning(true)
    let tick = 0
    const timer = setInterval(() => {
      const sample = assignments[tick % assignments.length]
      setDivSpinPreviewName(`${sample.pairLabel} → ${tick % 2 === 0 ? 'Low' : 'High'} ${selectedCategory}`)
      tick++
      if (tick >= 16) {
        clearInterval(timer)
        setIsDivSpinning(false)
        setPendingDivAssignments(assignments)
        notify(
          'success',
          `Division Roulette completed for ${assignments.length} fixed pairs in ${selectedCategory}! Review below and click "Finalize & Lock Divisions".`
        )
      }
    }, 65)
  }

  const handleFinalizeDivisions = async () => {
    if (!currentTournament || pendingDivAssignments.length === 0 || busyAction) return
    setBusyAction('finalize-div')
    try {
      const res = await tournamentAction({
        action: 'finalize_divisions',
        tournamentId: currentTournament.id,
        assignments: pendingDivAssignments,
      })
      if (!res.success) {
        notify('error', res.error || 'Failed to finalize divisions.')
        return
      }
      setPendingDivAssignments([])
      notify('success', `Divisions locked and saved to Supabase! Proceed to Bracket Box Roulette.`)
    } finally {
      setBusyAction(null)
    }
  }

  const handleResetDivisions = () => {
    if (!currentTournament) return
    setConfirmDialog({
      title: `Reset ${selectedCategory} Divisions`,
      message: `Are you sure you want to reset all division and bracket box assignments in ${selectedCategory}? Existing group matches in ${selectedCategory} will also be cleared.`,
      confirmLabel: 'Reset Divisions',
      destructive: true,
      onConfirm: async () => {
        const res = await tournamentAction({
          action: 'reset_divisions',
          tournamentId: currentTournament.id,
          category: selectedCategory,
        })
        setConfirmDialog(null)
        setPendingDivAssignments([])
        if (!res.success) notify('error', res.error || 'Reset failed.')
        else notify('success', `Reset division assignments for ${selectedCategory}.`)
      },
    })
  }

  // ─── STAGE 2: BRACKET ORGANIZATION HANDLERS (AUTO + SHUFFLE + MANUAL MOVE) ─

  const runBracketAction = async (mode: 'sequential' | 'roulette' | 'seeded', confirmOverwrite: boolean = false) => {
    if (!currentTournament || isBoxSpinning) return
    setBusyAction('box-roulette')

    const res = await tournamentAction({
      action:
        mode === 'sequential'
          ? 'run_bracket_sequential'
          : mode === 'seeded'
          ? 'run_bracket_seeded'
          : 'run_bracket_roulette',
      tournamentId: currentTournament.id,
      divisionKey: selectedDivisionKey,
      maxPairsPerBracket: maxPairsPerBoxInput,
      qualifiersPerBracket: qualifiersPerBoxInput,
      confirmOverwrite,
    })
    setBusyAction(null)

    if (!res.success) {
      notify('error', res.error || 'Failed to generate bracket boxes.')
      return
    }

    const boxes: TournamentBracketBox[] = res.boxes || []
    setIsBoxSpinning(true)
    let tick = 0
    const timer = setInterval(() => {
      const box = boxes[tick % boxes.length]
      setBoxSpinStatusText(
        mode === 'sequential'
          ? `Organizing fixed pairs into ${box?.name || 'Bracket A'}...`
          : mode === 'seeded'
          ? `Snake-seeding top pairs into ${box?.name || 'Bracket A'}...`
          : `Shuffling fixed pairs into ${box?.name || 'Bracket A'}...`
      )
      tick++
      if (tick >= 12) {
        clearInterval(timer)
        setIsBoxSpinning(false)
        setPendingBracketBoxes(boxes)
        notify(
          'success',
          `${mode === 'sequential' ? 'Auto-distributed' : mode === 'seeded' ? 'Seeded (snake order)' : 'Shuffled'} ${divisionPairs.length} pairs across ${boxes.length} bracket(s) (${boxes.map((b) => b.name).join(', ')}). Review or move pairs below, then click "Review & Confirm Brackets".`
        )
      }
    }, 50)
  }

  const requestBracketGeneration = (mode: 'sequential' | 'roulette' | 'seeded') => {
    if (!currentTournament) return
    const hasExisting = divisionBoxes.length > 0 || divisionGroupMatches.length > 0 || pendingBracketBoxes.length > 0
    if (hasExisting) {
      setConfirmDialog({
        title:
          mode === 'sequential'
            ? 'Confirm Bracket Regeneration'
            : mode === 'seeded'
            ? 'Confirm Seeded Snake Redistribution'
            : 'Confirm Bracket Reshuffle',
        message: `Brackets or schedules already exist for ${selectedDivisionKey}. Generating a new arrangement will prepare a draft preview and replace existing bracket arrangements once confirmed. Continue?`,
        confirmLabel:
          mode === 'sequential'
            ? 'Generate Draft Brackets'
            : mode === 'seeded'
            ? 'Run Seeded Snake Draft'
            : 'Shuffle Draft Brackets',
        destructive: divisionGroupMatches.some((m) => m.status === 'completed'),
        onConfirm: async () => {
          setConfirmDialog(null)
          await runBracketAction(mode, true)
        },
      })
      return
    }
    runBracketAction(mode, false)
  }

  const handleMovePairInDraftOrSaved = async (
    pairId: string,
    targetBoxId: string,
    isDraftPreview: boolean
  ) => {
    if (isDraftPreview) {
      setPendingBracketBoxes((prev) =>
        prev.map((box) => {
          const cleanIds = box.pairIds.filter((id) => id !== pairId)
          if (box.id === targetBoxId) {
            return { ...box, pairIds: [...cleanIds, pairId] }
          }
          return { ...box, pairIds: cleanIds }
        })
      )
      notify('success', 'Moved pair inside draft bracket preview. Click "Confirm & Save Brackets" when ready.')
      return
    }

    if (!currentTournament || busyAction) return
    setBusyAction('move-pair')
    try {
      const res = await tournamentAction({
        action: 'move_pair_bracket',
        tournamentId: currentTournament.id,
        divisionKey: selectedDivisionKey,
        pairId,
        targetBoxId,
      })
      if (!res.success) {
        notify('error', res.error || 'Could not move pair to target bracket.')
      } else {
        notify('success', 'Pair moved to selected bracket and synced to Supabase!')
      }
    } finally {
      setBusyAction(null)
    }
  }

  const handleFinalizeBrackets = () => {
    if (!currentTournament || pendingBracketBoxes.length === 0 || busyAction) return
    const emptyBoxes = pendingBracketBoxes.filter((b) => b.pairIds.length === 0)
    const boxesToCommit = pendingBracketBoxes.filter((b) => b.pairIds.length > 0)
    if (boxesToCommit.length === 0) {
      notify('error', 'Each bracket must contain assigned pairs.')
      return
    }

    setConfirmDialog({
      title: `Confirm Bracket Organization (${selectedDivisionKey})`,
      message: `Confirm and lock ${boxesToCommit.length} bracket(s) (${boxesToCommit.map((b) => `${b.name}: ${b.pairIds.length} pairs`).join(', ')})${emptyBoxes.length ? ` — ${emptyBoxes.length} empty bracket omitted` : ''}? Once confirmed, proceed to generate round-robin matches.`,
      confirmLabel: 'Confirm & Save Brackets',
      onConfirm: async () => {
        setConfirmDialog(null)
        setBusyAction('finalize-boxes')
        try {
          const res = await tournamentAction({
            action: 'finalize_brackets',
            tournamentId: currentTournament.id,
            divisionKey: selectedDivisionKey,
            boxes: boxesToCommit,
          })
          if (!res.success) {
            notify('error', res.error || 'Failed to save bracket boxes.')
            return
          }
          setPendingBracketBoxes([])
          setActiveTab('group-stage')
          notify('success', `Brackets confirmed and saved to Supabase for ${selectedDivisionKey}! Now generate round-robin matches.`)
        } finally {
          setBusyAction(null)
        }
      },
    })
  }

  const handleResetDivisionBrackets = () => {
    if (!currentTournament) return
    setConfirmDialog({
      title: `Reset ${selectedDivisionKey} Brackets`,
      message: `Resetting brackets will clear all bracket boxes and group matches for ${selectedDivisionKey}. Fixed pair division assignments stay intact.`,
      confirmLabel: 'Reset Brackets',
      destructive: true,
      onConfirm: async () => {
        const res = await tournamentAction({
          action: 'reset_brackets',
          tournamentId: currentTournament.id,
          divisionKey: selectedDivisionKey,
        })
        setConfirmDialog(null)
        setPendingBracketBoxes([])
        if (!res.success) notify('error', res.error || 'Failed to reset brackets.')
        else notify('success', `Cleared bracket boxes and matches for ${selectedDivisionKey}.`)
      },
    })
  }

  // ─── GROUP STAGE ROUND-ROBIN & SCORE HANDLERS ───────────────────────────────

  const executeGenerateGroupMatches = async (confirmRegenerate: boolean) => {
    if (!currentTournament || busyAction) return
    setBusyAction('gen-group')
    try {
      const res = await tournamentAction({
        action: 'generate_group_matches',
        tournamentId: currentTournament.id,
        divisionKey: selectedDivisionKey,
        confirmRegenerate,
      })
      if (!res.success) {
        notify('error', res.error || 'Failed to generate group matches.')
        return
      }
      notify(
        'success',
        `Generated ${res.matches?.length || 0} round-robin group matches across ${divisionBoxes.length} independent bracket(s)!`
      )
    } finally {
      setBusyAction(null)
    }
  }

  const handleGenerateGroupMatches = () => {
    if (!currentTournament || busyAction) return
    const hasExistingMatches = divisionGroupMatches.some((m) => m.stage === 'group')
    const hasScoredMatches = divisionGroupMatches.some((m) => m.stage === 'group' && m.status === 'completed')
    if (hasExistingMatches) {
      setConfirmDialog({
        title: hasScoredMatches ? 'Overwrite Scored Matches?' : 'Regenerate Group Matches?',
        message: hasScoredMatches
          ? `Confirmed match scores already exist for ${selectedDivisionKey}. Regenerating schedules will reset group stage scores and standings.`
          : `Group matches are already scheduled for ${selectedDivisionKey}. Regenerate fresh schedules for each bracket?`,
        confirmLabel: 'Confirm & Generate',
        destructive: hasScoredMatches,
        onConfirm: async () => {
          setConfirmDialog(null)
          await executeGenerateGroupMatches(true)
        },
      })
      return
    }
    executeGenerateGroupMatches(false)
  }

  const handleOpenScoreModal = (match: BracketMatch) => {
    setScoringMatch(match)
    setScore1(match.score1 ?? 0)
    setScore2(match.score2 ?? 0)
    setSetScoresInput(
      match.setScores && match.setScores.length >= 2
        ? match.setScores
        : [
            { score1: 11, score2: 7 },
            { score1: 11, score2: 8 },
          ]
    )
    setScoreError('')
    setRequireScoreConfirm(false)
  }

  const executeScoreSubmission = async (confirmCascadeReset: boolean = false) => {
    if (!currentTournament || !scoringMatch || busyAction) return
    setBusyAction('save-score')
    try {
      const payloadSetScores = rules.bestOf === 3 ? setScoresInput : undefined
      const computedS1 = payloadSetScores
        ? payloadSetScores.reduce((sum, s) => sum + (Number(s.score1) || 0), 0)
        : score1
      const computedS2 = payloadSetScores
        ? payloadSetScores.reduce((sum, s) => sum + (Number(s.score2) || 0), 0)
        : score2

      const res = await tournamentAction({
        action: 'submit_match_score',
        tournamentId: currentTournament.id,
        matchId: scoringMatch.id,
        score1: computedS1,
        score2: computedS2,
        setScores: payloadSetScores,
        confirmCascadeReset,
      })

      if (!res.success && res.requiresCascadeReset) {
        const affectedNames = (res.affectedMatches || [])
          .map((d: any) => `${d.round} #${d.matchNumber}`)
          .join(', ')
        setScoringMatch(null)
        setRequireScoreConfirm(false)
        setConfirmDialog({
          title: 'Cascade Reset Later Knockout Matches?',
          message: `Changing this result alters the advancing winner and invalidates ${affectedNames}. Confirm to reset those downstream matches and propagate the new winner.`,
          confirmLabel: 'Confirm Score & Reset Downstream Matches',
          destructive: true,
          onConfirm: async () => {
            setConfirmDialog(null)
            await tournamentAction({
              action: 'submit_match_score',
              tournamentId: currentTournament.id,
              matchId: scoringMatch.id,
              score1: computedS1,
              score2: computedS2,
              setScores: payloadSetScores,
              confirmCascadeReset: true,
            }).then((r2) => {
              if (!r2.success) notify('error', r2.error || 'Failed to update match.')
              else notify('success', `Updated match & reset downstream matches cleanly (${r2.match.winner} advances).`)
            })
          },
        })
        return
      }

      if (!res.success) {
        setScoreError(res.error || 'Invalid match score.')
        setRequireScoreConfirm(false)
        return
      }

      setScoringMatch(null)
      setRequireScoreConfirm(false)
      notify(
        'success',
        `Confirmed: ${res.match.team1} (${res.match.score1}) vs ${res.match.team2} (${res.match.score2}) — Winner: ${res.match.winner}. Standings & bracket progression updated!`
      )
    } finally {
      setBusyAction(null)
    }
  }

  const handleSubmitMatchScore = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTournament || !scoringMatch || busyAction) return
    setScoreError('')

    if (!requireScoreConfirm) {
      setRequireScoreConfirm(true)
      return
    }

    await executeScoreSubmission(false)
  }

  const handleCoinTossOverride = (box: TournamentBracketBox, rows: ReturnType<typeof computeBracketStandings>) => {
    if (!currentTournament || rows.length < 2) return
    // Rotate or flip the first tied pair cleanly as coin-toss tie resolution
    const firstTiedIdx = rows.findIndex((r) => r.tieUnresolved)
    if (firstTiedIdx === -1) return
    const swapped = [...rows.map((r) => r.pairId)]
    const swapPartner = firstTiedIdx + 1 < swapped.length ? firstTiedIdx + 1 : firstTiedIdx - 1
    ;[swapped[firstTiedIdx], swapped[swapPartner]] = [swapped[swapPartner], swapped[firstTiedIdx]]
    setConfirmDialog({
      title: `Confirm Admin Coin Toss Override (${box.name})`,
      message: `Swap tie-break priority between tied pairs in ${box.name} (${rows[firstTiedIdx].pairLabel} vs ${rows[swapPartner].pairLabel}) and save manual override?`,
      confirmLabel: 'Apply Coin Toss Override',
      onConfirm: async () => {
        setConfirmDialog(null)
        const res = await tournamentAction({
          action: 'save_tie_override',
          tournamentId: currentTournament.id,
          bracketBoxId: box.id,
          orderedPairIds: swapped,
        })
        if (!res.success) notify('error', res.error || 'Could not save override.')
        else notify('success', `Saved manual tie-break order for ${box.name}.`)
      },
    })
  }

  // ─── ADMIN KNOCKOUT BRACKET BUILDER HANDLERS ────────────────────────────────
  const suggestedBuilderRound = useMemo(() => {
    const expectedSlots = divisionBoxes.reduce(
      (sum, box) => sum + Math.min(box.pairIds.length, box.qualifiersCount || qualifiersPerBoxInput || 2),
      0
    )
    return suggestStartingRound(expectedSlots)
  }, [divisionBoxes, qualifiersPerBoxInput])

  const handleLoadBracketBuilder = (
    templateOverride?: KnockoutTemplateType,
    thirdPlaceOverride?: boolean,
    startRoundOverride?: 'AUTO' | 'FINAL' | 'QF' | 'SF'
  ) => {
    if (!currentTournament) return
    const tmpl = templateOverride || builderTemplate
    const thirdPlace = thirdPlaceOverride !== undefined ? thirdPlaceOverride : builderIncludeThirdPlace
    const startSel = startRoundOverride || builderStartingRound
    const resolvedStart = startSel === 'AUTO' ? undefined : startSel

    const { slots, unresolvedTieErrors } = generateQualifierSlotsFromStandings(
      currentTournament.id,
      selectedDivisionKey,
      divisionBoxes,
      pairsById,
      currentMatches,
      rules,
      qualifiersPerBoxInput
    )
    if (slots.length < 2) {
      notify('error', 'Need at least 2 qualified slots from finished/seeded group boxes to build knockout bracket.')
      return
    }
    const preset = generatePresetKnockoutBlueprint(currentTournament.id, selectedDivisionKey, slots, tmpl, {
      startingRound: resolvedStart,
      includeThirdPlace: thirdPlace,
      defaultDate: currentTournament.date,
    })
    if (preset.error) {
      notify('error', preset.error)
      return
    }
    setBuilderTemplate(tmpl)
    setBuilderSlots(slots)
    setBuilderMatches(preset.matches)
    setAllowSameGroupOverride(false)
    if (unresolvedTieErrors.length > 0) {
      notify('error', unresolvedTieErrors[0])
    } else {
      notify(
        'success',
        `Loaded ${tmpl} preset starting at ${preset.activeStartingRound} (suggested: ${preset.suggestedStartingRound}) for ${slots.length} slots (${slots.map((s) => s.slotCode).join(', ')}). Customize any matchup below!`
      )
    }
  }

  const builderValidation = useMemo(() => {
    if (builderMatches.length === 0 || builderSlots.length === 0) {
      return { valid: true, errors: [] as string[], warnings: [] as string[] }
    }
    return validateKnockoutBlueprint(builderMatches, builderSlots)
  }, [builderMatches, builderSlots])

  const handleBuilderSlotChange = (matchId: string, side: 'home' | 'away', refValue: string) => {
    const slotMap = new Map(builderSlots.map((s) => [s.slotCode, s]))
    setBuilderMatches((prev) =>
      prev.map((m) => {
        if (m.id !== matchId) return m
        const isBye = refValue === 'BYE'
        const srcType: KnockoutSourceType = !refValue ? 'SLOT' : isBye ? 'BYE' : 'SLOT'
        const slotObj = slotMap.get(refValue)
        if (side === 'home') {
          return {
            ...m,
            homeSourceType: srcType,
            homeSourceRef: refValue,
            pair1Id: isBye ? undefined : slotObj?.pairId,
            team1: isBye ? 'BYE' : slotObj?.pairLabel || 'TBD',
          }
        }
        return {
          ...m,
          awaySourceType: srcType,
          awaySourceRef: refValue,
          pair2Id: isBye ? undefined : slotObj?.pairId,
          team2: isBye ? 'BYE' : slotObj?.pairLabel || 'TBD',
        }
      })
    )
    setBuilderTemplate('custom')
  }

  const handleBuilderParentFeedChange = (matchId: string, side: 'home' | 'away', sourceRefMatchId: string) => {
    setBuilderMatches((prev) => {
      const parent = prev.find((x) => x.id === sourceRefMatchId)
      return prev.map((m) => {
        if (m.id !== matchId) return m
        const label = parent ? `${m.round === '3rdPlace' ? 'Loser' : 'Winner'} ${parent.round} #${parent.matchNumber}` : 'TBD'
        if (side === 'home') {
          return {
            ...m,
            homeSourceType: m.round === '3rdPlace' ? 'LOSER_OF' : 'WINNER_OF',
            homeSourceRef: sourceRefMatchId,
            team1: label,
          }
        }
        return {
          ...m,
          awaySourceType: m.round === '3rdPlace' ? 'LOSER_OF' : 'WINNER_OF',
          awaySourceRef: sourceRefMatchId,
          team2: label,
        }
      })
    })
    setBuilderTemplate('custom')
  }

  const handleSaveCustomKnockoutBracket = async () => {
    if (!currentTournament || builderMatches.length === 0 || busyAction) return
    if (!builderValidation.valid) {
      notify('error', builderValidation.errors[0])
      return
    }
    if (builderValidation.warnings.length > 0 && !allowSameGroupOverride) {
      notify('error', `${builderValidation.warnings[0]} Tick "Allow Same-Group Matchup Warning" to override.`)
      return
    }

    setBusyAction('save-ko-builder')
    try {
      const res = await tournamentAction({
        action: 'save_custom_knockout_bracket',
        tournamentId: currentTournament.id,
        divisionKey: selectedDivisionKey,
        template: builderTemplate,
        slots: builderSlots,
        matches: builderMatches,
        allowSameGroupWarning: allowSameGroupOverride,
      })
      if (!res.success) {
        notify('error', res.error || 'Failed to save custom knockout bracket.')
        return
      }
      setBuilderMatches([])
      setBuilderSlots([])
      notify('success', `Saved Admin-Configured Knockout Bracket (${builderTemplate}) for ${selectedDivisionKey}! BYEs auto-advanced cleanly.`)
    } finally {
      setBusyAction(null)
    }
  }

  const handleScheduleDecider = async (box: TournamentBracketBox, rows: ReturnType<typeof computeBracketStandings>) => {
    if (!currentTournament || rows.length < 2 || busyAction) return
    const tiedPair = rows.find((r) => r.tieUnresolved)
    const idx = tiedPair ? rows.indexOf(tiedPair) : 0
    const p1 = rows[idx]
    const p2 = rows[idx + 1] || rows[Math.max(0, idx - 1)]
    if (!p1 || !p2) return

    setBusyAction('decider')
    try {
      const res = await tournamentAction({
        action: 'schedule_decider_match',
        tournamentId: currentTournament.id,
        divisionKey: selectedDivisionKey,
        bracketBoxId: box.id,
        pair1Id: p1.pairId,
        pair2Id: p2.pairId,
        court: 'Before',
        date: currentTournament.date,
        time: '4:00 PM',
      })
      if (!res.success) notify('error', res.error || 'Could not schedule decider.')
      else notify('success', `Scheduled Decider match in ${box.name}: ${p1.pairLabel} vs ${p2.pairLabel}.`)
    } finally {
      setBusyAction(null)
    }
  }

  const toggleQualifierId = (pairId: string) => {
    setSelectedQualifierIds((prev) =>
      prev.includes(pairId) ? prev.filter((id) => id !== pairId) : [...prev, pairId]
    )
  }

  const executeKnockoutGeneration = async (qIds?: string[]) => {
    if (!currentTournament || busyAction) return
    setBusyAction('gen-ko')
    try {
      const res = await tournamentAction({
        action: 'generate_knockout_round',
        tournamentId: currentTournament.id,
        divisionKey: selectedDivisionKey,
        qualifierIds: qIds,
      })
      if (!res.success) {
        notify('error', res.error || 'Could not generate knockout round.')
        return
      }
      setActiveTab('bracket')
      notify(
        'success',
        `Confirmed ${res.qualifiedPairs?.length || 0} qualifying pairs and generated Knockout Round for ${selectedDivisionKey}! Eliminated pairs excluded.`
      )
    } finally {
      setBusyAction(null)
    }
  }

  const handleGenerateKnockoutRound = (useReviewedSelection: boolean = false) => {
    if (!currentTournament || busyAction) return
    const qIds = useReviewedSelection ? selectedQualifierIds : undefined
    const labelList = (qIds || recommendedQualifierIds)
      .map((id) => {
        const p = pairsById.get(id)
        return p ? getPairDisplayName(p) : id
      })
      .join(', ')

    setConfirmDialog({
      title: 'Confirm Qualifying Pairs & Generate Next Round',
      message: `${divisionKnockoutMatches.length > 0 ? 'Warning: Existing knockout matches will be regenerated. ' : ''}Qualifying pairs advancing to the knockout round: ${labelList || 'Top ' + rules.qualifiersPerBracket + ' per bracket'}. Confirm?`,
      confirmLabel: 'Confirm Qualifiers & Generate',
      destructive: divisionKnockoutMatches.some((m) => m.status === 'completed'),
      onConfirm: async () => {
        setConfirmDialog(null)
        await executeKnockoutGeneration(qIds)
      },
    })
  }

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTournament || !schedulingMatch) return
    await tournamentAction({
      action: 'update_match_schedule',
      tournamentId: currentTournament.id,
      matchId: schedulingMatch.id,
      court: scheduleCourt,
      date: scheduleDate,
      time: scheduleTime,
    })
    updateMatchSchedule(schedulingMatch.id, scheduleCourt, scheduleDate, scheduleTime)
    setSchedulingMatch(null)
    notify('success', `Match schedule updated (${scheduleCourt} · ${scheduleDate} ${scheduleTime}).`)
  }

  const handleSaveCustomizedMatch = (e: React.FormEvent) => {
    e.preventDefault()
    if (!customizingMatch) return
    updateMatchTeams(
      customizingMatch.id,
      matchTeam1,
      matchTeam2,
      [matchTeam1P1, matchTeam1P2].filter(Boolean),
      [matchTeam2P1, matchTeam2P2].filter(Boolean)
    )
    setCustomizingMatch(null)
  }

  const handleSaveScoringRules = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTournament || busyAction) return
    setBusyAction('save-rules')
    try {
      const res = await tournamentAction({
        action: 'update_scoring_rules',
        tournamentId: currentTournament.id,
        pointsToWin: rulesPointsToWin,
        winByTwo: rulesWinByTwo,
        allowTies: rulesAllowTies,
        bestOf: rulesBestOf,
        includeThirdPlace: rulesIncludeThirdPlace,
        qualifiersPerBracket: rulesQualifiers,
        maxPairsPerBracket: rulesMaxPairs,
      })
      if (!res.success) notify('error', res.error || 'Failed to update rules.')
      else notify('success', 'Tournament scoring & qualification rules saved to Supabase.')
    } finally {
      setBusyAction(null)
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
              <p className="text-xs uppercase tracking-[0.18em] text-[#E1A728] font-bold">
                Owner & Admin Exclusive Engine
              </p>
              <h1 className="mt-1 font-serif text-4xl text-[#1E5336]">
                {isTeamEvent ? 'Team Event Tournament Admin' : 'Tournament Control Center'}
              </h1>
              <p className="mt-1 text-xs text-[#6B756B]">
                Fixed Pairs → Category & Division Roulette → Bracket Boxes (A/B/C) → Round-Robin Scores → Standings → Knockout Finals
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/admin/roulette"
                className="border border-[#1E5336] bg-white text-[#1E5336] font-bold px-3.5 py-2 text-xs uppercase tracking-wider hover:bg-[#1E5336] hover:text-white transition"
              >
                Roulette Studio
              </Link>
              <Link
                href="/pickleball/tournaments/bracket"
                className="bg-[#E1A728] text-black font-bold px-4 py-2 text-xs uppercase tracking-wider hover:bg-amber-400 transition"
              >
                View Public Standings & Bracket →
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-8 space-y-6">
        {/* Feedback Alert Banner */}
        {feedback && (
          <div
            className={`flex items-center justify-between rounded-lg border p-3.5 text-xs font-semibold shadow-xs ${
              feedback.type === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-rose-300 bg-rose-50 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 size={16} className="text-emerald-700 shrink-0" />
              ) : (
                <AlertCircle size={16} className="text-rose-700 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button onClick={() => setFeedback(null)} className="ml-4 font-bold opacity-60 hover:opacity-100">
              ✕
            </button>
          </div>
        )}

        {/* Tournament Selector & Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-[#FDFBF7] p-4 border border-[#222222]/15 shadow-sm">
          <div className="flex items-center gap-3">
            <Trophy className="text-[#1E5336]" size={24} />
            <div>
              <span className="text-[10px] text-[#6B756B] uppercase font-bold">Active Tournament</span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={currentTournament?.id || ''}
                  onChange={(e) => {
                    setSelectedTournamentId(e.target.value)
                    setPendingDivAssignments([])
                    setPendingBracketBoxes([])
                  }}
                  className="block font-serif text-xl text-[#1E5336] bg-transparent border-b border-[#1E5336] focus:outline-none cursor-pointer"
                >
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.pairs?.length || t.registeredTeams || 0} pairs)
                    </option>
                  ))}
                </select>
                {currentTournament && (
                  <>
                    <span className="px-2 py-0.5 text-[9px] font-bold uppercase rounded bg-emerald-100 text-emerald-900 border border-emerald-300">
                      {currentTournament.status}
                    </span>
                    <button
                      onClick={handleOpenEditTournament}
                      className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#1E5336] bg-[#1E5336]/10 hover:bg-[#1E5336]/20 transition rounded flex items-center gap-1"
                    >
                      <Edit size={12} /> Edit
                    </button>
                    <button
                      onClick={handleDeleteCurrentTournament}
                      className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-red-700 bg-red-100 hover:bg-red-200 transition rounded flex items-center gap-1"
                    >
                      <Trash2 size={12} /> Delete
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={() => setActiveTab('create')}
            className="bg-[#1E5336] text-[#FDFBF7] px-4 py-2 text-xs font-bold uppercase tracking-wider hover:bg-[#153b26] transition flex items-center gap-1.5"
          >
            <Plus size={14} /> Create Tournament
          </button>
        </div>

        {/* Workflow Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-[#222222]/15 pb-3">
          {[
            { id: 'pairs', label: `1. Fixed Pairs (${currentPairs.length})`, icon: Users, show: true },
            { id: 'division-roulette', label: '2. Division Roulette', icon: Dices, show: isLegacyMultiLevel || currentTournament?.divisionMode === 'roulette' },
            { id: 'bracket-roulette', label: `${isLegacyMultiLevel ? '3.' : '2.'} Bracket Organization`, icon: Layers, show: true },
            { id: 'group-stage', label: `${isLegacyMultiLevel ? '4.' : '3.'} Matches & Scores (${divisionBoxes.length})`, icon: Swords, show: true },
            { id: 'bracket', label: `${isLegacyMultiLevel ? '5.' : '4.'} Qualifiers & Knockout`, icon: Trophy, show: true },
            { id: 'rules', label: `${isLegacyMultiLevel ? '6.' : '5.'} Rules & Audit Logs`, icon: Settings, show: true },
          ]
            .filter((t) => t.show)
            .map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id as AdminTournTab)}
                className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold uppercase tracking-wider border rounded transition ${
                  activeTab === id
                    ? 'bg-[#1E5336] text-white border-[#1E5336] shadow-xs'
                    : 'bg-[#FDFBF7] text-[#1E5336] border-[#1E5336]/25 hover:border-[#1E5336]'
                }`}
              >
                <Icon size={14} />
                <span>{label}</span>
              </button>
            ))}
        </div>

        {/* Single Tournament Level Card OR Legacy Divisions Strip */}
        {currentTournament && activeTab !== 'create' && (
          !isLegacyMultiLevel ? (
            <div className="border border-[#1E5336]/20 bg-[#FDFBF7] p-4 rounded-lg flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="bg-[#1E5336] text-[#E1A728] px-3 py-1 rounded text-xs font-extrabold uppercase tracking-wider">
                  Level: {canonicalTournamentLevel}
                </span>
                <span className="text-xs text-[#6B756B]">
                  Single-level tournament — only <strong>{canonicalTournamentLevel}</strong> fixed pairs participate. Other levels require separate tournaments.
                </span>
              </div>
              <div className="text-[11px] font-bold text-[#1E5336]">
                {divisionPairs.length} Pairs · {divisionBoxes.length} Bracket(s) · Play to {rules.pointsToWin} · Top {rules.qualifiersPerBracket}/Bracket Qualify
              </div>
            </div>
          ) : (
            <div className="border border-[#222222]/10 bg-[#FDFBF7] p-4 rounded-lg">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]">
                  Tournament Divisions (Select Active Division)
                </span>
                <span className="text-[10px] font-semibold text-[#1E5336]">
                  Rules: Play to {rules.pointsToWin} · {rules.winByTwo ? 'Win by 2' : 'Sudden Death'} · Top {rules.qualifiersPerBracket}/Bracket Qualify
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {OFFICIAL_6_DIVISIONS.map((divKey) => {
                  const count = divisionCounts[divKey] || 0
                  const boxesCount = currentBoxes.filter((b) => b.divisionKey === divKey).length
                  const isSelected = selectedDivisionKey === divKey
                  return (
                    <button
                      key={divKey}
                      onClick={() => {
                        setSelectedDivisionKey(divKey)
                        setPendingBracketBoxes([])
                        const cat = normalizeMainCategory(divKey)
                        setSelectedCategory(cat)
                      }}
                      className={`p-2.5 text-left border rounded transition ${
                        isSelected
                          ? 'border-[#1E5336] bg-[#1E5336] text-white shadow-xs'
                          : 'border-[#222222]/15 bg-white text-[#222222] hover:border-[#1E5336]'
                      }`}
                    >
                      <p className={`text-[11px] font-bold ${isSelected ? 'text-[#E1A728]' : 'text-[#1E5336]'}`}>
                        {divKey}
                      </p>
                      <p className={`text-[10px] mt-0.5 ${isSelected ? 'text-white/90' : 'text-[#6B756B]'}`}>
                        {count} Pairs · {boxesCount} Boxes
                      </p>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        )}

        {/* ════════════════════════════════════════════════════════════════════ */}
        {/* TAB 1: FIXED PAIRS MANAGEMENT                                       */}
        {/* ════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'pairs' && currentTournament && (
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm space-y-6">
            <div className="flex flex-wrap items-center justify-between border-b border-[#222222]/10 pb-4 gap-3">
              <div>
                <h2 className="font-serif text-2xl text-[#1E5336]">Fixed Pair Registration</h2>
                <p className="text-xs text-[#6B756B]">
                  Player 1 & Player 2 always remain paired together. Duplicate players and duplicate pairs are automatically blocked.
                </p>
              </div>
              <button
                onClick={handleOpenAddPairModal}
                className="bg-[#1E5336] text-white px-4 py-2 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 hover:bg-[#153b26]"
              >
                <UserPlus size={15} /> Register Fixed Pair
              </button>
            </div>

            {currentPairs.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-[#222222]/20 bg-white">
                <Users size={36} className="mx-auto text-[#E1A728] mb-2" />
                <p className="text-sm font-bold text-[#1E5336]">No Fixed Pairs Registered Yet</p>
                <p className="text-xs text-[#6B756B] mt-1">
                  Click "Register Fixed Pair" to add pairs and assign them a Category (Beginner, Novice, Intermediate) and optional Division.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#222222]/10 bg-[#F3F0EC] text-[10px] uppercase tracking-wider font-bold text-[#6B756B]">
                    <tr>
                      <th className="p-3">Pair ID</th>
                      <th className="p-3">Display / Pair Name</th>
                      <th className="p-3">Player 1 & Player 2</th>
                      <th className="p-3">Category</th>
                      <th className="p-3">Division (Low/High)</th>
                      <th className="p-3">Bracket Box</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Admin Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222222]/10 bg-white">
                    {currentPairs.map((pair, idx) => {
                      const divKey = pair.divisionKey || buildDivisionKey(pair.category || 'Beginner', pair.division)
                      return (
                        <tr key={pair.id} className="hover:bg-[#F3F0EC]/40">
                          <td className="p-3 font-mono font-bold text-[#6B756B]">#{idx + 1}</td>
                          <td className="p-3 font-serif font-bold text-sm text-[#1E5336]">
                            {getPairDisplayName(pair)}
                          </td>
                          <td className="p-3">
                            <span className="font-semibold text-[#222222]">{pair.player1}</span>
                            <span className="mx-1.5 text-[#E1A728] font-bold">&</span>
                            <span className="font-semibold text-[#222222]">{pair.player2}</span>
                          </td>
                          <td className="p-3">
                            <span className="border border-[#222222]/15 bg-[#F3F0EC] px-2 py-0.5 text-[10px] font-bold uppercase">
                              {normalizeMainCategory(pair.category)}
                            </span>
                          </td>
                          <td className="p-3">
                            {divKey ? (
                              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                                {pair.divisionLocked && <Lock size={10} />}
                                {divKey}
                                <span className="opacity-70">({pair.divisionSource === 'manual' ? 'Manual' : 'Roulette'})</span>
                              </span>
                            ) : (
                              <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                Pending Roulette
                              </span>
                            )}
                          </td>
                          <td className="p-3">
                            {pair.bracketLabel ? (
                              <span className="rounded bg-[#1E5336] text-white px-2.5 py-0.5 text-[10px] font-bold">
                                Bracket {pair.bracketLabel}
                              </span>
                            ) : (
                              <span className="text-[11px] text-[#6B756B]">Unassigned</span>
                            )}
                          </td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 text-[9px] font-bold uppercase rounded ${
                                pair.status === 'qualified'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : pair.status === 'champion'
                                  ? 'bg-amber-100 text-amber-900'
                                  : pair.status === 'eliminated'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-stone-100 text-stone-700'
                              }`}
                            >
                              {pair.status}
                            </span>
                          </td>
                          <td className="p-3 text-right space-x-2">
                            <button
                              onClick={() => handleOpenEditPair(pair)}
                              className="text-[#1E5336] font-bold uppercase hover:underline inline-flex items-center gap-0.5"
                            >
                              <Edit size={11} /> Edit
                            </button>
                            <button
                              onClick={() => handleDeletePair(pair)}
                              className="text-rose-600 font-bold uppercase hover:underline"
                            >
                              Remove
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
        )}

        {/* ════════════════════════════════════════════════════════════════════ */}
        {/* TAB 2: STAGE 1 DIVISION ASSIGNMENT ROULETTE                         */}
        {/* ════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'division-roulette' && currentTournament && (
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222222]/10 pb-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#E1A728] font-bold">Stage 1 Roulette</p>
                <h2 className="font-serif text-2xl text-[#1E5336]">Division Assignment Roulette (Low / High)</h2>
                <p className="text-xs text-[#6B756B]">
                  Randomly assigns unassigned fixed pairs inside a category to <strong>Low</strong> or <strong>High</strong>. Manual assignments stay locked and untouched.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {TOURNAMENT_MAIN_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => {
                      setSelectedCategory(cat)
                      setPendingDivAssignments([])
                    }}
                    className={`px-3 py-1.5 text-xs font-bold uppercase border rounded ${
                      selectedCategory === cat
                        ? 'bg-[#1E5336] text-white border-[#1E5336]'
                        : 'bg-white text-[#1E5336] border-[#222222]/20'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              <div className="md:col-span-1 border border-[#222222]/15 bg-white p-5 space-y-4">
                <h3 className="font-serif text-lg text-[#1E5336]">{selectedCategory} Eligibility</h3>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#6B756B]">Total Pairs in {selectedCategory}:</span>
                    <span className="font-bold">
                      {currentPairs.filter((p) => normalizeMainCategory(p.category) === selectedCategory).length}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6B756B]">Manual / Locked (Preserved):</span>
                    <span className="font-bold text-emerald-700">
                      {
                        currentPairs.filter(
                          (p) =>
                            normalizeMainCategory(p.category) === selectedCategory &&
                            (p.divisionLocked || (p.divisionSource === 'manual' && p.division))
                        ).length
                      }
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6B756B]">Eligible for Roulette:</span>
                    <span className="font-bold text-[#E1A728]">
                      {
                        currentPairs.filter(
                          (p) =>
                            normalizeMainCategory(p.category) === selectedCategory &&
                            !p.divisionLocked &&
                            !(p.divisionSource === 'manual' && p.division)
                        ).length
                      }
                    </span>
                  </div>
                </div>

                <div className="pt-2 space-y-2">
                  <button
                    disabled={isDivSpinning || busyAction !== null}
                    onClick={handleSpinDivisionRoulette}
                    className="w-full flex items-center justify-center gap-2 bg-[#E1A728] text-[#111827] py-3 px-4 font-bold text-xs uppercase tracking-wider hover:bg-[#c48e1a] disabled:opacity-50"
                  >
                    <RotateCw size={15} className={isDivSpinning ? 'animate-spin' : ''} />
                    {isDivSpinning ? 'Running Roulette...' : `Spin ${selectedCategory} Division Roulette`}
                  </button>

                  {pendingDivAssignments.length > 0 && (
                    <button
                      disabled={busyAction !== null}
                      onClick={handleFinalizeDivisions}
                      className="w-full flex items-center justify-center gap-2 bg-[#1E5336] text-white py-3 px-4 font-bold text-xs uppercase tracking-wider hover:bg-[#153b26]"
                    >
                      <Lock size={14} /> Finalize & Lock Divisions
                    </button>
                  )}

                  <button
                    onClick={handleResetDivisions}
                    className="w-full border border-rose-300 text-rose-700 py-2 text-[10px] font-bold uppercase tracking-wider hover:bg-rose-50"
                  >
                    Reset {selectedCategory} Divisions
                  </button>
                </div>
              </div>

              <div className="md:col-span-2 border border-[#222222]/15 bg-white p-5">
                {isDivSpinning ? (
                  <div className="py-12 text-center bg-[#111827] text-white rounded-xl animate-pulse">
                    <Dices size={36} className="mx-auto text-[#E1A728] mb-2 animate-bounce" />
                    <p className="text-[10px] uppercase tracking-[0.2em] text-[#E1A728] font-bold">
                      Assigning Fixed Pairs Fairly
                    </p>
                    <p className="mt-2 font-serif text-2xl">{divSpinPreviewName}</p>
                  </div>
                ) : pendingDivAssignments.length > 0 ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-[#222222]/10 pb-2">
                      <h3 className="font-serif text-lg text-[#1E5336]">
                        Review Roulette Preview ({pendingDivAssignments.length} Pairs)
                      </h3>
                      <span className="text-[10px] bg-amber-100 text-amber-900 px-2 py-0.5 font-bold uppercase rounded">
                        Not Yet Finalized
                      </span>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {pendingDivAssignments.map((a) => (
                        <div key={a.pairId} className="flex items-center justify-between border border-[#222222]/15 bg-[#F3F0EC] p-3 text-xs rounded">
                          <div>
                            <p className="font-bold text-[#1E5336]">{a.pairLabel}</p>
                            <p className="text-[10px] text-[#6B756B]">{a.player1} & {a.player2} (Fixed Pair)</p>
                          </div>
                          <span
                            className={`px-2 py-1 text-[10px] font-bold uppercase rounded ${
                              a.division === 'High'
                                ? 'bg-[#1E5336] text-white'
                                : 'bg-[#E1A728] text-[#111827]'
                            }`}
                          >
                            {a.divisionKey}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {(['Low', 'High'] as const).map((tier) => {
                      const dKey = `${tier} ${selectedCategory}`
                      const list = currentPairs.filter(
                        (p) => (p.divisionKey || buildDivisionKey(p.category || 'Beginner', p.division)) === dKey
                      )
                      return (
                        <div key={dKey} className="border border-[#222222]/15 bg-[#FDFBF7] p-4 rounded">
                          <div className="flex items-center justify-between border-b border-[#222222]/10 pb-2 mb-3">
                            <h4 className="font-serif font-bold text-[#1E5336]">{dKey}</h4>
                            <span className="text-[10px] font-bold text-[#6B756B]">{list.length} Pairs</span>
                          </div>
                          {list.length === 0 ? (
                            <p className="text-xs text-[#6B756B] italic">No pairs assigned yet.</p>
                          ) : (
                            <ul className="space-y-1.5 text-xs">
                              {list.map((p) => (
                                <li key={p.id} className="flex items-center justify-between bg-white border border-[#222222]/10 px-2.5 py-1.5 rounded">
                                  <span className="font-semibold">{getPairDisplayName(p)}</span>
                                  <span className="text-[9px] uppercase text-[#6B756B]">
                                    {p.divisionSource === 'manual' ? 'Manual' : 'Roulette'}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════ */}
        {/* TAB 3: BRACKET ORGANIZATION (AUTO, SHUFFLE, MANUAL MOVE & CONFIRM)  */}
        {/* ════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'bracket-roulette' && currentTournament && (
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222222]/10 pb-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#E1A728] font-bold">Bracket Organization</p>
                <h2 className="font-serif text-2xl text-[#1E5336]">
                  Brackets &amp; Fixed Pair Assignment — {selectedDivisionKey}
                </h2>
                <p className="text-xs text-[#6B756B]">
                  Set maximum pairs per bracket, auto-distribute sequentially or shuffle fixed pairs, manually move pairs between brackets, review, and confirm before generating matches.
                </p>
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              <div className="border border-[#222222]/15 bg-white p-5 space-y-4">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">
                    Active Level / Division
                  </label>
                  <p className="font-serif text-xl text-[#1E5336] font-bold">{selectedDivisionKey}</p>
                  <p className="text-xs text-[#6B756B]">{divisionPairs.length} eligible fixed pairs</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">
                      Max Pairs / Bracket
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={16}
                      value={maxPairsPerBoxInput}
                      onChange={(e) => setMaxPairsPerBoxInput(Math.max(2, Number(e.target.value) || 4))}
                      className="w-full border border-[#222222]/20 p-2 text-sm font-bold text-center"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-[#6B756B] mb-1">
                      Qualifiers / Bracket
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={qualifiersPerBoxInput}
                      onChange={(e) => setQualifiersPerBoxInput(Math.max(1, Number(e.target.value) || 2))}
                      className="w-full border border-[#222222]/20 p-2 text-sm font-bold text-center"
                    />
                  </div>
                </div>

                <p className="text-[11px] text-[#6B756B] bg-[#F3F0EC] p-2.5 rounded">
                  Will organize into <strong>{Math.max(1, Math.ceil(divisionPairs.length / Math.max(2, maxPairsPerBoxInput)))}</strong> bracket(s) (A, B, C...) for {divisionPairs.length} fixed pairs.
                </p>

                <div className="space-y-2 pt-1">
                  <button
                    disabled={isBoxSpinning || divisionPairs.length < 2 || busyAction !== null}
                    onClick={() => requestBracketGeneration('sequential')}
                    className="w-full flex items-center justify-center gap-2 bg-[#1E5336] text-white py-2.5 px-3 font-bold text-xs uppercase tracking-wider hover:bg-[#153b26] disabled:opacity-50"
                  >
                    <Layers size={14} className="text-[#E1A728]" />
                    Auto-Distribute Brackets (A → B → C)
                  </button>

                  <button
                    disabled={isBoxSpinning || divisionPairs.length < 2 || busyAction !== null}
                    onClick={() => requestBracketGeneration('seeded')}
                    className="w-full flex items-center justify-center gap-2 border border-[#1E5336] bg-white text-[#1E5336] py-2.5 px-3 font-bold text-xs uppercase tracking-wider hover:bg-[#1E5336] hover:text-white disabled:opacity-50"
                  >
                    <ShieldCheck size={14} />
                    Seeded Snake Groups (Top Seeds Apart)
                  </button>

                  <button
                    disabled={isBoxSpinning || divisionPairs.length < 2 || busyAction !== null}
                    onClick={() => requestBracketGeneration('roulette')}
                    className="w-full flex items-center justify-center gap-2 bg-[#E1A728] text-[#111827] py-2.5 px-3 font-bold text-xs uppercase tracking-wider hover:bg-[#c48e1a] disabled:opacity-50"
                  >
                    <RotateCw size={15} className={isBoxSpinning ? 'animate-spin' : ''} />
                    {isBoxSpinning ? 'Shuffling Brackets...' : 'Shuffle Pairs Between Brackets'}
                  </button>

                  {pendingBracketBoxes.length > 0 && (
                    <button
                      disabled={busyAction !== null}
                      onClick={handleFinalizeBrackets}
                      className="w-full flex items-center justify-center gap-2 bg-emerald-700 text-white py-3 px-4 font-bold text-xs uppercase tracking-wider hover:bg-emerald-800 shadow-sm"
                    >
                      <CheckCircle2 size={15} /> Review &amp; Confirm Brackets
                    </button>
                  )}

                  {divisionBoxes.length > 0 && (
                    <button
                      onClick={handleResetDivisionBrackets}
                      className="w-full border border-rose-300 text-rose-700 py-2 text-[10px] font-bold uppercase tracking-wider hover:bg-rose-50"
                    >
                      Reset Brackets
                    </button>
                  )}
                </div>
              </div>

              <div className="md:col-span-2 border border-[#222222]/15 bg-white p-5">
                {isBoxSpinning ? (
                  <div className="py-12 text-center bg-[#111827] text-white rounded-xl animate-pulse">
                    <Layers size={36} className="mx-auto text-[#E1A728] mb-2 animate-bounce" />
                    <p className="text-[10px] uppercase tracking-[0.2em] text-[#E1A728] font-bold">
                      Organizing Brackets
                    </p>
                    <p className="mt-2 font-serif text-2xl">{boxSpinStatusText}</p>
                  </div>
                ) : (
                  (() => {
                    const boxesToShow =
                      pendingBracketBoxes.length > 0 ? pendingBracketBoxes : divisionBoxes
                    const isPreview = pendingBracketBoxes.length > 0

                    if (boxesToShow.length === 0) {
                      return (
                        <div className="py-12 text-center text-[#6B756B]">
                          <Layers size={34} className="mx-auto text-[#E1A728] mb-2 opacity-60" />
                          <p className="text-sm font-bold">No Brackets Created for {selectedDivisionKey}</p>
                          <p className="text-xs mt-1">
                            Register fixed pairs first, set Max Pairs per Bracket, and click &quot;Auto-Distribute Brackets&quot; or &quot;Shuffle Pairs Between Brackets&quot;.
                          </p>
                        </div>
                      )
                    }

                    return (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between border-b border-[#222222]/10 pb-2 gap-2">
                          <div>
                            <h3 className="font-serif text-lg text-[#1E5336]">
                              {isPreview ? 'Draft Bracket Review (Move Pairs Manually or Confirm)' : 'Confirmed Brackets'}
                            </h3>
                            <p className="text-[11px] text-[#6B756B]">
                              Use the dropdown beside any pair to manually move it to another bracket. Fixed partners stay together.
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${
                              isPreview ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'
                            }`}
                          >
                            {isPreview ? 'Awaiting Confirmation' : 'Saved in Supabase'}
                          </span>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          {boxesToShow.map((box) => (
                            <div key={box.id} className="border border-[#222222]/15 bg-[#FDFBF7] p-4 rounded">
                              <div className="flex items-center justify-between border-b border-[#222222]/10 pb-2 mb-3">
                                <span className="font-serif text-lg font-bold text-[#1E5336]">{box.name}</span>
                                <span className="text-[10px] font-bold uppercase text-[#6B756B]">
                                  {box.pairIds.length} / {box.maxPairs} Pairs
                                </span>
                              </div>
                              <div className="space-y-2">
                                {box.pairIds.map((pid, idx) => {
                                  const p = pairsById.get(pid)
                                  return (
                                    <div key={pid} className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#222222]/10 px-3 py-2 text-xs rounded">
                                      <div>
                                        <span className="font-bold text-[#1E5336] mr-1.5">#{idx + 1}</span>
                                        <span className="font-semibold text-[#111827]">{p ? getPairDisplayName(p) : pid}</span>
                                        {p && (
                                          <span className="block text-[10px] text-[#6B756B]">
                                            {p.player1} + {p.player2}
                                          </span>
                                        )}
                                      </div>
                                      {boxesToShow.length > 1 && (
                                        <select
                                          aria-label={`Move ${p ? getPairDisplayName(p) : pid} to bracket`}
                                          value={box.id}
                                          disabled={busyAction !== null}
                                          onChange={(e) => handleMovePairInDraftOrSaved(pid, e.target.value, isPreview)}
                                          className="border border-[#222222]/20 bg-[#F3F0EC] px-2 py-1 text-[10px] font-bold text-[#1E5336] rounded cursor-pointer"
                                        >
                                          {boxesToShow.map((target) => (
                                            <option key={target.id} value={target.id}>
                                              {target.id === box.id ? `In ${target.name}` : `Move → ${target.name}`}
                                            </option>
                                          ))}
                                        </select>
                                      )}
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )
                  })()
                )}
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════ */}
        {/* TAB 4: INDEPENDENT BRACKET BOXES, ROUND-ROBIN & INLINE SCORE ENTRY  */}
        {/* ════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'group-stage' && currentTournament && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-xs">
              <div>
                <h2 className="font-serif text-2xl text-[#1E5336]">
                  {selectedDivisionKey} — Group Stage Bracket Boxes
                </h2>
                <p className="text-xs text-[#6B756B]">
                  Each bracket box runs independently with its own round-robin schedule (`n×(n-1)/2` matches), inline score entry, and live standings.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  disabled={divisionBoxes.length === 0 || busyAction !== null}
                  onClick={handleGenerateGroupMatches}
                  className="bg-[#1E5336] text-white px-4 py-2 text-xs font-bold uppercase tracking-wider hover:bg-[#153b26] disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Zap size={14} className="text-[#E1A728]" /> Generate Round-Robin Matches
                </button>
                <button
                  disabled={divisionBoxes.length === 0 || busyAction !== null}
                  onClick={() => setActiveTab('bracket')}
                  className="bg-[#E1A728] text-[#111827] px-4 py-2 text-xs font-bold uppercase tracking-wider hover:bg-[#c48e1a] disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Trophy size={14} /> Review Qualifiers &amp; Knockout →
                </button>
              </div>
            </div>

            {divisionBoxes.length === 0 ? (
              <div className="border border-[#222222]/15 bg-[#FDFBF7] p-12 text-center">
                <Layers size={36} className="mx-auto text-[#E1A728] mb-2" />
                <p className="text-sm font-bold text-[#1E5336]">No Bracket Boxes Found in {selectedDivisionKey}</p>
                <p className="text-xs text-[#6B756B] mt-1 mb-4">
                  Complete Stage 2 (Bracket Box Roulette) to assign pairs to Bracket A, Bracket B, etc.
                </p>
                <button
                  onClick={() => setActiveTab('bracket-roulette')}
                  className="bg-[#1E5336] text-white px-4 py-2 text-xs font-bold uppercase"
                >
                  Go to Bracket Box Roulette →
                </button>
              </div>
            ) : (
              <div className="space-y-8">
                {divisionBoxes.map((box) => {
                  const boxMatches = divisionGroupMatches
                    .filter((m) => m.bracketBoxId === box.id)
                    .sort((a, b) => a.matchNumber - b.matchNumber)
                  const boxStandings = standingsByBoxId.get(box.id) || []
                  const groupDone = isBoxGroupStageComplete(box.id, divisionGroupMatches)
                  const hasUnresolvedTie = boxStandings.some((r) => r.tieUnresolved)

                  return (
                    <div key={box.id} className="border-2 border-[#1E5336]/25 bg-[#FDFBF7] p-6 shadow-sm space-y-6">
                      {/* Box Header */}
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222222]/10 pb-3">
                        <div className="flex items-center gap-3">
                          <span className="bg-[#1E5336] text-[#E1A728] font-serif font-bold text-lg px-3.5 py-1 rounded">
                            {box.name.toUpperCase()}
                          </span>
                          <div>
                            <p className="text-xs font-bold text-[#222222]">
                              {box.pairIds.length} Fixed Pairs · Top {box.qualifiersCount || rules.qualifiersPerBracket} Qualify
                            </p>
                            <p className="text-[11px] text-[#6B756B]">
                              Expected matches: {(box.pairIds.length * (box.pairIds.length - 1)) / 2} round-robin games
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {hasUnresolvedTie && (
                            <>
                              <button
                                onClick={() => handleCoinTossOverride(box, boxStandings)}
                                className="border border-amber-600 bg-white text-amber-800 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded hover:bg-amber-50"
                              >
                                Coin Toss / Tie Override
                              </button>
                              <button
                                onClick={() => handleScheduleDecider(box, boxStandings)}
                                className="bg-amber-600 text-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded hover:bg-amber-700"
                              >
                                + Schedule Tie-Break Decider
                              </button>
                            </>
                          )}
                          <span
                            className={`px-2.5 py-1 text-[10px] font-bold uppercase rounded ${
                              groupDone
                                ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                : 'bg-stone-100 text-stone-700 border border-stone-200'
                            }`}
                          >
                            {groupDone ? 'Group Stage Complete ✓' : `${boxMatches.filter((m) => m.status === 'completed').length}/${boxMatches.filter((m) => !m.isBye).length} Scored`}
                          </span>
                        </div>
                      </div>

                      {/* INLINE SCORE ENTRY TABLE */}
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#1E5336] mb-2">
                          {box.name} Matches & Direct Score Entry
                        </h3>
                        {boxMatches.length === 0 ? (
                          <p className="text-xs text-[#6B756B] italic py-4 bg-white border border-dashed border-[#222222]/15 text-center">
                            Click &quot;Generate Round-Robin Matches&quot; above to build this bracket&apos;s schedule.
                          </p>
                        ) : (
                          <div className="overflow-x-auto bg-white border border-[#222222]/10">
                            <table className="w-full text-left text-xs">
                              <thead className="bg-[#F3F0EC] border-b border-[#222222]/10 text-[10px] uppercase font-bold text-[#6B756B]">
                                <tr>
                                  <th className="p-2.5">Match</th>
                                  <th className="p-2.5">Matchup</th>
                                  <th className="p-2.5 text-center">Pair 1 Score</th>
                                  <th className="p-2.5 text-center">Pair 2 Score</th>
                                  <th className="p-2.5">Winner</th>
                                  <th className="p-2.5">Court / Time</th>
                                  <th className="p-2.5">Status</th>
                                  <th className="p-2.5 text-right">Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#222222]/10">
                                {boxMatches.map((m) => (
                                  <tr key={m.id} className={m.isBye ? 'bg-stone-50 text-[#6B756B]' : 'hover:bg-amber-50/30'}>
                                    <td className="p-2.5 font-mono font-bold text-[#1E5336]">
                                      #{m.matchNumber} {m.round === 'Decider' && <span className="text-[9px] text-amber-700 font-sans uppercase">(Decider)</span>}
                                    </td>
                                    <td className="p-2.5">
                                      <span className={m.winner === m.team1 ? 'font-bold text-[#1E5336]' : 'font-medium'}>
                                        {m.team1}
                                      </span>
                                      <span className="mx-1.5 text-[#6B756B]">vs</span>
                                      <span className={m.winner === m.team2 ? 'font-bold text-[#1E5336]' : 'font-medium'}>
                                        {m.team2}
                                      </span>
                                    </td>
                                    <td className="p-2.5 text-center font-mono font-bold text-sm">
                                      {m.isBye ? '—' : m.score1 !== undefined ? m.score1 : '-'}
                                    </td>
                                    <td className="p-2.5 text-center font-mono font-bold text-sm">
                                      {m.isBye ? '—' : m.score2 !== undefined ? m.score2 : '-'}
                                    </td>
                                    <td className="p-2.5 font-bold text-[#1E5336]">
                                      {m.isBye ? 'BYE Round' : m.winner || <span className="text-[#6B756B] font-normal">Pending</span>}
                                    </td>
                                    <td className="p-2.5 text-[11px] text-[#6B756B]">
                                      {m.court} · {m.time}
                                    </td>
                                    <td className="p-2.5">
                                      <span
                                        className={`px-2 py-0.5 text-[9px] font-bold uppercase rounded ${
                                          m.status === 'completed'
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : m.isBye
                                            ? 'bg-stone-200 text-stone-600'
                                            : 'bg-amber-100 text-amber-800'
                                        }`}
                                      >
                                        {m.status}
                                      </span>
                                    </td>
                                    <td className="p-2.5 text-right space-x-1.5">
                                      {!m.isBye && (
                                        <>
                                          <button
                                            onClick={() => {
                                              setSchedulingMatch(m)
                                              setScheduleCourt(m.court || 'Before')
                                              setScheduleDate(m.date || currentTournament.date)
                                              setScheduleTime(m.time || '8:00 AM')
                                            }}
                                            className="border border-[#222222]/20 px-2 py-1 text-[10px] font-bold uppercase hover:bg-stone-100"
                                          >
                                            Schedule
                                          </button>
                                          <button
                                            onClick={() => handleOpenScoreModal(m)}
                                            className="bg-[#1E5336] text-white px-2.5 py-1 text-[10px] font-bold uppercase hover:bg-[#153b26]"
                                          >
                                            {m.status === 'completed' ? 'Edit Score' : 'Enter Score'}
                                          </button>
                                        </>
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>

                      {/* LIVE AUTOMATIC BRACKET STANDINGS TABLE */}
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#1E5336] mb-2">
                          {box.name} Automatic Standings (3 pts Win · 0 pts Loss)
                        </h3>
                        <div className="overflow-x-auto bg-white border border-[#222222]/10">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-[#1E5336] text-[#FDFBF7] text-[10px] uppercase font-bold tracking-wider">
                              <tr>
                                <th className="p-2.5">Rank</th>
                                <th className="p-2.5">Pair</th>
                                <th className="p-2.5 text-center">Played</th>
                                <th className="p-2.5 text-center">Wins</th>
                                <th className="p-2.5 text-center">Losses</th>
                                <th className="p-2.5 text-center">PF</th>
                                <th className="p-2.5 text-center">PA</th>
                                <th className="p-2.5 text-center">Diff</th>
                                <th className="p-2.5 text-center">Standing Pts</th>
                                <th className="p-2.5">Qualification / Tie-Break</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#222222]/10">
                              {boxStandings.map((row) => (
                                <tr key={row.pairId} className={row.qualified ? 'bg-emerald-50/50' : ''}>
                                  <td className="p-2.5 font-mono font-black text-[#1E5336]">#{row.rank}</td>
                                  <td className="p-2.5 font-bold text-[#222222]">
                                    {row.pairLabel}
                                    <span className="block text-[10px] font-normal text-[#6B756B]">
                                      {row.player1} & {row.player2}
                                    </span>
                                  </td>
                                  <td className="p-2.5 text-center">{row.played}</td>
                                  <td className="p-2.5 text-center font-bold text-emerald-700">{row.wins}</td>
                                  <td className="p-2.5 text-center font-bold text-rose-700">{row.losses}</td>
                                  <td className="p-2.5 text-center">{row.pointsScored}</td>
                                  <td className="p-2.5 text-center">{row.pointsConceded}</td>
                                  <td className="p-2.5 text-center font-mono font-bold">
                                    {row.pointDiff > 0 ? `+${row.pointDiff}` : row.pointDiff}
                                  </td>
                                  <td className="p-2.5 text-center font-mono font-black text-sm text-[#1E5336]">
                                    {row.standingPoints}
                                  </td>
                                  <td className="p-2.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {row.qualified ? (
                                        <span className="rounded bg-emerald-100 border border-emerald-300 px-2 py-0.5 text-[9px] font-bold uppercase text-emerald-900">
                                          Qualified ✓
                                        </span>
                                      ) : (
                                        <span className="rounded bg-stone-100 px-2 py-0.5 text-[9px] font-bold uppercase text-[#6B756B]">
                                          {groupDone ? 'Eliminated' : 'In Contention'}
                                        </span>
                                      )}
                                      {row.tieBreakNote && (
                                        <span
                                          className={`rounded px-2 py-0.5 text-[9px] font-bold ${
                                            row.tieUnresolved
                                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                              : 'bg-blue-50 text-blue-800 border border-blue-200'
                                          }`}
                                        >
                                          {row.tieBreakNote}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════ */}
        {/* TAB 5: QUALIFICATION, KNOCKOUT BRACKET (SF -> FINALS -> CHAMPION)   */}
        {/* ════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'bracket' && currentTournament && (
          <div className="space-y-6">
            {currentTournament.championPairName && (
              <div className="bg-gradient-to-r from-amber-100 via-amber-200 to-amber-100 border-2 border-[#E1A728] p-6 text-center shadow-md rounded-xl">
                <Award size={40} className="mx-auto text-[#E1A728] mb-1 animate-bounce" />
                <p className="text-xs uppercase font-bold tracking-[0.2em] text-[#b8850f]">Official Tournament Champion</p>
                <h2 className="font-serif text-3xl font-bold text-[#111] mt-1">{currentTournament.championPairName}</h2>
                {currentTournament.championPlayers && (
                  <p className="text-xs text-[#555] mt-1 font-semibold">
                    {currentTournament.championPlayers.join(' & ')}
                  </p>
                )}
              </div>
            )}

            {/* Qualifying Pairs Review & Confirmation Card */}
            {divisionBoxes.length > 0 && (
              <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222222]/10 pb-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#E1A728]">
                      Qualifying Pairs Selection &amp; Review
                    </p>
                    <h3 className="font-serif text-xl text-[#1E5336]">
                      Select &amp; Confirm Qualifying Pairs ({selectedQualifierIds.length} Selected)
                    </h3>
                    <p className="text-xs text-[#6B756B]">
                      Top {rules.qualifiersPerBracket} pairs per bracket box are pre-selected from standings. Review or adjust before generating Semifinals / Final.
                    </p>
                  </div>
                  <button
                    disabled={selectedQualifierIds.length < 2 || busyAction !== null}
                    onClick={() => handleGenerateKnockoutRound(true)}
                    className="bg-[#E1A728] text-[#111827] px-4 py-2.5 text-xs font-bold uppercase tracking-wider hover:bg-[#c48e1a] disabled:opacity-50 flex items-center gap-1.5 shadow-xs"
                  >
                    <ShieldCheck size={15} /> Confirm Qualifiers &amp; Generate Next Round
                  </button>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {divisionBoxes.map((box) => {
                    const boxRows = standingsByBoxId.get(box.id) || []
                    return (
                      <div key={box.id} className="border border-[#222222]/15 bg-white p-4 rounded space-y-2">
                        <div className="flex items-center justify-between border-b border-[#222222]/10 pb-2">
                          <span className="font-serif font-bold text-[#1E5336]">{box.name} Standings</span>
                          <span className="text-[10px] font-bold uppercase text-[#6B756B]">
                            Top {box.qualifiersCount || rules.qualifiersPerBracket} Advance
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {boxRows.map((row) => {
                            const checked = selectedQualifierIds.includes(row.pairId)
                            return (
                              <label
                                key={row.pairId}
                                className={`flex items-center justify-between p-2 rounded border text-xs cursor-pointer transition ${
                                  checked
                                    ? 'border-emerald-400 bg-emerald-50/70'
                                    : 'border-[#222222]/10 bg-[#FDFBF7] opacity-80'
                                }`}
                              >
                                <div className="flex items-center gap-2.5">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleQualifierId(row.pairId)}
                                    className="h-4 w-4 accent-[#1E5336]"
                                  />
                                  <div>
                                    <span className="font-mono font-bold text-[#1E5336] mr-1.5">#{row.rank}</span>
                                    <span className="font-bold text-[#111827]">{row.pairLabel}</span>
                                    <span className="block text-[10px] text-[#6B756B]">
                                      {row.wins}W-{row.losses}L · Diff {row.pointDiff >= 0 ? `+${row.pointDiff}` : row.pointDiff} · {row.standingPoints} pts
                                    </span>
                                  </div>
                                </div>
                                <span
                                  className={`px-2 py-0.5 text-[9px] font-bold uppercase rounded ${
                                    checked ? 'bg-[#1E5336] text-white' : 'bg-stone-200 text-stone-600'
                                  }`}
                                >
                                  {checked ? 'Qualifies' : 'Eliminated'}
                                </span>
                              </label>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Admin-Configured Knockout Bracket Builder */}
            {divisionBoxes.length > 0 && (
              <div className="border-2 border-[#1E5336]/25 bg-[#FDFBF7] p-6 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222222]/10 pb-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#E1A728]">
                      Stage 2 · Admin-Configured Knockout Builder
                    </p>
                    <h3 className="font-serif text-2xl text-[#1E5336]">
                      Customize Slot Matchups &amp; Flow ({selectedDivisionKey})
                    </h3>
                    <p className="text-xs text-[#6B756B]">
                      Apply a preset template (Cross-Group or Straight Seeding) or build custom matchups from qualified group slots (`A1`, `A2`, `B1`, `B2`...).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Starting Knockout Round"
                      value={builderStartingRound}
                      onChange={(e) => {
                        const val = e.target.value as 'AUTO' | 'FINAL' | 'QF' | 'SF'
                        setBuilderStartingRound(val)
                        if (builderMatches.length > 0) {
                          handleLoadBracketBuilder(builderTemplate, builderIncludeThirdPlace, val)
                        }
                      }}
                      className="border border-[#1E5336]/30 bg-white px-2.5 py-2 text-[11px] font-bold text-[#1E5336] rounded"
                    >
                      <option value="AUTO">
                        Starting Round: Suggested (
                        {suggestedBuilderRound === 'FINAL'
                          ? 'Championship Final Only'
                          : suggestedBuilderRound === 'SF'
                          ? 'Semifinals → Final + 3rd Place'
                          : 'Quarterfinals → Semis → Final + 3rd'}
                        )
                      </option>
                      <option value="FINAL">Start at Championship Final Only (2 Slots)</option>
                      <option value="SF">Start at Semifinals → Final + 3rd Place (Up to 4 Slots)</option>
                      <option value="QF">Start at Quarterfinals → Semis → Final + 3rd Place (Up to 8 Slots)</option>
                    </select>
                    <label className="flex items-center gap-1.5 text-xs font-bold text-[#1E5336] bg-white border border-[#222222]/15 px-3 py-1.5 rounded cursor-pointer">
                      <input
                        type="checkbox"
                        checked={builderIncludeThirdPlace}
                        onChange={(e) => {
                          setBuilderIncludeThirdPlace(e.target.checked)
                          if (builderMatches.length > 0) {
                            handleLoadBracketBuilder(builderTemplate, e.target.checked, builderStartingRound)
                          }
                        }}
                        className="h-3.5 w-3.5 accent-[#1E5336]"
                      />
                      3rd Place Match
                    </label>
                    <button
                      type="button"
                      onClick={() => handleLoadBracketBuilder('cross-group')}
                      className={`px-3 py-2 text-[11px] font-bold uppercase border rounded ${
                        builderTemplate === 'cross-group' && builderMatches.length > 0
                          ? 'bg-[#1E5336] text-white border-[#1E5336]'
                          : 'bg-white text-[#1E5336] border-[#1E5336]/30 hover:border-[#1E5336]'
                      }`}
                    >
                      Cross-Group Preset (A1 vs B2)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadBracketBuilder('straight-seeding')}
                      className={`px-3 py-2 text-[11px] font-bold uppercase border rounded ${
                        builderTemplate === 'straight-seeding' && builderMatches.length > 0
                          ? 'bg-[#1E5336] text-white border-[#1E5336]'
                          : 'bg-white text-[#1E5336] border-[#1E5336]/30 hover:border-[#1E5336]'
                      }`}
                    >
                      Straight Seeding Preset
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadBracketBuilder('custom')}
                      className={`px-3 py-2 text-[11px] font-bold uppercase border rounded ${
                        builderTemplate === 'custom' && builderMatches.length > 0
                          ? 'bg-[#E1A728] text-[#111827] border-[#E1A728]'
                          : 'bg-white text-[#1E5336] border-[#1E5336]/30 hover:border-[#1E5336]'
                      }`}
                    >
                      Custom Bracket Builder
                    </button>
                  </div>
                </div>

                {builderMatches.length > 0 && (
                  <div className="grid gap-5 lg:grid-cols-4">
                    {/* Available Qualifier Slots Sidebar */}
                    <div className="lg:col-span-1 border border-[#222222]/15 bg-white p-4 rounded space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#1E5336]">
                        Available Slots ({builderSlots.length})
                      </h4>
                      <div className="space-y-1.5 text-xs">
                        {builderSlots.map((slot) => {
                          const usedCount = builderMatches.filter(
                            (m) =>
                              (m.homeSourceType === 'SLOT' && m.homeSourceRef === slot.slotCode) ||
                              (m.awaySourceType === 'SLOT' && m.awaySourceRef === slot.slotCode)
                          ).length
                          return (
                            <div
                              key={slot.id}
                              className={`p-2 rounded border flex items-center justify-between ${
                                usedCount === 1
                                  ? 'border-emerald-300 bg-emerald-50/70'
                                  : usedCount > 1
                                  ? 'border-rose-300 bg-rose-50'
                                  : 'border-amber-300 bg-amber-50'
                              }`}
                            >
                              <div>
                                <span className="font-mono font-black text-[#1E5336] mr-1.5">{slot.slotCode}</span>
                                <span className="font-semibold text-[#111827]">{slot.pairLabel}</span>
                                <span className="block text-[10px] text-[#6B756B]">
                                  {slot.wins}W-{slot.losses}L · Diff {slot.pointDiff >= 0 ? `+${slot.pointDiff}` : slot.pointDiff}
                                </span>
                              </div>
                              <span
                                className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                  usedCount === 1
                                    ? 'bg-emerald-700 text-white'
                                    : usedCount > 1
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-amber-600 text-white'
                                }`}
                              >
                                {usedCount === 1 ? 'Used' : usedCount > 1 ? `Dup (${usedCount})` : 'Unused'}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    {/* Editable Round 1 & Later Round Flow */}
                    <div className="lg:col-span-3 space-y-4">
                      {/* Validation Status */}
                      {builderValidation.errors.length > 0 && (
                        <div className="rounded border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900 space-y-1">
                          <p className="font-bold flex items-center gap-1.5">
                            <AlertCircle size={14} /> Bracket Builder Validation Errors:
                          </p>
                          <ul className="list-disc pl-5">
                            {builderValidation.errors.map((err, i) => (
                              <li key={i}>{err}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {builderValidation.warnings.length > 0 && (
                        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
                          <p className="font-bold">Same-Group Round 1 Warning:</p>
                          <ul className="list-disc pl-5">
                            {builderValidation.warnings.map((w, i) => (
                              <li key={i}>{w}</li>
                            ))}
                          </ul>
                          <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={allowSameGroupOverride}
                              onChange={(e) => setAllowSameGroupOverride(e.target.checked)}
                              className="h-3.5 w-3.5 accent-amber-700"
                            />
                            Allow Same-Group Matchup Warning (Admin Override)
                          </label>
                        </div>
                      )}

                      <div className="grid gap-3 md:grid-cols-2">
                        {builderMatches.map((bm) => {
                          const isR1 =
                            bm.homeSourceType === 'SLOT' ||
                            bm.homeSourceType === 'BYE' ||
                            bm.awaySourceType === 'SLOT' ||
                            bm.awaySourceType === 'BYE'
                          const priorMatches = builderMatches.filter((x) => x.matchNumber < bm.matchNumber)

                          return (
                            <div key={bm.id} className="border border-[#222222]/15 bg-white p-3.5 rounded space-y-2.5 text-xs">
                              <div className="flex items-center justify-between border-b border-[#222222]/10 pb-1.5">
                                <span className="font-bold text-[#1E5336]">
                                  Match #{bm.matchNumber} · {bm.round === '3rdPlace' ? '3rd Place Match' : bm.round}
                                </span>
                                <span className="text-[10px] font-bold uppercase text-[#6B756B]">
                                  {isR1 ? 'Round 1 Slot Assignment' : 'Progression Flow'}
                                </span>
                              </div>

                              <div className="space-y-2">
                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-[#6B756B] mb-0.5">Home Side</label>
                                  {isR1 ? (
                                    <select
                                      value={bm.homeSourceRef || ''}
                                      onChange={(e) => handleBuilderSlotChange(bm.id, 'home', e.target.value)}
                                      className="w-full border border-[#222222]/20 p-1.5 bg-[#FDFBF7] font-semibold rounded"
                                    >
                                      <option value="">-- Select Qualified Slot --</option>
                                      {builderSlots.map((s) => (
                                        <option key={s.slotCode} value={s.slotCode}>
                                          {s.slotCode} — {s.pairLabel}
                                        </option>
                                      ))}
                                      <option value="BYE">BYE (Auto-Advance Away)</option>
                                    </select>
                                  ) : (
                                    <select
                                      value={bm.homeSourceRef || ''}
                                      onChange={(e) => handleBuilderParentFeedChange(bm.id, 'home', e.target.value)}
                                      className="w-full border border-[#222222]/20 p-1.5 bg-[#FDFBF7] font-semibold rounded"
                                    >
                                      <option value="">-- Select Source Match --</option>
                                      {priorMatches.map((pm) => (
                                        <option key={pm.id} value={pm.id}>
                                          {bm.round === '3rdPlace' ? 'Loser' : 'Winner'} Match #{pm.matchNumber} ({pm.round})
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>

                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-[#6B756B] mb-0.5">Away Side</label>
                                  {isR1 ? (
                                    <select
                                      value={bm.awaySourceRef || ''}
                                      onChange={(e) => handleBuilderSlotChange(bm.id, 'away', e.target.value)}
                                      className="w-full border border-[#222222]/20 p-1.5 bg-[#FDFBF7] font-semibold rounded"
                                    >
                                      <option value="">-- Select Qualified Slot --</option>
                                      {builderSlots.map((s) => (
                                        <option key={s.slotCode} value={s.slotCode}>
                                          {s.slotCode} — {s.pairLabel}
                                        </option>
                                      ))}
                                      <option value="BYE">BYE (Auto-Advance Home)</option>
                                    </select>
                                  ) : (
                                    <select
                                      value={bm.awaySourceRef || ''}
                                      onChange={(e) => handleBuilderParentFeedChange(bm.id, 'away', e.target.value)}
                                      className="w-full border border-[#222222]/20 p-1.5 bg-[#FDFBF7] font-semibold rounded"
                                    >
                                      <option value="">-- Select Source Match --</option>
                                      {priorMatches.map((pm) => (
                                        <option key={pm.id} value={pm.id}>
                                          {bm.round === '3rdPlace' ? 'Loser' : 'Winner'} Match #{pm.matchNumber} ({pm.round})
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#222222]/10">
                        <button
                          type="button"
                          onClick={() => {
                            setBuilderMatches([])
                            setBuilderSlots([])
                          }}
                          className="border border-[#222222]/20 px-4 py-2 text-xs font-bold uppercase text-[#6B756B]"
                        >
                          Discard Draft
                        </button>
                        <button
                          type="button"
                          disabled={!builderValidation.valid || busyAction !== null}
                          onClick={handleSaveCustomKnockoutBracket}
                          className="bg-[#1E5336] text-white px-5 py-2.5 text-xs font-bold uppercase tracking-wider hover:bg-[#153b26] disabled:opacity-50"
                        >
                          Confirm &amp; Publish Knockout Bracket
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222222]/10 pb-4">
                <div>
                  <h2 className="font-serif text-2xl text-[#1E5336]">
                    Knockout Stage &amp; Championship ({selectedDivisionKey})
                  </h2>
                  <p className="text-xs text-[#6B756B]">
                    Confirm Semifinal scores to automatically populate the Championship Final. Confirming the Final score automatically declares the Tournament Champion.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    disabled={divisionBoxes.length === 0 || busyAction !== null}
                    onClick={() => handleGenerateKnockoutRound(true)}
                    className="bg-[#1E5336] text-white px-4 py-2 text-xs font-bold uppercase tracking-wider hover:bg-[#153b26] disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Trophy size={14} className="text-[#E1A728]" /> Generate Knockout From Selected Qualifiers
                  </button>
                  {divisionBoxes.length === 0 && (
                    <button
                      onClick={() => generateBracketFromPairs(currentTournament.id)}
                      className="border border-[#1E5336] text-[#1E5336] px-3 py-2 text-xs font-bold uppercase hover:bg-[#1E5336] hover:text-white"
                    >
                      Direct Elimination Bracket
                    </button>
                  )}
                </div>
              </div>

              {divisionKnockoutMatches.length === 0 ? (
                <div className="py-12 text-center text-[#6B756B] space-y-3">
                  <Swords size={36} className="mx-auto text-[#E1A728]" />
                  <div>
                    <p className="text-sm font-bold text-[#1E5336]">No Knockout Matches Generated Yet</p>
                    <p className="text-xs mt-1">
                      {divisionBoxes.length > 0
                        ? 'Select a preset in the Bracket Builder above (e.g. Cross-Group Preset) or click Generate Knockout From Selected Qualifiers.'
                        : 'Organize pairs into Bracket Boxes first or click Direct Elimination Bracket.'}
                    </p>
                  </div>
                  {divisionBoxes.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleLoadBracketBuilder('cross-group')}
                        className="border border-[#1E5336] bg-white text-[#1E5336] px-4 py-2 text-xs font-bold uppercase hover:bg-[#1E5336] hover:text-white"
                      >
                        Open Cross-Group Bracket Builder
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => handleGenerateKnockoutRound(true)}
                        className="bg-[#1E5336] text-white px-4 py-2 text-xs font-bold uppercase hover:bg-[#153b26] disabled:opacity-50"
                      >
                        Auto-Generate Knockout Bracket
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Visual Knockout Bracket Tree */}
                  <div className="overflow-x-auto pb-2">
                    <div className="flex gap-5 min-w-max items-stretch">
                      {knockoutRoundsInOrder.map((round) => {
                        const roundMatches = divisionKnockoutMatches
                          .filter((m) => m.round === round)
                          .sort((a, b) => a.matchNumber - b.matchNumber)
                        const roundHeading =
                          round === 'R32'
                            ? 'Round of 32'
                            : round === 'R16'
                            ? 'Round of 16'
                            : round === 'QF'
                            ? 'Quarterfinals'
                            : round === 'SF'
                            ? 'Semifinals'
                            : round === '3rdPlace'
                            ? '3rd Place Match'
                            : 'Championship Final'
                        const isFinalRound = round === 'Final'
                        const isThirdRound = round === '3rdPlace'

                        return (
                          <div key={round} className="w-80 shrink-0 flex flex-col">
                            <div
                              className={`mb-3 px-3.5 py-2 rounded-t border-b-2 text-center text-xs font-extrabold uppercase tracking-[0.14em] flex items-center justify-center gap-1.5 ${
                                isFinalRound
                                  ? 'bg-[#E1A728] text-[#111827] border-[#b8850f]'
                                  : isThirdRound
                                  ? 'bg-amber-100 text-amber-900 border-amber-400'
                                  : 'bg-[#1E5336] text-white border-[#153b26]'
                              }`}
                            >
                              {isFinalRound && <Trophy size={13} />}
                              <span>{roundHeading}</span>
                              <span className="opacity-75 text-[10px]">({roundMatches.length})</span>
                            </div>

                            <div className="flex-1 flex flex-col justify-around gap-3.5">
                              {roundMatches.map((m) => {
                                const homeSlotCode = m.homeSourceType === 'SLOT' ? m.homeSourceRef : undefined
                                const awaySlotCode = m.awaySourceType === 'SLOT' ? m.awaySourceRef : undefined
                                const resolveFeedLabel = (srcType?: BracketMatch['homeSourceType'], srcRef?: string) => {
                                  if (!srcRef) return 'TBD'
                                  const refMatch = divisionKnockoutMatches.find((km) => km.id === srcRef)
                                  const matchTag = refMatch ? `Match #${refMatch.matchNumber} (${refMatch.round})` : srcRef
                                  if (srcType === 'WINNER_OF') return `Winner ${matchTag}`
                                  if (srcType === 'LOSER_OF') return `Loser ${matchTag}`
                                  return srcRef
                                }
                                const homeLabel =
                                  m.team1 && m.team1 !== 'TBD'
                                    ? m.team1
                                    : m.homeSourceType === 'WINNER_OF' || m.homeSourceType === 'LOSER_OF'
                                    ? resolveFeedLabel(m.homeSourceType, m.homeSourceRef)
                                    : m.homeSourceType === 'BYE'
                                    ? 'BYE'
                                    : homeSlotCode || 'TBD'
                                const awayLabel =
                                  m.team2 && m.team2 !== 'TBD'
                                    ? m.team2
                                    : m.awaySourceType === 'WINNER_OF' || m.awaySourceType === 'LOSER_OF'
                                    ? resolveFeedLabel(m.awaySourceType, m.awaySourceRef)
                                    : m.awaySourceType === 'BYE'
                                    ? 'BYE'
                                    : awaySlotCode || 'TBD'

                                return (
                                  <div
                                    key={`tree-${m.id}`}
                                    className={`rounded-lg border-2 bg-white shadow-xs overflow-hidden ${
                                      isFinalRound
                                        ? 'border-[#E1A728]'
                                        : isThirdRound
                                        ? 'border-amber-300'
                                        : 'border-[#1E5336]/25'
                                    }`}
                                  >
                                    <div className="bg-[#F3F0EC] px-3 py-1.5 flex items-center justify-between border-b border-[#222222]/10 text-[10px]">
                                      <span className="font-mono font-bold text-[#1E5336]">
                                        Match #{m.matchNumber} · {m.court || 'Before'}
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded font-bold uppercase text-[9px] ${
                                          m.status === 'completed'
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : m.status === 'bye'
                                            ? 'bg-stone-200 text-stone-700'
                                            : 'bg-amber-100 text-amber-800'
                                        }`}
                                      >
                                        {m.status}
                                      </span>
                                    </div>

                                    <div className="divide-y divide-[#222222]/10 text-xs">
                                      <div
                                        className={`px-3 py-2 flex items-center justify-between gap-2 ${
                                          m.winner && m.winner === m.team1 ? 'bg-emerald-50/80 font-bold text-[#1E5336]' : ''
                                        }`}
                                      >
                                        <div className="min-w-0 flex items-center gap-1.5">
                                          {homeSlotCode && (
                                            <span className="shrink-0 font-mono text-[9px] font-bold bg-[#1E5336]/10 text-[#1E5336] px-1.5 py-0.5 rounded">
                                              {homeSlotCode}
                                            </span>
                                          )}
                                          <span className="truncate">{homeLabel}</span>
                                        </div>
                                        <span className="font-mono font-bold text-sm text-[#1E5336] shrink-0">
                                          {m.score1 !== undefined ? m.score1 : '–'}
                                        </span>
                                      </div>

                                      <div
                                        className={`px-3 py-2 flex items-center justify-between gap-2 ${
                                          m.winner && m.winner === m.team2 ? 'bg-emerald-50/80 font-bold text-[#1E5336]' : ''
                                        }`}
                                      >
                                        <div className="min-w-0 flex items-center gap-1.5">
                                          {awaySlotCode && (
                                            <span className="shrink-0 font-mono text-[9px] font-bold bg-[#1E5336]/10 text-[#1E5336] px-1.5 py-0.5 rounded">
                                              {awaySlotCode}
                                            </span>
                                          )}
                                          <span className="truncate">{awayLabel}</span>
                                        </div>
                                        <span className="font-mono font-bold text-sm text-[#1E5336] shrink-0">
                                          {m.score2 !== undefined ? m.score2 : '–'}
                                        </span>
                                      </div>
                                    </div>

                                    {m.setScores && m.setScores.length > 0 && (
                                      <div className="bg-[#FDFBF7] px-3 py-1 border-t border-[#222222]/10 text-[10px] font-mono text-[#6B756B]">
                                        Sets: {m.setScores.map((s) => `${s.score1}-${s.score2}`).join(' · ')}
                                      </div>
                                    )}

                                    {m.status !== 'bye' && (
                                      <div className="bg-[#FDFBF7] px-3 py-1.5 border-t border-[#222222]/10 flex items-center justify-end gap-1.5">
                                        <button
                                          onClick={() => {
                                            setCustomizingMatch(m)
                                            setMatchTeam1(m.team1)
                                            setMatchTeam2(m.team2)
                                            setMatchTeam1P1(m.team1Players?.[0] || '')
                                            setMatchTeam1P2(m.team1Players?.[1] || '')
                                            setMatchTeam2P1(m.team2Players?.[0] || '')
                                            setMatchTeam2P2(m.team2Players?.[1] || '')
                                          }}
                                          className="border border-[#1E5336]/40 text-[#1E5336] px-2 py-0.5 text-[10px] font-bold uppercase rounded hover:bg-[#1E5336] hover:text-white"
                                        >
                                          Edit Names
                                        </button>
                                        <button
                                          onClick={() => handleOpenScoreModal(m)}
                                          className="bg-[#1E5336] text-white px-2.5 py-0.5 text-[10px] font-bold uppercase rounded hover:bg-[#153b26]"
                                        >
                                          {m.status === 'completed' ? 'Edit Score' : 'Enter Score'}
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* Detailed Knockout Match Schedule & Management Table */}
                  <div className="overflow-x-auto bg-white border border-[#222222]/10">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#222222]/10 bg-[#F3F0EC] text-[#6B756B] uppercase font-bold tracking-wider">
                        <tr>
                          <th className="p-3">Match #</th>
                          <th className="p-3">Round</th>
                          <th className="p-3">Pair 1 vs Pair 2</th>
                          <th className="p-3 text-center">Score</th>
                          <th className="p-3">Court / Time</th>
                          <th className="p-3">Status</th>
                          <th className="p-3 text-right">Admin Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#222222]/10">
                        {divisionKnockoutMatches.map((m) => (
                          <tr key={m.id} className="hover:bg-amber-50/30">
                            <td className="p-3 font-mono font-bold text-[#1E5336]">Match #{m.matchNumber}</td>
                            <td className="p-3 font-bold text-[#222222]">{m.round}</td>
                            <td className="p-3">
                              <div className="space-y-1">
                                <div className={`flex items-center gap-2 ${m.winner === m.team1 ? 'font-bold text-[#1E5336]' : ''}`}>
                                  <span>{m.team1}</span>
                                  {m.winner === m.team1 && <span className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 rounded">Winner ✓</span>}
                                </div>
                                <div className="text-[10px] text-gray-400">vs</div>
                                <div className={`flex items-center gap-2 ${m.winner === m.team2 ? 'font-bold text-[#1E5336]' : ''}`}>
                                  <span>{m.team2}</span>
                                  {m.winner === m.team2 && <span className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 rounded">Winner ✓</span>}
                                </div>
                              </div>
                            </td>
                            <td className="p-3 text-center font-mono font-bold text-sm text-[#1E5336]">
                              {m.score1 !== undefined ? `${m.score1} – ${m.score2}` : '—'}
                            </td>
                            <td className="p-3 text-[#6B756B]">
                              <span className="font-bold text-[#222222] block">{m.court || 'Before'}</span>
                              {m.date} · {m.time}
                            </td>
                            <td className="p-3">
                              <span
                                className={`px-2 py-0.5 text-[9px] font-bold uppercase rounded ${
                                  m.status === 'completed'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : m.status === 'bye'
                                    ? 'bg-stone-200 text-stone-700'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {m.status}
                              </span>
                            </td>
                            <td className="p-3 text-right space-x-1.5">
                              {m.status !== 'bye' && (
                                <>
                                  <button
                                    onClick={() => {
                                      setCustomizingMatch(m)
                                      setMatchTeam1(m.team1)
                                      setMatchTeam2(m.team2)
                                      setMatchTeam1P1(m.team1Players?.[0] || '')
                                      setMatchTeam1P2(m.team1Players?.[1] || '')
                                      setMatchTeam2P1(m.team2Players?.[0] || '')
                                      setMatchTeam2P2(m.team2Players?.[1] || '')
                                    }}
                                    className="border border-[#1E5336] text-[#1E5336] px-2 py-1 text-[10px] font-bold uppercase hover:bg-[#1E5336] hover:text-white"
                                  >
                                    Edit Names
                                  </button>
                                  <button
                                    onClick={() => handleOpenScoreModal(m)}
                                    className="bg-[#1E5336] text-white px-2.5 py-1 text-[10px] font-bold uppercase hover:bg-[#153b26]"
                                  >
                                    {m.status === 'completed' ? 'Edit Score' : 'Enter Score'}
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════ */}
        {/* TAB 6: SCORING RULES & AUDIT LOGS                                   */}
        {/* ════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'rules' && currentTournament && (
          <div className="grid gap-6 lg:grid-cols-2">
            <form onSubmit={handleSaveScoringRules} className="border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm space-y-4 text-xs">
              <h2 className="font-serif text-2xl text-[#1E5336] border-b border-[#222222]/10 pb-3">
                Scoring & Qualification Rules
              </h2>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Points to Win Match</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={rulesPointsToWin}
                    onChange={(e) => setRulesPointsToWin(Number(e.target.value) || 11)}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Qualifiers Per Bracket Box</label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={rulesQualifiers}
                    onChange={(e) => setRulesQualifiers(Number(e.target.value) || 2)}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Default Max Pairs Per Box</label>
                  <input
                    type="number"
                    min={2}
                    max={16}
                    value={rulesMaxPairs}
                    onChange={(e) => setRulesMaxPairs(Number(e.target.value) || 4)}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Match Format</label>
                  <select
                    value={rulesBestOf}
                    onChange={(e) => setRulesBestOf(Number(e.target.value) === 3 ? 3 : 1)}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white font-bold"
                  >
                    <option value={1}>Best of 1 (Single Game)</option>
                    <option value={3}>Best of 3 Sets</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rulesWinByTwo}
                    onChange={(e) => setRulesWinByTwo(e.target.checked)}
                    className="h-4 w-4 accent-[#1E5336]"
                  />
                  <span className="font-bold">Require Win by 2 Points</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rulesAllowTies}
                    onChange={(e) => setRulesAllowTies(e.target.checked)}
                    className="h-4 w-4 accent-[#1E5336]"
                  />
                  <span className="font-bold">Allow Tied Scores</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rulesIncludeThirdPlace}
                    onChange={(e) => setRulesIncludeThirdPlace(e.target.checked)}
                    className="h-4 w-4 accent-[#1E5336]"
                  />
                  <span className="font-bold">Include 3rd Place Match (Semifinal Losers)</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={busyAction !== null}
                className="bg-[#1E5336] text-white px-5 py-2.5 font-bold uppercase tracking-wider hover:bg-[#153b26]"
              >
                Save Rules to Supabase
              </button>
            </form>

            <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
                <h2 className="font-serif text-2xl text-[#1E5336] flex items-center gap-2">
                  <History size={20} /> Admin Audit Trail
                </h2>
                <span className="text-[10px] font-bold uppercase text-[#6B756B]">
                  {(currentTournament.auditLogs || []).length} Events
                </span>
              </div>
              <div className="max-h-96 overflow-y-auto space-y-2 pr-1 text-xs">
                {(currentTournament.auditLogs || []).length === 0 ? (
                  <p className="text-[#6B756B] italic py-8 text-center">No admin operations logged yet for this tournament.</p>
                ) : (
                  (currentTournament.auditLogs || []).map((log) => (
                    <div key={log.id} className="border border-[#222222]/10 bg-white p-3 rounded">
                      <div className="flex items-center justify-between text-[10px] text-[#6B756B] mb-1">
                        <span className="font-bold uppercase text-[#1E5336]">{log.action}</span>
                        <span>{log.actorUsername} · {new Date(log.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="text-[#222222]">{log.details}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════════ */}
        {/* CREATE TOURNAMENT TAB                                               */}
        {/* ════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'create' && (
          <div className="max-w-2xl border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-sm mx-auto">
            <h2 className="font-serif text-2xl text-[#1E5336] border-b border-[#222222]/10 pb-3 mb-4">
              Create New Tournament
            </h2>

            <form onSubmit={handleCreateTournament} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Tournament Title *</label>
                <input
                  type="text"
                  required
                  value={newTournName}
                  onChange={(e) => setNewTournName(e.target.value)}
                  placeholder="e.g. ROL-EMS Open Championship 2026"
                  className="w-full border border-[#222222]/20 p-2.5 bg-white text-[#222222] outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Category / Skill Level *</label>
                  <select
                    value={newTournType}
                    onChange={(e) => setNewTournType(e.target.value)}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white font-semibold"
                  >
                    <optgroup label="9 Single Tournament Levels (Pick Exactly One)">
                      {SINGLE_TOURNAMENT_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>{lvl}</option>
                      ))}
                    </optgroup>
                    <optgroup label="Legacy Skill Categories">
                      {TOURNAMENT_SKILL_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </optgroup>
                  </select>
                  <p className="mt-1 text-[10px] text-[#6B756B]">
                    Creates only this one selected level. Create separate tournaments for other levels.
                  </p>
                </div>

                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Bracket / Level Mode</label>
                  <select
                    value={newTournDivisionMode}
                    onChange={(e) => setNewTournDivisionMode(e.target.value as any)}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white font-semibold"
                  >
                    <option value="manual">Single Selected Level (Recommended)</option>
                    <option value="roulette">Split Low / High via Roulette (Base Categories Only)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Play To (Pts)</label>
                  <input
                    type="number"
                    min={1}
                    value={newTournPointsToWin}
                    onChange={(e) => setNewTournPointsToWin(Number(e.target.value) || 11)}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Max Pairs / Box</label>
                  <input
                    type="number"
                    min={2}
                    value={newTournMaxPairsPerBox}
                    onChange={(e) => setNewTournMaxPairsPerBox(Number(e.target.value) || 4)}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Qualifiers / Box</label>
                  <input
                    type="number"
                    min={1}
                    value={newTournQualifiers}
                    onChange={(e) => setNewTournQualifiers(Number(e.target.value) || 2)}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white font-bold"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newTournWinByTwo}
                      onChange={(e) => setNewTournWinByTwo(e.target.checked)}
                      className="h-4 w-4 accent-[#1E5336]"
                    />
                    <span className="font-bold">Win by 2</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Date</label>
                  <input
                    type="date"
                    value={newTournDate}
                    onChange={(e) => setNewTournDate(e.target.value)}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Entry Fee (₱)</label>
                  <input
                    type="number"
                    value={newTournFee}
                    onChange={(e) => setNewTournFee(Number(e.target.value))}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Format</label>
                  <select
                    value={newTournFormat}
                    onChange={(e) => setNewTournFormat(e.target.value as TournamentFormat)}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white"
                  >
                    <option value="pairing">Pairing (Fixed Doubles)</option>
                    <option value="team-event">Club Team Event</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Location</label>
                <input
                  type="text"
                  value={newTournLocation}
                  onChange={(e) => setNewTournLocation(e.target.value)}
                  className="w-full border border-[#222222]/20 p-2.5 bg-white"
                />
              </div>

              <div className="pt-4 border-t border-[#222222]/10 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('pairs')}
                  className="border border-[#222222]/20 px-4 py-2.5 font-bold uppercase text-[#6B756B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="bg-[#1E5336] text-[#FDFBF7] px-6 py-2.5 font-bold uppercase tracking-wider hover:bg-[#153b26]"
                >
                  Create & Launch Tournament
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* ADD FIXED PAIR MODAL */}
      {isAddPairModalOpen && currentTournament && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-2xl rounded-xl">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3 mb-4">
              <h3 className="font-serif text-2xl text-[#1E5336]">Register Fixed Pair</h3>
              <button onClick={() => setIsAddPairModalOpen(false)} className="font-bold text-gray-500">✕</button>
            </div>

            <datalist id="existing-players-datalist">
              {existingPlayerNames.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>

            <form onSubmit={handleAddPair} className="space-y-4 text-xs">
              {pairFormError && (
                <div className="rounded-lg border border-rose-300 bg-rose-50 p-2.5 text-xs text-rose-800 font-medium flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0 text-rose-600" />
                  <span>{pairFormError}</span>
                </div>
              )}

              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Player 1 Name *</label>
                <input
                  type="text"
                  required
                  list="existing-players-datalist"
                  value={player1}
                  onChange={(e) => {
                    setPlayer1(e.target.value)
                    setPairFormError('')
                  }}
                  placeholder="e.g. Maria Santos"
                  className="w-full border border-[#222222]/20 p-2.5 bg-white outline-none rounded"
                />
              </div>

              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Player 2 Name *</label>
                <input
                  type="text"
                  required
                  list="existing-players-datalist"
                  value={player2}
                  onChange={(e) => {
                    setPlayer2(e.target.value)
                    setPairFormError('')
                  }}
                  placeholder="e.g. Juan Rivera"
                  className="w-full border border-[#222222]/20 p-2.5 bg-white outline-none rounded"
                />
              </div>

              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Pair / Team Name (Optional)</label>
                <input
                  type="text"
                  value={pairName}
                  onChange={(e) => setPairName(e.target.value)}
                  placeholder="Defaults to Player 1 & Player 2"
                  className="w-full border border-[#222222]/20 p-2.5 bg-white outline-none rounded"
                />
              </div>

              {!isLegacyMultiLevel ? (
                <div className="rounded border border-[#1E5336]/20 bg-[#F3F0EC] p-3">
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">
                    Assigned Tournament Level
                  </label>
                  <p className="font-bold text-[#1E5336] text-xs">{canonicalTournamentLevel}</p>
                  <p className="text-[10px] text-[#6B756B] mt-0.5">
                    Locked to this tournament&apos;s level so pairs from other levels cannot participate.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold uppercase text-[#6B756B] mb-1">Category *</label>
                    <select
                      value={pairCategory}
                      onChange={(e) => setPairCategory(e.target.value as TournamentMainCategory)}
                      className="w-full border border-[#222222]/20 p-2.5 bg-white font-semibold rounded"
                    >
                      {TOURNAMENT_MAIN_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-[#6B756B] mb-1">Division Assignment</label>
                    <select
                      value={pairDivision}
                      onChange={(e) => setPairDivision(e.target.value as any)}
                      className="w-full border border-[#222222]/20 p-2.5 bg-white font-semibold rounded"
                    >
                      <option value="roulette">Pending Roulette (Random)</option>
                      <option value="Low">Low {pairCategory} (Manual Lock)</option>
                      <option value="High">High {pairCategory} (Manual Lock)</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-[#222222]/10 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddPairModalOpen(false)}
                  className="border border-[#222222]/20 px-4 py-2 font-bold uppercase text-[#6B756B] rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPair}
                  className="bg-[#1E5336] text-white px-5 py-2 font-bold uppercase tracking-wider hover:bg-[#153b26] rounded"
                >
                  {isSavingPair ? 'Saving...' : 'Register Fixed Pair'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT FIXED PAIR MODAL */}
      {editingPair && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3 mb-4">
              <h3 className="font-serif text-2xl text-[#1E5336]">Edit Fixed Pair</h3>
              <button onClick={() => setEditingPair(null)} className="font-bold text-gray-500">✕</button>
            </div>

            <form onSubmit={handleSavePairEdit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Pair Display Name (Optional)</label>
                <input
                  type="text"
                  value={editPairName}
                  onChange={(e) => setEditPairName(e.target.value)}
                  className="w-full border border-[#222222]/20 p-2.5 bg-white font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Player 1 *</label>
                  <input
                    type="text"
                    required
                    value={editPlayer1}
                    onChange={(e) => setEditPlayer1(e.target.value)}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Player 2 *</label>
                  <input
                    type="text"
                    required
                    value={editPlayer2}
                    onChange={(e) => setEditPlayer2(e.target.value)}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Category</label>
                  <select
                    value={editPairCategory}
                    onChange={(e) => setEditPairCategory(e.target.value as TournamentMainCategory)}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white font-semibold"
                  >
                    {TOURNAMENT_MAIN_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Division</label>
                  <select
                    value={editPairDivision}
                    onChange={(e) => setEditPairDivision(e.target.value as any)}
                    className="w-full border border-[#222222]/20 p-2.5 bg-white font-semibold"
                  >
                    <option value="roulette">Pending Roulette</option>
                    <option value="Low">Low {editPairCategory} (Manual)</option>
                    <option value="High">High {editPairCategory} (Manual)</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-[#222222]/10 flex justify-end gap-2">
                <button type="button" onClick={() => setEditingPair(null)} className="border px-4 py-2 font-bold uppercase text-[#6B756B]">
                  Cancel
                </button>
                <button type="submit" className="bg-[#1E5336] text-white px-5 py-2 font-bold uppercase">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SCORE ENTRY & CONFIRMATION MODAL */}
      {scoringMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3 mb-4">
              <h3 className="font-serif text-2xl text-[#1E5336]">
                {scoringMatch.bracketLabel ? `Bracket ${scoringMatch.bracketLabel} · ` : ''}Match #{scoringMatch.matchNumber} Score
              </h3>
              <button onClick={() => setScoringMatch(null)} className="font-bold text-gray-500">✕</button>
            </div>

            <form onSubmit={handleSubmitMatchScore} className="space-y-4 text-xs">
              <div className="bg-[#F3F0EC] p-3 rounded font-bold text-center text-[#1E5336]">
                {scoringMatch.team1} vs {scoringMatch.team2}
              </div>

              <p className="text-[11px] text-[#6B756B] text-center">
                Rule: {rules.bestOf === 3 ? 'Best of 3 Sets · ' : ''}First to <strong>{rules.pointsToWin}</strong> · {rules.winByTwo ? 'Win by 2 required' : 'Standard cap'} · {rules.allowTies ? 'Ties allowed' : 'No ties'}
              </p>

              {scoreError && (
                <div className="rounded border border-rose-300 bg-rose-50 p-2.5 text-rose-800 font-semibold flex items-center gap-2">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>{scoreError}</span>
                </div>
              )}

              {rules.bestOf === 3 ? (
                <div className="space-y-2">
                  {setScoresInput.map((st, idx) => (
                    <div key={idx} className="grid grid-cols-3 items-center gap-2 bg-white border border-[#222222]/15 p-2 rounded">
                      <span className="font-bold text-[#1E5336]">Set {idx + 1}</span>
                      <input
                        type="number"
                        min={0}
                        value={st.score1}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value))
                          setSetScoresInput((prev) => prev.map((x, i) => (i === idx ? { ...x, score1: val } : x)))
                          setRequireScoreConfirm(false)
                          setScoreError('')
                        }}
                        className="border border-[#222222]/20 p-1.5 font-mono font-bold text-center"
                      />
                      <input
                        type="number"
                        min={0}
                        value={st.score2}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value))
                          setSetScoresInput((prev) => prev.map((x, i) => (i === idx ? { ...x, score2: val } : x)))
                          setRequireScoreConfirm(false)
                          setScoreError('')
                        }}
                        className="border border-[#222222]/20 p-1.5 font-mono font-bold text-center"
                      />
                    </div>
                  ))}
                  <div className="flex justify-between pt-1">
                    {setScoresInput.length < 3 ? (
                      <button
                        type="button"
                        onClick={() => setSetScoresInput((p) => [...p, { score1: 11, score2: 7 }])}
                        className="text-[10px] font-bold uppercase text-[#1E5336] underline"
                      >
                        + Add Deciding Set 3
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSetScoresInput((p) => p.slice(0, 2))}
                        className="text-[10px] font-bold uppercase text-rose-600 underline"
                      >
                        Remove Set 3
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold uppercase text-[#6B756B] mb-1 truncate">{scoringMatch.team1}</label>
                    <input
                      type="number"
                      min={0}
                      value={score1}
                      onChange={(e) => {
                        setScore1(Math.max(0, Number(e.target.value)))
                        setRequireScoreConfirm(false)
                        setScoreError('')
                      }}
                      className="w-full border border-[#222222]/20 p-3 bg-white font-mono text-xl font-bold text-center"
                    />
                  </div>
                  <div>
                    <label className="block font-bold uppercase text-[#6B756B] mb-1 truncate">{scoringMatch.team2}</label>
                    <input
                      type="number"
                      min={0}
                      value={score2}
                      onChange={(e) => {
                        setScore2(Math.max(0, Number(e.target.value)))
                        setRequireScoreConfirm(false)
                        setScoreError('')
                      }}
                      className="w-full border border-[#222222]/20 p-3 bg-white font-mono text-xl font-bold text-center"
                    />
                  </div>
                </div>
              )}

              {requireScoreConfirm && (
                <div className="rounded border border-amber-300 bg-amber-50 p-3 text-amber-900 font-semibold">
                  Confirm Match Result for <strong>{scoringMatch.team1}</strong> vs <strong>{scoringMatch.team2}</strong>. Standings &amp; next-round progression will recalculate immediately.
                </div>
              )}

              <div className="pt-4 border-t border-[#222222]/10 flex justify-end gap-2">
                <button type="button" onClick={() => setScoringMatch(null)} className="border px-4 py-2 font-bold uppercase text-[#6B756B]">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="bg-[#1E5336] text-white px-5 py-2 font-bold uppercase tracking-wider hover:bg-[#153b26]"
                >
                  {requireScoreConfirm ? 'Confirm & Save Official Score' : 'Validate Score'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SCHEDULE MODAL */}
      {schedulingMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3 mb-4">
              <h3 className="font-serif text-2xl text-[#1E5336]">Schedule Match #{schedulingMatch.matchNumber}</h3>
              <button onClick={() => setSchedulingMatch(null)} className="font-bold text-gray-500">✕</button>
            </div>
            <form onSubmit={handleSaveSchedule} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Court</label>
                <select value={scheduleCourt} onChange={(e) => setScheduleCourt(e.target.value)} className="w-full border p-2.5 bg-white">
                  <option value="Before">Before</option>
                  <option value="Patience">Patience</option>
                  <option value="Power">Power</option>
                </select>
              </div>
              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Date</label>
                <input type="date" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} className="w-full border p-2.5 bg-white" />
              </div>
              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Time</label>
                <input type="text" value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} className="w-full border p-2.5 bg-white" />
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button type="button" onClick={() => setSchedulingMatch(null)} className="border px-4 py-2 font-bold uppercase text-[#6B756B]">Cancel</button>
                <button type="submit" className="bg-[#1E5336] text-white px-5 py-2 font-bold uppercase">Save Schedule</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CUSTOMIZE KNOCKOUT MATCH TEAMS MODAL */}
      {customizingMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3 mb-4">
              <h3 className="font-serif text-2xl text-[#1E5336]">Edit Match #{customizingMatch.matchNumber} Names</h3>
              <button onClick={() => setCustomizingMatch(null)} className="font-bold text-gray-500">✕</button>
            </div>
            <form onSubmit={handleSaveCustomizedMatch} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Pair 1 Display Name</label>
                <input type="text" value={matchTeam1} onChange={(e) => setMatchTeam1(e.target.value)} className="w-full border p-2 bg-white font-bold" />
              </div>
              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Pair 2 Display Name</label>
                <input type="text" value={matchTeam2} onChange={(e) => setMatchTeam2(e.target.value)} className="w-full border p-2 bg-white font-bold" />
              </div>
              <div className="pt-3 border-t flex justify-end gap-2">
                <button type="button" onClick={() => setCustomizingMatch(null)} className="border px-4 py-2 font-bold uppercase text-[#6B756B]">Cancel</button>
                <button type="submit" className="bg-[#1E5336] text-white px-5 py-2 font-bold uppercase">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT TOURNAMENT MODAL */}
      {isEditTournModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3 mb-4">
              <h3 className="font-serif text-2xl text-[#1E5336]">Edit Tournament Details</h3>
              <button onClick={() => setIsEditTournModalOpen(false)} className="font-bold text-gray-500">✕</button>
            </div>
            <form onSubmit={handleSaveTournamentEdit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Tournament Name</label>
                <input type="text" value={editTournName} onChange={(e) => setEditTournName(e.target.value)} className="w-full border p-2.5 bg-white font-bold" required />
              </div>
              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Category / Skill Level</label>
                <select
                  value={editTournType}
                  onChange={(e) => setEditTournType(e.target.value)}
                  className="w-full border p-2.5 bg-white font-semibold"
                >
                  <optgroup label="Single Tournament Levels">
                    {SINGLE_TOURNAMENT_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>{lvl}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Legacy Categories">
                    {TOURNAMENT_SKILL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </optgroup>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Date</label>
                  <input type="date" value={editTournDate} onChange={(e) => setEditTournDate(e.target.value)} className="w-full border p-2.5 bg-white" required />
                </div>
                <div>
                  <label className="block font-bold uppercase text-[#6B756B] mb-1">Status</label>
                  <select value={editTournStatus} onChange={(e) => setEditTournStatus(e.target.value as any)} className="w-full border p-2.5 bg-white font-semibold">
                    <option value="upcoming">Upcoming</option>
                    <option value="registration-open">Registration Open</option>
                    <option value="in-progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="editTournPub"
                  checked={editTournPublished}
                  onChange={(e) => setEditTournPublished(e.target.checked)}
                  className="h-4 w-4 accent-[#1E5336]"
                />
                <label htmlFor="editTournPub" className="font-bold text-[#1E5336]">Publish to Public User Portal</label>
              </div>
              <div className="pt-4 border-t flex justify-end gap-2">
                <button type="button" onClick={() => setIsEditTournModalOpen(false)} className="border px-4 py-2 font-bold uppercase text-[#6B756B]">Cancel</button>
                <button type="submit" className="bg-[#1E5336] text-white px-5 py-2 font-bold uppercase">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRMATION DIALOG */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-2xl space-y-4">
            <h3 className="font-serif text-xl text-[#1E5336] font-bold">{confirmDialog.title}</h3>
            <p className="text-xs text-[#6B756B] leading-relaxed">{confirmDialog.message}</p>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#222222]/10">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="border border-[#222222]/20 px-4 py-2 text-xs font-bold uppercase text-[#6B756B]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDialog.onConfirm}
                className={`px-4 py-2 text-xs font-bold uppercase text-white ${
                  confirmDialog.destructive ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[#1E5336] hover:bg-[#153b26]'
                }`}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
