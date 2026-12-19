'use client'

import React, { createContext, useContext, useState, useEffect, useRef } from 'react'
import {
  SportType,
  Paddle,
  PaddleRental,
  PaddleStatus,
  OpenPlaySession,
  Tournament,
  TournamentPair,
  TournamentFormat,
  BracketMatch,
  BracketRound,
  Reservation,
  CourtStatus,
  Coach,
  CoachingBooking,
  PlayerProgress,
  ShopItem,
  ShopCategoryItem,
  ShopOrder,
  ShopOrderStatus,
  AIQueuePlayer,
  MiniMatch,
  PlayerStat,
  RouletteSpinResult,
  LiveMatchScore,
  ClubTeam,
  getPairDisplayName,
  initialPaddles,
  initialPaddleRentals,
  openPlaySessions as initialOpenPlaySessions,
  tournaments as initialTournaments,
  bracketMatches as initialBracketMatches,
  reservations as initialReservations,
  initialCoaches,
  initialCoachingBookings,
  initialPlayerProgress,
  initialShopItems,
  initialShopCategories,
  initialAIQueuePlayers,
  initialMiniMatches,
  initialPlayerStats,
  initialRouletteResults,
  initialLiveMatches,
  initialClubTeams,
  QueuePair,
  QueueMatchup,
  QueueSettings,
  QueueSkillLevel,
  OpponentHistoryRecord,
  LeaderboardPlayer,
} from '@/lib/data'
import { DEFAULT_QUEUE_SETTINGS, computeQueueLeaderboard } from '@/lib/queue-engine'

interface PickleballContextType {
  // Queue Pairs, Matchups, History & Dynamic Leaderboard
  queuePairs: QueuePair[]
  queueMatchups: QueueMatchup[]
  opponentHistory: OpponentHistoryRecord[]
  leaderboard: LeaderboardPlayer[]
  shuffleQueuePairs: (playerIds?: string[]) => Promise<{ success: boolean; pairs: QueuePair[]; waitingPlayer: string | null }>
  saveQueuePairs: (pairs: QueuePair[], waitingPlayer?: string) => Promise<{ success: boolean; message: string }>
  shuffleOpponents: (pairs?: QueuePair[]) => Promise<{ success: boolean; matchups: QueueMatchup[]; byePair?: string | null }>
  saveMatchups: (matchups: QueueMatchup[]) => Promise<{ success: boolean; message: string }>
  updateQueueMatchSchedule: (matchId: string, updates: { court?: string; date?: string; time?: string; status?: QueueMatchup['status'] }) => Promise<{ success: boolean; message: string }>
  completeQueueMatch: (matchId: string, scoreA: number, scoreB: number, winnerName?: string, fallbackMatch?: QueueMatchup) => Promise<{ success: boolean; message: string; match?: QueueMatchup }>

  // Paddle Inventory & Rentals
  paddles: Paddle[]
  paddleRentals: PaddleRental[]
  addPaddle: (paddle: Omit<Paddle, 'id'>) => Promise<{ success: boolean; paddle?: Paddle; error?: string }>
  updatePaddle: (id: string, updates: Partial<Paddle>) => Promise<{ success: boolean; paddle?: Paddle; error?: string }>
  deletePaddle: (id: string) => Promise<{ success: boolean; error?: string }>
  rentPaddle: (rental: Omit<PaddleRental, 'id' | 'rentedAt'>) => PaddleRental
  returnPaddleRental: (rentalId: string) => Promise<{ success: boolean; message?: string }>
  updatePaddleRentalStatus: (rentalId: string, status: PaddleRental['status']) => Promise<{ success: boolean }>

  // Open Play Sessions
  openPlaySessions: OpenPlaySession[]
  createOpenPlaySession: (session: {
    court: string
    date: string
    dayOfWeek?: string
    startTime: string
    endTime: string
  }) => OpenPlaySession
  updateOpenPlaySession: (id: string, updates: Partial<OpenPlaySession>) => void
  cancelOpenPlaySession: (id: string) => void
  deleteOpenPlaySession: (id: string) => Promise<boolean>
  toggleRegistration: (sessionId: string) => void
  toggleQueue: (sessionId: string) => void
  joinOpenPlaySession: (
    sessionId: string,
    playerName: string,
    paymentMethod?: 'Pay at Counter' | 'GCash' | 'Maya',
    validIdUrl?: string
  ) => Promise<{ joined: boolean; inQueue: boolean; queuePosition?: number; message: string }>
  leaveOpenPlaySession: (sessionId: string, playerName: string) => void
  removeFromQueue: (sessionId: string, playerName: string) => void

  // AI Open Play Queue & Rotation
  aiQueuePlayers: AIQueuePlayer[]
  generateAIQueue: (sport: SportType) => void
  rotateAIQueue: (sport: SportType) => void
  addPlayerToAIQueue: (
    name: string,
    sport: SportType,
    wins: number,
    losses: number,
    points?: number,
    fixedPartner?: string,
    photo?: string,
    paymentMethod?: 'Pay at Counter' | 'GCash' | 'Maya',
    validIdUrl?: string
  ) => void
  updatePlayerWinsLosses: (playerId: string, wins: number, losses: number) => void
  adjustPlayerWins: (playerId: string, delta: number) => void
  adjustPlayerLosses: (playerId: string, delta: number) => void
  generateRandomPairs: (sport: SportType) => void
  removePlayerFromAIQueue: (playerId: string) => void
  clearAIQueue: () => void
  updateQueuePlayerStatus: (playerId: string, status: 'waiting' | 'in-match' | 'playing' | 'completed' | 'resting') => void
  moveQueuePlayer: (playerId: string, direction: 'up' | 'down') => void
  assignPairToPlayers: (player1Id: string, player2Id: string, pairNumber?: number) => void
  unassignPair: (playerId: string) => void

  // Open Play Mini Matches & Leaderboard
  miniMatches: MiniMatch[]
  playerStats: PlayerStat[]
  createMiniMatch: (match: Omit<MiniMatch, 'id'>) => MiniMatch
  updateMiniMatch: (id: string, updates: Partial<MiniMatch>) => void
  deleteMiniMatch: (id: string) => void
  completeMiniMatch: (matchId: string, score1: number, score2: number) => void
  recordMatchResult: (
    winnerName: string,
    loserName: string,
    score: string,
    sport: SportType
  ) => void

  // Tournaments & Brackets
  tournaments: Tournament[]
  bracketMatches: BracketMatch[]
  createTournament: (tournament: Omit<Tournament, 'id' | 'registeredTeams'>) => Tournament
  updateTournament: (tournamentId: string, updates: Partial<Tournament>) => void
  deleteTournament: (tournamentId: string) => void
  addPairToTournament: (tournamentId: string, player1: string, player2: string, pairName?: string, extraPlayers?: string[]) => TournamentPair
  updatePair: (tournamentId: string, pairId: string, player1: string, player2: string, pairName?: string, seed?: number, extraPlayers?: string[]) => void
  removePairFromTournament: (tournamentId: string, pairId: string) => void
  updateMatchTeams: (matchId: string, team1: string, team2: string, team1Players?: string[], team2Players?: string[]) => void
  updateMatchScore: (matchId: string, score1: number, score2: number, winnerName: string) => void
  updateMatchSchedule: (matchId: string, court: string, date: string, time: string) => void
  generateBracketFromPairs: (tournamentId: string) => void
  declareChampion: (tournamentId: string, pairName: string, players: string[]) => void

  // Club & Registered Teams
  clubTeams: ClubTeam[]
  registerClubTeam: (team: Omit<ClubTeam, 'id' | 'wins' | 'losses' | 'status'>) => ClubTeam

  // Court Reservations & Statuses
  reservations: Reservation[]
  courtOverrides: Record<string, CourtStatus>
  addReservation: (reservation: Omit<Reservation, 'id' | 'bookingId'> & { bookingId?: string }) => Reservation
  updateReservation: (id: string, updates: Partial<Reservation>) => void
  cancelReservation: (id: string) => void
  deleteReservation: (id: string) => void
  updateCourtOverrideStatus: (courtId: string, status: CourtStatus | null) => void

  // Coaching Sessions
  coaches: Coach[]
  coachingBookings: CoachingBooking[]
  playerProgress: PlayerProgress[]
  bookCoachingSession: (booking: Omit<CoachingBooking, 'id' | 'status'> & { status?: CoachingBooking['status'] }) => CoachingBooking
  cancelCoachingBooking: (id: string) => void
  updateCoachingBookingStatus: (id: string, status: 'confirmed' | 'completed' | 'cancelled') => void
  deleteCoachingBooking: (id: string) => Promise<boolean> | void
  addCoach: (coachData: Omit<Coach, 'id'>) => Coach
  updateCoach: (id: string, updates: Partial<Coach>) => void
  deleteCoach: (id: string) => Promise<boolean> | void

  // Rebar Sports Shop
  shopItems: ShopItem[]
  shopCategories: ShopCategoryItem[]
  shopOrders: ShopOrder[]
  buyShopItem: (
    itemId: string,
    qty: number,
    customer?: {
      customerName?: string
      customerPhone?: string
      customerEmail?: string
      notes?: string
      paymentMethod?: string
      variant?: string
    }
  ) => Promise<{ success: boolean; message: string; order?: ShopOrder }>
  shopAction: (
    method: 'POST' | 'PATCH' | 'DELETE',
    payload?: Record<string, any>
  ) => Promise<{ success: boolean; error?: string; [key: string]: any }>

  // Roulette Random Pairing
  rouletteResults: RouletteSpinResult[]
  spinRoulettePairing: (playerA: string, playerB: string, bracketPlacement: string, sport: SportType, courtAssigned: string) => RouletteSpinResult
  deleteRouletteResult: (id: string) => void

  // Live Match & Scoring Links
  liveMatches: LiveMatchScore[]
  updateLiveScore: (matchId: string, team: 1 | 2, delta: number) => void
  switchLiveServer: (matchId: string) => void
  addPointHistory: (matchId: string, team: 1 | 2, text: string) => void

  // Reset / Sync & Engine Actions
  queueSettings: QueueSettings
  queueAction: (payload: Record<string, any>) => Promise<{ success: boolean; error?: string; [key: string]: any }>
  tournamentAction: (payload: Record<string, any>) => Promise<{ success: boolean; error?: string; [key: string]: any }>
  refreshState: () => Promise<void>
  resetToDefault: () => void
  clearAllData: () => Promise<void>
}

const PickleballContext = createContext<PickleballContextType | undefined>(undefined)

const SYNC_CHANNEL = 'rol-ems-pickleball'

export const PickleballProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [paddles, setPaddles] = useState<Paddle[]>([])
  const [paddleRentals, setPaddleRentals] = useState<PaddleRental[]>([])
  const [openPlaySessions, setOpenPlaySessions] = useState<OpenPlaySession[]>([])
  const [tournaments, setTournaments] = useState<Tournament[]>([])
  const [bracketMatches, setBracketMatches] = useState<BracketMatch[]>([])
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [courtOverrides, setCourtOverrides] = useState<Record<string, CourtStatus>>({})
  const [isLoaded, setIsLoaded] = useState(false)

  // New Features State
  const [coaches, setCoaches] = useState<Coach[]>(initialCoaches)
  const [coachingBookings, setCoachingBookings] = useState<CoachingBooking[]>(initialCoachingBookings)
  const [playerProgress, setPlayerProgress] = useState<PlayerProgress[]>([])
  const [shopItems, setShopItems] = useState<ShopItem[]>([])
  const [shopCategories, setShopCategories] = useState<ShopCategoryItem[]>(initialShopCategories)
  const [shopOrders, setShopOrders] = useState<ShopOrder[]>([])
  const [aiQueuePlayers, setAiQueuePlayers] = useState<AIQueuePlayer[]>([])
  const [miniMatches, setMiniMatches] = useState<MiniMatch[]>([])
  const [playerStats, setPlayerStats] = useState<PlayerStat[]>([])
  const [rouletteResults, setRouletteResults] = useState<RouletteSpinResult[]>([])
  const [liveMatches, setLiveMatches] = useState<LiveMatchScore[]>([])
  const [clubTeams, setClubTeams] = useState<ClubTeam[]>([])
  const [queuePairs, setQueuePairs] = useState<QueuePair[]>([])
  const [queueMatchups, setQueueMatchups] = useState<QueueMatchup[]>([])
  const [opponentHistory, setOpponentHistory] = useState<OpponentHistoryRecord[]>([])
  const [queueSettings, setQueueSettings] = useState<QueueSettings>(DEFAULT_QUEUE_SETTINGS)

  const channelRef = useRef<BroadcastChannel | null>(null)
  const savingRef = useRef(false)
  const dirtyRef = useRef(false)
  const stateUpdatedAtRef = useRef<string | null>(null)
  const lastSyncAtRef = useRef(0)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const loadRef = useRef<((force?: boolean) => Promise<void>) | null>(null)

  const markDirty = () => {
    dirtyRef.current = true
  }

  useEffect(() => {
    let cancelled = false

    const applyParsedState = (parsed: any) => {
      if (parsed.updatedAt) {
        stateUpdatedAtRef.current = String(parsed.updatedAt)
      }
      if (parsed.paddles && Array.isArray(parsed.paddles) && parsed.paddles.length > 0) {
        setPaddles(parsed.paddles)
      } else {
        setPaddles(initialPaddles)
      }
      if (parsed.paddleRentals && Array.isArray(parsed.paddleRentals) && parsed.paddleRentals.length > 0) {
        setPaddleRentals(parsed.paddleRentals)
      } else {
        setPaddleRentals(initialPaddleRentals)
      }
      if (parsed.openPlaySessions) setOpenPlaySessions(parsed.openPlaySessions)
      if (parsed.tournaments) setTournaments(parsed.tournaments)
      if (parsed.bracketMatches) setBracketMatches(parsed.bracketMatches)
      if (parsed.reservations) setReservations(parsed.reservations)
      if (parsed.courtOverrides) setCourtOverrides(parsed.courtOverrides)
      if (parsed.coaches && Array.isArray(parsed.coaches)) {
        setCoaches(parsed.coaches)
      } else if (parsed.coaches === undefined) {
        setCoaches(initialCoaches)
      }
      if (parsed.coachingBookings && Array.isArray(parsed.coachingBookings)) {
        setCoachingBookings(parsed.coachingBookings)
      }
      if (parsed.playerProgress) setPlayerProgress(parsed.playerProgress)
      if (parsed.shopItems) setShopItems(parsed.shopItems)
      if (parsed.shopCategories && Array.isArray(parsed.shopCategories)) {
        setShopCategories(parsed.shopCategories)
      }
      if (parsed.shopOrders && Array.isArray(parsed.shopOrders)) {
        setShopOrders(parsed.shopOrders)
      }
      if (parsed.aiQueuePlayers) setAiQueuePlayers(parsed.aiQueuePlayers)
      if (parsed.miniMatches) setMiniMatches(parsed.miniMatches)
      if (parsed.playerStats) setPlayerStats(parsed.playerStats)
      if (parsed.rouletteResults) setRouletteResults(parsed.rouletteResults)
      if (parsed.liveMatches) setLiveMatches(parsed.liveMatches)
      if (parsed.clubTeams) setClubTeams(parsed.clubTeams)
      if (parsed.queuePairs) setQueuePairs(parsed.queuePairs)
      if (parsed.queueMatchups) setQueueMatchups(parsed.queueMatchups)
      if (parsed.opponentHistory) setOpponentHistory(parsed.opponentHistory)
      if (parsed.queueSettings) setQueueSettings({ ...DEFAULT_QUEUE_SETTINGS, ...parsed.queueSettings })
    }

    const load = async (forceFull = false) => {
      if (savingRef.current || dirtyRef.current) return
      try {
        // Lightweight version check on background polls to prevent redundant full payload transfers & re-renders
        if (!forceFull && stateUpdatedAtRef.current) {
          const verRes = await fetch('/api/pickleball/state?versionOnly=1', { cache: 'no-store' })
          if (verRes.ok) {
            const verData = await verRes.json()
            if (verData?.updatedAt && String(verData.updatedAt) === stateUpdatedAtRef.current) {
              return
            }
          }
        }

        const res = await fetch('/api/pickleball/state', { cache: 'no-store' })
        if (!res.ok) throw new Error(`Failed to fetch state: ${res.status}`)
        const parsed = await res.json()
        if (cancelled) return
        dirtyRef.current = false
        lastSyncAtRef.current = Date.now()
        applyParsedState(parsed)
      } catch (e) {
        if (!cancelled) console.warn('Pickleball state sync notice:', e)
      } finally {
        if (!cancelled) setIsLoaded(true)
      }
    }

    loadRef.current = load

    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(SYNC_CHANNEL) : null
    channelRef.current = channel

    const onFocus = () => {
      if (!savingRef.current && Date.now() - lastSyncAtRef.current > 5000) {
        lastSyncAtRef.current = Date.now()
        load(false)
      }
    }

    if (channel) {
      channel.onmessage = (event: MessageEvent) => {
        if (event.data === 'refresh' && !savingRef.current) load(true)
      }
    }

    window.addEventListener('focus', onFocus)
    load(true)

    // Optimized background check every 15 seconds (checks lightweight version first)
    const syncInterval = setInterval(() => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        !savingRef.current &&
        !cancelled
      ) {
        load(false)
      }
    }, 15000)

    return () => {
      cancelled = true
      clearInterval(syncInterval)
      window.removeEventListener('focus', onFocus)
      channel?.close()
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    }
  }, [])

  useEffect(() => {
    // Only persist global state snapshot when an explicit local mutation marked dirtyRef.current = true
    if (!isLoaded || !dirtyRef.current) return
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(async () => {
      if (!dirtyRef.current) return
      savingRef.current = true
      try {
        const res = await fetch('/api/pickleball/state', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            paddles,
            paddleRentals,
            openPlaySessions,
            tournaments,
            bracketMatches,
            reservations,
            coaches,
            coachingBookings,
            playerProgress,
            shopItems,
            shopCategories,
            aiQueuePlayers,
            miniMatches,
            playerStats,
            rouletteResults,
            liveMatches,
            clubTeams,
            courtOverrides,
            queuePairs,
            queueMatchups,
            opponentHistory,
            queueSettings,
          }),
        })
        if (res.ok) {
          const saved = await res.json().catch(() => null)
          if (saved?.updatedAt) stateUpdatedAtRef.current = String(saved.updatedAt)
          channelRef.current?.postMessage('refresh')
        }
      } catch (e) {
        console.error('Failed to save pickleball state', e)
      } finally {
        dirtyRef.current = false
        savingRef.current = false
      }
    }, 800)
  }, [isLoaded, paddles, paddleRentals, openPlaySessions, tournaments, bracketMatches, reservations, coaches, coachingBookings, playerProgress, shopItems, aiQueuePlayers, rouletteResults, liveMatches, clubTeams, miniMatches, playerStats, courtOverrides, queuePairs, queueMatchups, opponentHistory])

  const refreshState = async () => {
    if (loadRef.current) {
      await loadRef.current(true)
    }
  }

  const tournamentAction = async (
    payload: Record<string, any>
  ): Promise<{ success: boolean; error?: string; [key: string]: any }> => {
    savingRef.current = true
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    dirtyRef.current = false

    try {
      const res = await fetch('/api/pickleball/tournaments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        return { success: false, ...data, error: data.error || 'Tournament operation failed' }
      }

      if (data.tournament) {
        setTournaments((prev) => {
          const exists = prev.some((t) => t.id === data.tournament.id)
          return exists
            ? prev.map((t) => (t.id === data.tournament.id ? data.tournament : t))
            : [data.tournament, ...prev]
        })
      }
      if (Array.isArray(data.bracketMatches)) {
        setBracketMatches(data.bracketMatches)
      }
      channelRef.current?.postMessage('refresh')
      return { success: true, ...data }
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error executing tournament operation' }
    } finally {
      savingRef.current = false
    }
  }

  const queueAction = async (
    payload: Record<string, any>
  ): Promise<{ success: boolean; error?: string; [key: string]: any }> => {
    savingRef.current = true
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    dirtyRef.current = false

    try {
      const res = await fetch('/api/pickleball/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        return { success: false, error: data.error || 'Queue action failed' }
      }
      if (Array.isArray(data.queuePlayers)) setAiQueuePlayers(data.queuePlayers)
      if (Array.isArray(data.pairs)) setQueuePairs(data.pairs)
      if (Array.isArray(data.allMatchups)) {
        setQueueMatchups(data.allMatchups)
      } else if (Array.isArray(data.matchups)) {
        setQueueMatchups(data.matchups)
      }
      if (Array.isArray(data.opponentHistory)) setOpponentHistory(data.opponentHistory)
      if (data.queueSettings) setQueueSettings({ ...DEFAULT_QUEUE_SETTINGS, ...data.queueSettings })
      channelRef.current?.postMessage('refresh')
      return { success: true, ...data }
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error executing queue operation' }
    } finally {
      savingRef.current = false
    }
  }

  const clearAllData = async () => {
    setPaddles([])
    setPaddleRentals([])
    setOpenPlaySessions([])
    setTournaments([])
    setBracketMatches([])
    setReservations([])
    setCourtOverrides({})
    setCoaches([])
    setCoachingBookings([])
    setPlayerProgress([])
    setShopItems([])
    setAiQueuePlayers([])
    setMiniMatches([])
    setPlayerStats([])
    setRouletteResults([])
    setLiveMatches([])
    setClubTeams([])

    try {
      await fetch('/api/pickleball/reset', { method: 'POST' })
      channelRef.current?.postMessage('refresh')
    } catch (e) {
      console.error('Failed to trigger database reset', e)
    }
  }

  // ─── PADDLE ACTIONS ─────────────────────────────────────────────────────────

  const addPaddle = async (paddleData: Omit<Paddle, 'id'>): Promise<{ success: boolean; paddle?: Paddle; error?: string }> => {
    try {
      const res = await fetch('/api/pickleball/paddles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(paddleData),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to add paddle.' }
      }
      const savedPaddle: Paddle = data.paddle || {
        ...paddleData,
        id: `pad-${Date.now().toString().slice(-4)}`,
      }
      setPaddles((prev) => [savedPaddle, ...prev])
      channelRef.current?.postMessage('refresh')
      return { success: true, paddle: savedPaddle }
    } catch (e: any) {
      return { success: false, error: e?.message || 'Network error adding paddle.' }
    }
  }

  const updatePaddle = async (id: string, updates: Partial<Paddle>): Promise<{ success: boolean; paddle?: Paddle; error?: string }> => {
    const previous = paddles
    setPaddles((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...updates } : p))
    )

    try {
      const res = await fetch('/api/pickleball/paddles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...updates }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setPaddles(previous)
        return { success: false, error: data.error || 'Failed to update paddle.' }
      }
      if (data.paddle) {
        setPaddles((prev) => prev.map((p) => (p.id === id ? data.paddle : p)))
      }
      channelRef.current?.postMessage('refresh')
      return { success: true, paddle: data.paddle }
    } catch (e: any) {
      setPaddles(previous)
      return { success: false, error: e?.message || 'Network error updating paddle.' }
    }
  }

  const deletePaddle = async (id: string): Promise<{ success: boolean; error?: string }> => {
    const previous = paddles
    setPaddles((prev) => prev.filter((p) => p.id !== id))

    try {
      const res = await fetch(`/api/pickleball/paddles?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setPaddles(previous)
        return { success: false, error: data.error || 'Failed to delete paddle.' }
      }
      channelRef.current?.postMessage('refresh')
      return { success: true }
    } catch (e: any) {
      setPaddles(previous)
      return { success: false, error: e?.message || 'Network error deleting paddle.' }
    }
  }

  const rentPaddle = (rentalData: Omit<PaddleRental, 'id' | 'rentedAt'>) => {
    const newRental: PaddleRental = {
      ...rentalData,
      id: `pdr-${Date.now().toString().slice(-4)}`,
      rentedAt: new Date().toLocaleString(),
    }

    setPaddleRentals((prev) => [newRental, ...prev])

    setPaddles((prev) =>
      prev.map((p) => {
        if (p.id === rentalData.paddleId) {
          const nextQty = Math.max(0, p.quantityAvailable - 1)
          return {
            ...p,
            quantityAvailable: nextQty,
            availability: nextQty === 0 ? 'Rented' : p.availability,
          }
        }
        return p
      })
    )

    // Persist atomically via public-safe rent_paddle endpoint
    fetch('/api/pickleball/paddles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'rent_paddle',
        ...rentalData,
      }),
    })
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json().catch(() => null)
          if (data?.paddle) {
            setPaddles((prev) => prev.map((p) => (p.id === data.paddle.id ? data.paddle : p)))
          }
          channelRef.current?.postMessage('refresh')
        }
      })
      .catch(() => {})

    return newRental
  }

  const returnPaddleRental = async (rentalId: string) => {
    // Block any background load() or onFocus load() from reverting local state
    savingRef.current = true
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }

    const rental = paddleRentals.find((r) => r.id === rentalId)
    if (!rental) {
      savingRef.current = false
      return { success: false, message: 'Rental not found' }
    }

    // 1. Optimistic updates
    const updatedRentals = paddleRentals.map((r) =>
      r.id === rentalId ? { ...r, status: 'Returned' as const, returnedAt: new Date().toLocaleString() } : r
    )

    let updatedPaddles = paddles
    let restoredPaddle: Paddle | undefined
    if (rental.paddleId) {
      updatedPaddles = paddles.map((p) => {
        if (p.id === rental.paddleId) {
          const nextQty = Math.min(p.totalQuantity, p.quantityAvailable + (rental.quantity || 1))
          restoredPaddle = {
            ...p,
            quantityAvailable: nextQty,
            availability: nextQty > 0 && p.availability === 'Rented' ? ('Available' as PaddleStatus) : p.availability,
          }
          return restoredPaddle
        }
        return p
      })
    }

    // 2. Immediate React state update
    setPaddleRentals(updatedRentals)
    if (restoredPaddle) {
      setPaddles(updatedPaddles)
    }

    // 3. Persist immediately to backend API
    try {
      const res = await fetch('/api/pickleball/paddles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'return_rental',
          rentalId,
          id: rentalId,
        }),
      })

      if (!res.ok) {
        // Fallback: save to /api/pickleball/state directly
        await fetch('/api/pickleball/state', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            paddles: updatedPaddles,
            paddleRentals: updatedRentals,
            openPlaySessions,
            tournaments,
            bracketMatches,
            reservations,
            coaches,
            coachingBookings,
            playerProgress,
            shopItems,
            shopCategories,
            aiQueuePlayers,
            miniMatches,
            playerStats,
            rouletteResults,
            liveMatches,
            clubTeams,
            courtOverrides,
            queuePairs,
            queueMatchups,
            opponentHistory,
            queueSettings,
          }),
        }).catch(() => {})
      }
    } catch (err) {
      console.warn('returnPaddleRental persistence fallback error:', err)
    } finally {
      savingRef.current = false
      channelRef.current?.postMessage('refresh')
    }

    return { success: true, message: 'Rental marked as Returned' }
  }

  const updatePaddleRentalStatus = async (rentalId: string, status: PaddleRental['status']) => {
    savingRef.current = true
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }

    const updatedRentals = paddleRentals.map((r) =>
      r.id === rentalId ? { ...r, status } : r
    )
    setPaddleRentals(updatedRentals)

    try {
      await fetch('/api/pickleball/paddles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_rental_status',
          rentalId,
          status,
        }),
      })
    } catch (e) {
      console.warn('updatePaddleRentalStatus error:', e)
    } finally {
      savingRef.current = false
      channelRef.current?.postMessage('refresh')
    }

    return { success: true }
  }

  // ─── OPEN PLAY ACTIONS ──────────────────────────────────────────────────────

  const createOpenPlaySession = (sessionData: {
    court: string
    date: string
    dayOfWeek?: string
    startTime: string
    endTime: string
  }) => {
    const newSession: OpenPlaySession = {
      id: `op-${Date.now().toString().slice(-4)}`,
      court: sessionData.court,
      date: sessionData.date,
      dayOfWeek: sessionData.dayOfWeek || 'Scheduled Day',
      startTime: sessionData.startTime,
      endTime: sessionData.endTime,
      players: [],
      maxPlayers: 12,
      queue: [],
      isRegistrationOpen: true,
      isQueueOpen: true,
      status: 'open',
    }
    setOpenPlaySessions((prev) => [newSession, ...prev])
    markDirty()
    return newSession
  }

  const updateOpenPlaySession = (id: string, updates: Partial<OpenPlaySession>) => {
    setOpenPlaySessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...updates } : s))
    )
    markDirty()
  }

  const deleteOpenPlaySession = async (id: string): Promise<boolean> => {
    const previousSessions = openPlaySessions
    setOpenPlaySessions((prev) => prev.filter((s) => s.id !== id))

    const hadPendingChanges = dirtyRef.current
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    savingRef.current = true
    try {
      const res = await fetch(`/api/pickleball/open-play?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setOpenPlaySessions(previousSessions)
        return false
      }
      if (data?.updatedAt) {
        stateUpdatedAtRef.current = String(data.updatedAt)
      }
      channelRef.current?.postMessage('refresh')
      if (hadPendingChanges) {
        markDirty()
      }
      return true
    } catch (err) {
      console.warn('Network error deleting Open Play session:', err)
      markDirty()
      return true
    } finally {
      savingRef.current = false
    }
  }

  const cancelOpenPlaySession = (id: string) => {
    void deleteOpenPlaySession(id)
  }

  const toggleRegistration = (sessionId: string) => {
    setOpenPlaySessions((prev) =>
      prev.map((s) =>
        s.id === sessionId ? { ...s, isRegistrationOpen: !s.isRegistrationOpen } : s
      )
    )
    markDirty()
  }

  const toggleQueue = (sessionId: string) => {
    setOpenPlaySessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, isQueueOpen: !s.isQueueOpen } : s))
    )
    markDirty()
  }

  const joinOpenPlaySession = async (
    sessionId: string,
    playerName: string,
    paymentMethod?: 'Pay at Counter' | 'GCash' | 'Maya',
    validIdUrl?: string
  ): Promise<{ joined: boolean; inQueue: boolean; queuePosition?: number; message: string }> => {
    try {
      const res = await fetch('/api/pickleball/open-play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'join_session',
          sessionId,
          playerData: {
            name: playerName,
            validIdUrl,
            paymentMethod,
          },
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        return {
          joined: false,
          inQueue: false,
          message: data.error || 'Failed to join Open Play session.',
        }
      }

      if (data.session) {
        setOpenPlaySessions((prev) =>
          prev.map((s) => (s.id === data.session.id ? data.session : s))
        )
      }
      if (data.queuePlayer) {
        setAiQueuePlayers((prev) => {
          const clean = playerName.trim().toLowerCase()
          const exists = prev.some((p) => p.name.trim().toLowerCase() === clean)
          if (exists) {
            return prev.map((p) =>
              p.name.trim().toLowerCase() === clean ? { ...p, ...data.queuePlayer } : p
            )
          }
          return [data.queuePlayer, ...prev]
        })
      }

      return {
        joined: !!data.joined,
        inQueue: !!data.inQueue,
        queuePosition: data.queuePosition,
        message: data.message || 'Successfully joined Open Play!',
      }
    } catch (err: any) {
      console.warn('Network error joining open play:', err)
      return {
        joined: false,
        inQueue: false,
        message: err.message || 'Network error joining Open Play.',
      }
    }
  }

  const leaveOpenPlaySession = (sessionId: string, playerName: string) => {
    setOpenPlaySessions((prev) =>
      prev.map((session) => {
        if (session.id !== sessionId) return session

        const isPlayer = session.players.includes(playerName)
        let nextPlayers = session.players.filter((p) => p !== playerName)
        let nextQueue = session.queue.filter((p) => p !== playerName)

        if (isPlayer && nextQueue.length > 0) {
          const promotedPlayer = nextQueue.shift()!
          nextPlayers.push(promotedPlayer)
        }

        return {
          ...session,
          players: nextPlayers,
          queue: nextQueue,
          status: nextPlayers.length >= 12 ? 'full' : 'open',
        }
      })
    )
  }

  const removeFromQueue = (sessionId: string, playerName: string) => {
    setOpenPlaySessions((prev) =>
      prev.map((s) =>
        s.id === sessionId ? { ...s, queue: s.queue.filter((q) => q !== playerName) } : s
      )
    )
  }

  // ─── TOURNAMENT & BRACKET ACTIONS ──────────────────────────────────────────

  const createTournament = (tData: Omit<Tournament, 'id' | 'registeredTeams'>) => {
    const tempId = `tourn-${Date.now().toString().slice(-4)}`
    const newTourn: Tournament = {
      ...tData,
      id: tempId,
      format: tData.format || 'pairing',
      registeredTeams: 0,
      pairs: [],
    }
    setTournaments((prev) => [newTourn, ...prev])

    fetch('/api/pickleball/tournaments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newTourn),
    }).catch((e) => console.warn('Tournament create sync warning:', e))

    return newTourn
  }

  const addPairToTournament = (
    tournamentId: string,
    player1: string,
    player2: string,
    pairName?: string,
    extraPlayers?: string[]
  ) => {
    const newPair: TournamentPair = {
      id: `pair-${Date.now().toString().slice(-4)}`,
      tournamentId,
      pairName: pairName && pairName.trim() ? pairName.trim() : undefined,
      player1,
      player2,
      extraPlayers,
      status: 'active',
    }

    setTournaments((prev) =>
      prev.map((t) => {
        if (t.id === tournamentId) {
          const existingPairs = t.pairs || []
          const updatedPairs = [...existingPairs, newPair]

          fetch('/api/pickleball/tournaments', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: tournamentId,
              pairs: updatedPairs,
              registeredTeams: updatedPairs.length,
            }),
          }).catch((e) => console.warn('Tournament pair sync warning:', e))

          return {
            ...t,
            pairs: updatedPairs,
            registeredTeams: updatedPairs.length,
          }
        }
        return t
      })
    )

    return newPair
  }

  const updatePair = (
    tournamentId: string,
    pairId: string,
    newPlayer1: string,
    newPlayer2: string,
    newPairName?: string,
    seed?: number,
    extraPlayers?: string[]
  ) => {
    let oldDisplayName = ''
    let newDisplayName = ''
    let newPlayersList: string[] = []

    setTournaments((prev) =>
      prev.map((t) => {
        if (t.id === tournamentId) {
          const updatedPairs = (t.pairs || []).map((p) => {
            if (p.id === pairId) {
              oldDisplayName = getPairDisplayName(p)
              const cleanPairName = newPairName && newPairName.trim() ? newPairName.trim() : undefined
              newDisplayName = getPairDisplayName({ pairName: cleanPairName, player1: newPlayer1, player2: newPlayer2 })
              newPlayersList = [newPlayer1, newPlayer2, ...(extraPlayers || [])].filter(Boolean)

              return {
                ...p,
                pairName: cleanPairName,
                player1: newPlayer1,
                player2: newPlayer2,
                extraPlayers,
                seed: seed !== undefined ? seed : p.seed,
              }
            }
            return p
          })
          return { ...t, pairs: updatedPairs }
        }
        return t
      })
    )

    if (oldDisplayName || newDisplayName) {
      setBracketMatches((prevMatches) =>
        prevMatches.map((m) => {
          let team1 = m.team1
          let team2 = m.team2
          let team1Players = m.team1Players
          let team2Players = m.team2Players

          if (m.team1 === oldDisplayName || m.team1 === newDisplayName) {
            team1 = newDisplayName
            team1Players = newPlayersList
          }
          if (m.team2 === oldDisplayName || m.team2 === newDisplayName) {
            team2 = newDisplayName
            team2Players = newPlayersList
          }

          return {
            ...m,
            team1,
            team2,
            team1Players,
            team2Players,
            winner: m.winner === oldDisplayName ? newDisplayName : m.winner,
          }
        })
      )
    }
  }

  const removePairFromTournament = (tournamentId: string, pairId: string) => {
    setTournaments((prev) =>
      prev.map((t) => {
        if (t.id === tournamentId) {
          const updatedPairs = (t.pairs || []).filter((p) => p.id !== pairId)
          return {
            ...t,
            pairs: updatedPairs,
            registeredTeams: updatedPairs.length,
          }
        }
        return t
      })
    )
  }

  const updateMatchTeams = (
    matchId: string,
    team1: string,
    team2: string,
    team1Players?: string[],
    team2Players?: string[]
  ) => {
    setBracketMatches((prev) =>
      prev.map((m) =>
        m.id === matchId
          ? {
              ...m,
              team1,
              team2,
              team1Players: team1Players || m.team1Players,
              team2Players: team2Players || m.team2Players,
            }
          : m
      )
    )
  }

  const updateMatchScore = (
    matchId: string,
    score1: number,
    score2: number,
    winnerName: string
  ) => {
    setBracketMatches((prevMatches) => {
      const matchIndex = prevMatches.findIndex((m) => m.id === matchId)
      if (matchIndex === -1) return prevMatches

      const targetMatch = prevMatches[matchIndex]
      const winningPlayers =
        winnerName === targetMatch.team1
          ? targetMatch.team1Players || []
          : targetMatch.team2Players || []

      const updatedMatch: BracketMatch = {
        ...targetMatch,
        score1,
        score2,
        winner: winnerName,
        status: 'completed',
      }

      let updatedMatches = [...prevMatches]
      updatedMatches[matchIndex] = updatedMatch

      // Persist score to backend
      fetch('/api/pickleball/matches', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          matchId,
          score1,
          score2,
          winnerName,
          status: 'completed',
        }),
      }).catch((e) => console.warn('Score sync warning:', e))

      if (targetMatch.nextMatchId) {
        const nextIndex = updatedMatches.findIndex((m) => m.id === targetMatch.nextMatchId)
        if (nextIndex !== -1) {
          const nextMatch = updatedMatches[nextIndex]
          const slot = targetMatch.nextMatchSlot || (targetMatch.matchNumber % 2 === 1 ? 1 : 2)

          const newTeam1 = slot === 1 ? winnerName : nextMatch.team1
          const newTeam1Players = slot === 1 ? winningPlayers : nextMatch.team1Players
          const newTeam2 = slot === 2 ? winnerName : nextMatch.team2
          const newTeam2Players = slot === 2 ? winningPlayers : nextMatch.team2Players

          const bothReady =
            newTeam1 &&
            newTeam2 &&
            !newTeam1.includes('Winner') &&
            !newTeam1.includes('TBD') &&
            !newTeam2.includes('Winner') &&
            !newTeam2.includes('TBD')

          updatedMatches[nextIndex] = {
            ...nextMatch,
            team1: newTeam1,
            team1Players: newTeam1Players,
            team2: newTeam2,
            team2Players: newTeam2Players,
            status: bothReady ? 'scheduled' : nextMatch.status,
          }
        }
      }

      if (targetMatch.round === 'Final' && targetMatch.tournamentId) {
        setTournaments((prevT) =>
          prevT.map((t) =>
            t.id === targetMatch.tournamentId
              ? {
                  ...t,
                  status: 'completed',
                  championPairName: winnerName,
                  championPlayers: winningPlayers,
                }
              : t
          )
        )
      }

      return updatedMatches
    })
  }

  const updateMatchSchedule = (
    matchId: string,
    court: string,
    date: string,
    time: string
  ) => {
    setBracketMatches((prev) =>
      prev.map((m) => (m.id === matchId ? { ...m, court, date, time } : m))
    )
  }

  const generateBracketFromPairs = (tournamentId: string) => {
    const tournament = tournaments.find((t) => t.id === tournamentId)
    if (!tournament || !tournament.pairs || tournament.pairs.length < 2) {
      alert('At least 2 registered pairs are required to generate a tournament bracket.')
      return
    }

    const activePairs = tournament.pairs.filter((p) => p.status !== 'eliminated')
    if (activePairs.length < 2) {
      alert('At least 2 active pairs are required to generate a tournament bracket.')
      return
    }

    const N = activePairs.length
    const k = Math.max(1, Math.ceil(Math.log2(N)))
    const M = Math.pow(2, k)
    const bracketSize = M

    const getRoundName = (r: number): BracketRound => {
      const dist = (k - 1) - r
      if (dist === 0) return 'Final'
      if (dist === 1) return 'SF'
      if (dist === 2) return 'QF'
      if (dist === 3) return 'R16'
      if (dist === 4) return 'R32'
      return 'R1'
    }

    const sortedPairs = [...activePairs].sort((a, b) => (a.seed || 999) - (b.seed || 999))

    // Build standard seed array for bracket of size M
    const buildSeedOrder = (size: number): number[] => {
      let order = [1, 2]
      while (order.length < size) {
        const nextSize = order.length * 2
        const nextOrder: number[] = []
        for (const s of order) {
          nextOrder.push(s)
          nextOrder.push(nextSize + 1 - s)
        }
        order = nextOrder
      }
      return order
    }

    const seedOrder = buildSeedOrder(M)
    const seededSlots: (TournamentPair | null)[] = seedOrder.map((sNum) => {
      return sNum <= N ? sortedPairs[sNum - 1] : null
    })

    const roundsMatches: BracketMatch[][] = []
    let globalMatchNumber = 1

    for (let r = 0; r < k; r++) {
      const roundName = getRoundName(r)
      const matchesInRound = M / Math.pow(2, r + 1)
      const roundList: BracketMatch[] = []

      for (let m = 0; m < matchesInRound; m++) {
        const matchNum = globalMatchNumber++
        const matchId =
          r === k - 1
            ? `m-${tournamentId}-final`
            : `m-${tournamentId}-${roundName.toLowerCase()}-${m + 1}`

        roundList.push({
          id: matchId,
          tournamentId,
          round: roundName,
          matchNumber: matchNum,
          team1: r === 0 ? 'TBD' : `Winner ${getRoundName(r - 1)}${2 * m + 1}`,
          team2: r === 0 ? 'TBD' : `Winner ${getRoundName(r - 1)}${2 * m + 2}`,
          team1Players: [],
          team2Players: [],
          court: `Court ${(m % 3) + 1}`,
          date: tournament.date,
          time: `${8 + Math.floor(matchNum / 2)}:00 AM`,
          status: 'pending',
          score1: undefined,
          score2: undefined,
          winner: undefined,
        })
      }
      roundsMatches.push(roundList)
    }

    // Link nextMatchId and nextMatchSlot
    for (let r = 0; r < k - 1; r++) {
      const nextRound = roundsMatches[r + 1]
      for (let m = 0; m < roundsMatches[r].length; m++) {
        const nextMatch = nextRound[Math.floor(m / 2)]
        roundsMatches[r][m].nextMatchId = nextMatch.id
        roundsMatches[r][m].nextMatchSlot = (m % 2 === 0 ? 1 : 2) as (1 | 2)
      }
    }

    // Populate Round 0 matches with seeded teams and handle BYEs!
    const round0 = roundsMatches[0]
    for (let m = 0; m < round0.length; m++) {
      const p1 = seededSlots[2 * m]
      const p2 = seededSlots[2 * m + 1]

      const isBye = !p1 || !p2
      const p1Name = p1 ? getPairDisplayName(p1) : 'BYE'
      const p2Name = p2 ? getPairDisplayName(p2) : 'BYE'
      const p1Players = p1 ? [p1.player1, p1.player2, ...(p1.extraPlayers || [])].filter(Boolean) : []
      const p2Players = p2 ? [p2.player1, p2.player2, ...(p2.extraPlayers || [])].filter(Boolean) : []

      const curMatch = round0[m]
      curMatch.team1 = p1Name
      curMatch.team2 = p2Name
      curMatch.team1Players = p1Players
      curMatch.team2Players = p2Players

      if (p1 && !p2) {
        curMatch.status = 'completed'
        curMatch.winner = p1Name
        if (k > 1 && curMatch.nextMatchId) {
          const nextMatch = roundsMatches[1][Math.floor(m / 2)]
          if (curMatch.nextMatchSlot === 1) {
            nextMatch.team1 = p1Name
            nextMatch.team1Players = p1Players
          } else {
            nextMatch.team2 = p1Name
            nextMatch.team2Players = p1Players
          }
        }
      } else if (!p1 && p2) {
        curMatch.status = 'completed'
        curMatch.winner = p2Name
        if (k > 1 && curMatch.nextMatchId) {
          const nextMatch = roundsMatches[1][Math.floor(m / 2)]
          if (curMatch.nextMatchSlot === 1) {
            nextMatch.team1 = p2Name
            nextMatch.team1Players = p2Players
          } else {
            nextMatch.team2 = p2Name
            nextMatch.team2Players = p2Players
          }
        }
      } else if (p1 && p2) {
        curMatch.status = 'scheduled'
      } else {
        curMatch.status = 'completed'
        curMatch.winner = 'BYE'
      }
    }

    // Set scheduled status for downstream rounds if both teams populated
    for (let r = 1; r < k; r++) {
      for (const m of roundsMatches[r]) {
        if (
          m.team1 &&
          m.team2 &&
          !m.team1.includes('Winner') &&
          !m.team1.includes('TBD') &&
          !m.team2.includes('Winner') &&
          !m.team2.includes('TBD')
        ) {
          m.status = 'scheduled'
        }
      }
    }

    const allGeneratedMatches = roundsMatches.flat()

    setBracketMatches((prev) => [
      ...prev.filter((m) => m.tournamentId && m.tournamentId !== tournamentId),
      ...allGeneratedMatches,
    ])

    setTournaments((prev) =>
      prev.map((t) => (t.id === tournamentId ? { ...t, status: 'in-progress' } : t))
    )
  }

  const declareChampion = (
    tournamentId: string,
    pairName: string,
    players: string[]
  ) => {
    setTournaments((prev) =>
      prev.map((t) =>
        t.id === tournamentId
          ? {
              ...t,
              status: 'completed',
              championPairName: pairName,
              championPlayers: players,
            }
          : t
      )
    )
  }

  const updateTournament = (tournamentId: string, updates: Partial<Tournament>) => {
    setTournaments((prev) =>
      prev.map((t) => (t.id === tournamentId ? { ...t, ...updates } : t))
    )
    fetch('/api/pickleball/tournaments', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: tournamentId, ...updates }),
    }).catch((e) => console.warn('Tournament update sync warning:', e))
  }

  const deleteTournament = (tournamentId: string) => {
    setTournaments((prev) => prev.filter((t) => t.id !== tournamentId))
    setBracketMatches((prev) => prev.filter((m) => m.tournamentId !== tournamentId))
    fetch(`/api/pickleball/tournaments?id=${tournamentId}`, {
      method: 'DELETE',
    }).catch((e) => console.warn('Tournament delete sync warning:', e))
  }

  // ─── RESERVATIONS ACTIONS ──────────────────────────────────────────────────

  const addReservation = (resData: Omit<Reservation, 'id' | 'bookingId'> & { bookingId?: string }) => {
    const bookingId = resData.bookingId || `PB-${Math.floor(100000 + Math.random() * 900000)}`
    const newReservation: Reservation = {
      ...resData,
      id: Date.now().toString(),
      bookingId,
    }
    setReservations((prev) => [newReservation, ...prev])
    // Persist directly via public reservation endpoint
    fetch('/api/pickleball/reservations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newReservation),
    })
      .then(() => channelRef.current?.postMessage('refresh'))
      .catch(() => {})
    return newReservation
  }

  const updateReservation = (id: string, updates: Partial<Reservation>) => {
    setReservations((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...updates } : r))
    )
    markDirty()
  }

  const cancelReservation = (id: string) => {
    setReservations((prev) =>
      prev.map((r) => (r.id === id ? { ...r, bookingStatus: 'cancelled', paymentStatus: 'cancelled' } : r))
    )
    markDirty()
  }

  const deleteReservation = (id: string) => {
    setReservations((prev) => prev.filter((r) => r.id !== id))
    markDirty()
  }

  const updateCourtOverrideStatus = (courtId: string, status: CourtStatus | null) => {
    setCourtOverrides((prev) => {
      const next = { ...prev }
      if (!status) {
        delete next[courtId]
      } else {
        next[courtId] = status
      }
      return next
    })
    markDirty()
  }

  // ─── COACHING ACTIONS ───────────────────────────────────────────────────────

  const bookCoachingSession = (booking: Omit<CoachingBooking, 'id' | 'status'> & { status?: CoachingBooking['status'] }) => {
    const tempId = `cb-${Date.now().toString().slice(-6)}`
    const newBooking: CoachingBooking = {
      ...booking,
      id: tempId,
      status: booking.status || 'confirmed',
    }
    setCoachingBookings((prev) => [newBooking, ...prev])

    fetch('/api/pickleball/coaching', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'book_session', ...newBooking }),
    })
      .then(async (res) => {
        if (res.ok) {
          const created = await res.json()
          setCoachingBookings((prev) =>
            prev.map((b) => (b.id === tempId ? created : b))
          )
        }
      })
      .catch((err) => console.warn('Network error saving coaching booking:', err))

    return newBooking
  }

  const cancelCoachingBooking = (id: string) => {
    setCoachingBookings((prev) =>
      prev.map((b) => (b.id === id ? { ...b, status: 'cancelled' as const } : b))
    )
    fetch('/api/pickleball/coaching', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status: 'cancelled' }),
    }).catch((err) => console.warn('Network error cancelling booking:', err))
  }

  const updateCoachingBookingStatus = (id: string, status: 'confirmed' | 'completed' | 'cancelled') => {
    setCoachingBookings((prev) =>
      prev.map((b) => (b.id === id ? { ...b, status } : b))
    )
    fetch('/api/pickleball/coaching', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    }).catch((err) => console.warn('Network error updating booking status:', err))
  }

  const deleteCoachingBooking = async (id: string): Promise<boolean> => {
    setCoachingBookings((prev) => prev.filter((b) => b.id !== id))
    try {
      await fetch(`/api/pickleball/coaching?id=${id}&type=booking`, {
        method: 'DELETE',
      })
    } catch (err) {
      console.warn('Network error calling deleteCoachingBooking API:', err)
    }
    return true
  }

  const addCoach = (coachData: Omit<Coach, 'id'>) => {
    const tempId = `coach-${Date.now().toString().slice(-6)}`
    const newCoach: Coach = {
      ...coachData,
      id: tempId,
    }
    setCoaches((prev) => [newCoach, ...prev])

    fetch('/api/pickleball/coaching', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'add_coach', ...coachData }),
    })
      .then(async (res) => {
        if (res.ok) {
          const created = await res.json()
          setCoaches((prev) =>
            prev.map((c) => (c.id === tempId ? created : c))
          )
        }
      })
      .catch((err) => console.warn('Network error adding coach:', err))

    return newCoach
  }

  const updateCoach = (id: string, updates: Partial<Coach>) => {
    setCoaches((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...updates } : c))
    )
    fetch('/api/pickleball/coaching', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_coach', id, ...updates }),
    }).catch((err) => console.warn('Network error updating coach:', err))
  }

  const deleteCoach = async (id: string): Promise<boolean> => {
    setCoaches((prev) => prev.filter((c) => c.id !== id))
    setCoachingBookings((prev) => prev.filter((b) => b.coachId !== id))
    try {
      await fetch(`/api/pickleball/coaching?id=${id}&type=coach`, {
        method: 'DELETE',
      })
    } catch (err) {
      console.warn('Network error calling deleteCoach API:', err)
    }
    return true
  }

  // ─── REBAR SPORTS SHOP ACTIONS ──────────────────────────────────────────────

  const buyShopItem = async (
    itemId: string,
    qty: number,
    customer?: {
      customerName?: string
      customerPhone?: string
      customerEmail?: string
      notes?: string
      paymentMethod?: string
      variant?: string
    }
  ): Promise<{ success: boolean; message: string; order?: ShopOrder }> => {
    const item = shopItems.find((i) => i.id === itemId)
    if (!item) return { success: false, message: 'Item not found' }
    if (item.stock < qty) {
      return { success: false, message: `Only ${item.stock} left in stock for ${item.name}` }
    }

    try {
      const res = await fetch('/api/pickleball/shop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'place_order',
          customerName: customer?.customerName || 'Walk-in Customer',
          customerPhone: customer?.customerPhone || 'N/A',
          customerEmail: customer?.customerEmail,
          notes: customer?.notes,
          paymentMethod: customer?.paymentMethod || 'GCash',
          items: [{ productId: itemId, quantity: qty, variant: customer?.variant }],
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        return { success: false, message: data.error || 'Failed to place order.' }
      }
      await refreshState()
      channelRef.current?.postMessage('refresh')
      return {
        success: true,
        message: `Order ${data.order?.orderNumber || ''} confirmed for ${qty} × ${item.name}`.trim(),
        order: data.order,
      }
    } catch (e: any) {
      return { success: false, message: e?.message || 'Network error placing order.' }
    }
  }

  const shopAction = async (
    method: 'POST' | 'PATCH' | 'DELETE',
    payload?: Record<string, any>
  ): Promise<{ success: boolean; error?: string; [key: string]: any }> => {
    try {
      const res = await fetch('/api/pickleball/shop', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: payload ? JSON.stringify(payload) : undefined,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Shop action failed.' }
      }
      await refreshState()
      channelRef.current?.postMessage('refresh')
      return data
    } catch (e: any) {
      return { success: false, error: e?.message || 'Network error performing shop action.' }
    }
  }

  // ─── AI OPEN PLAY QUEUE & ROTATION ACTIONS ─────────────────────────────────

  const generateAIQueue = (sport: SportType) => {
    const reserved = aiQueuePlayers.filter((p) => p.sport === sport).map((p) => p.name)
    const allNames = [
      'Maria Santos', 'Juan Rivera', 'Pedro Cruz', 'Ana Lopez', 'Michael Tan',
      'Lisa Mendoza', 'Carlo Delos Santos', 'Jenny Aquino', 'Remy Bautista',
      'Chris Garcia', 'Dina Lim', 'Ed Pascual',
    ]
    const namesForSport =
      sport === 'Pickleball'
        ? allNames
        : sport === 'Badminton'
          ? allNames.slice(0, 8)
          : allNames.slice(0, 6)
    const fresh = namesForSport
      .filter((name) => !reserved.includes(name))
      .map((name, i) => ({
        id: `q-${Date.now().toString().slice(-6)}-${i}`,
        name,
        sport,
        wins: 0,
        losses: 0,
        gamesPlayed: 0,
        waitTimeMinutes: 0,
        sitOutCount: 2 - (i % 3),
        status: 'waiting' as const,
      }))
    if (fresh.length === 0) return
    setAiQueuePlayers((prev) => [...prev, ...fresh])
  }

  const rotateAIQueue = (sport: SportType) => {
    setAiQueuePlayers((prev) => {
      const group = prev.filter((p) => p.sport === sport)
      const others = prev.filter((p) => p.sport !== sport)
      if (group.length < 4) return prev
      const rotation = [...group.slice(1), group[0]]
      return [...others, ...rotation]
    })
  }

  const addPlayerToAIQueue: PickleballContextType['addPlayerToAIQueue'] = (
    name,
    sport,
    wins,
    losses,
    points,
    fixedPartner,
    photo,
    paymentMethod,
    validIdUrl
  ) => {
    const finalIdUrl = validIdUrl || photo
    const newPlayer: AIQueuePlayer = {
      id: `q-${sport.toLowerCase().replace(/[^a-z]/g, '')}-${Date.now().toString().slice(-5)}`,
      name,
      sport,
      wins,
      losses,
      points,
      gamesPlayed: 0,
      waitTimeMinutes: 0,
      sitOutCount: 0,
      fixedPartner,
      photo: finalIdUrl,
      validIdUrl: finalIdUrl,
      paymentMethod,
      status: 'waiting',
    }
    setAiQueuePlayers((prev) => [...prev, newPlayer])
    markDirty()
  }

  const updatePlayerWinsLosses = (playerId: string, wins: number, losses: number) => {
    setAiQueuePlayers((prev) =>
      prev.map((p) =>
        p.id === playerId ? { ...p, wins, losses, gamesPlayed: p.gamesPlayed + 1 } : p
      )
    )
    markDirty()
  }

  const adjustPlayerWins = (playerId: string, delta: number) => {
    setAiQueuePlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, wins: Math.max(0, p.wins + delta) } : p))
    )
    markDirty()
  }

  const adjustPlayerLosses = (playerId: string, delta: number) => {
    setAiQueuePlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, losses: Math.max(0, p.losses + delta) } : p))
    )
    markDirty()
  }

  const generateRandomPairs = (sport: SportType) => {
    setAiQueuePlayers((prev) => {
      const group = prev.filter((p) => p.sport === sport)
      const others = prev.filter((p) => p.sport !== sport)
      if (group.length < 2) return prev

      const pool = [...group]
      const pairList: [AIQueuePlayer, AIQueuePlayer][] = []
      const used = new Set<string>()

      for (const player of pool) {
        if (used.has(player.id)) continue
        if (!player.fixedPartner) continue
        const partner = pool.find(
          (q) => q.name === player.fixedPartner && !used.has(q.id) && q.id !== player.id
        )
        if (partner) {
          pairList.push([player, partner])
          used.add(player.id)
          used.add(partner.id)
        } else {
          used.add(player.id)
        }
      }

      const flexible = pool.filter((p) => !used.has(p.id)).sort(() => Math.random() - 0.5)
      for (let i = 0; i + 1 < flexible.length; i += 2) {
        pairList.push([flexible[i], flexible[i + 1]])
      }

      const pairByPlayer = new Map<string, { pairNumber: number; partnerName?: string }>()
      pairList.forEach((pair, idx) => {
        const pairNumber = idx + 1
        pairByPlayer.set(pair[0].id, { pairNumber, partnerName: pair[1].name })
        pairByPlayer.set(pair[1].id, { pairNumber, partnerName: pair[0].name })
      })

      const updated = group.map((p) => {
        const assignment = pairByPlayer.get(p.id)
        if (!assignment) return { ...p, pairNumber: undefined, partnerName: undefined }
        return { ...p, pairNumber: assignment.pairNumber, partnerName: assignment.partnerName }
      })
      return [...others, ...updated]
    })
  }

  const removePlayerFromAIQueue = (playerId: string) => {
    setAiQueuePlayers((prev) => prev.filter((p) => p.id !== playerId))
    markDirty()
  }

  const clearAIQueue = () => {
    setAiQueuePlayers([])
    setQueuePairs([])
    markDirty()
  }

  const updateQueuePlayerStatus = (playerId: string, status: 'waiting' | 'in-match' | 'playing' | 'completed' | 'resting') => {
    setAiQueuePlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, status } : p))
    )
    markDirty()
  }

  const moveQueuePlayer = (playerId: string, direction: 'up' | 'down') => {
    setAiQueuePlayers((prev) => {
      const idx = prev.findIndex((p) => p.id === playerId)
      if (idx === -1) return prev
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1
      if (targetIdx < 0 || targetIdx >= prev.length) return prev
      const updated = [...prev]
      const [item] = updated.splice(idx, 1)
      updated.splice(targetIdx, 0, item)
      return updated
    })
    markDirty()
  }

  const assignPairToPlayers = (player1Id: string, player2Id: string, pairNumber?: number) => {
    setAiQueuePlayers((prev) => {
      const p1 = prev.find((p) => p.id === player1Id)
      const p2 = prev.find((p) => p.id === player2Id)
      if (!p1 || !p2) return prev
      let num = pairNumber
      if (!num) {
        const existingNums = prev.map((p) => p.pairNumber || 0)
        num = (Math.max(0, ...existingNums) || 0) + 1
      }
      return prev.map((p) => {
        if (p.id === player1Id) {
          return { ...p, pairNumber: num, partnerName: p2.name }
        }
        if (p.id === player2Id) {
          return { ...p, pairNumber: num, partnerName: p1.name }
        }
        return p
      })
    })
  }

  const unassignPair = (playerId: string) => {
    setAiQueuePlayers((prev) => {
      const target = prev.find((p) => p.id === playerId)
      if (!target) return prev
      const partnerName = target.partnerName
      const pairNum = target.pairNumber
      return prev.map((p) => {
        if (p.id === playerId || (partnerName && p.name === partnerName) || (pairNum && p.pairNumber === pairNum)) {
          return { ...p, pairNumber: undefined, partnerName: undefined }
        }
        return p
      })
    })
  }

  const createMiniMatch = (matchData: Omit<MiniMatch, 'id'>) => {
    const newMatch: MiniMatch = {
      ...matchData,
      id: `mm-${Date.now().toString().slice(-5)}`,
    }
    setMiniMatches((prev) => [newMatch, ...prev])
    if (newMatch.status === 'live' || newMatch.status === 'upcoming') {
      const matchPlayers = [newMatch.player1, newMatch.player2, newMatch.player3, newMatch.player4].filter(Boolean) as string[]
      setAiQueuePlayers((prev) =>
        prev.map((p) => (matchPlayers.includes(p.name) ? { ...p, status: newMatch.status === 'live' ? 'playing' : 'waiting' } : p))
      )
    }
    markDirty()
    return newMatch
  }

  const updateMiniMatch = (id: string, updates: Partial<MiniMatch>) => {
    setMiniMatches((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...updates } : m))
    )
    markDirty()
  }

  const deleteMiniMatch = (id: string) => {
    setMiniMatches((prev) => prev.filter((m) => m.id !== id))
    markDirty()
  }

  const completeMiniMatch = (matchId: string, score1: number, score2: number) => {
    setMiniMatches((prev) =>
      prev.map((m) => {
        if (m.id !== matchId) return m
        const team1Won = score1 > score2
        const team1Label = m.player2 ? `${m.player1} & ${m.player2}` : m.player1
        const team2Label = m.player3 ? (m.player4 ? `${m.player3} & ${m.player4}` : m.player3) : 'Opponent'
        const winner = team1Won ? team1Label : team2Label
        const loser = team1Won ? team2Label : team1Label
        const scoreStr = `${Math.max(score1, score2)} - ${Math.min(score1, score2)}`
        recordMatchResult(winner, loser, scoreStr, m.sport || 'Pickleball')

        // Update player wins / losses and set queue status to completed
        const team1Players = [m.player1, m.player2].filter(Boolean) as string[]
        const team2Players = [m.player3, m.player4].filter(Boolean) as string[]
        const winners = team1Won ? team1Players : team2Players
        const losers = team1Won ? team2Players : team1Players

        setAiQueuePlayers((players) =>
          players.map((p) => {
            if (winners.includes(p.name)) {
              return { ...p, wins: p.wins + 1, gamesPlayed: p.gamesPlayed + 1, points: (p.points || 0) + 12, status: 'completed' as const }
            }
            if (losers.includes(p.name)) {
              return { ...p, losses: p.losses + 1, gamesPlayed: p.gamesPlayed + 1, points: (p.points || 0) + 4, status: 'completed' as const }
            }
            return p
          })
        )

        return { ...m, score1, score2, status: 'completed' as const }
      })
    )
  }

  // ─── OPEN PLAY STATS & LEADERBOARD ACTIONS ──────────────────────────────────

  const recordMatchResult = (
    winnerName: string,
    loserName: string,
    score: string,
    sport: SportType
  ) => {
    setPlayerStats((prev) =>
      prev.map((p) => {
        if (p.name === winnerName && p.sport === sport) {
          const newWins = p.wins + 1
          const total = newWins + p.losses
          return {
            ...p,
            wins: newWins,
            winRate: Number(((newWins / total) * 100).toFixed(1)),
            streak: p.streak + 1,
            recentMatches: [{ opponent: loserName, score, result: 'W' }, ...p.recentMatches.slice(0, 4)],
          }
        }
        if (p.name === loserName && p.sport === sport) {
          const newLosses = p.losses + 1
          const total = p.wins + newLosses
          return {
            ...p,
            losses: newLosses,
            winRate: Number(((p.wins / total) * 100).toFixed(1)),
            streak: 0,
            recentMatches: [{ opponent: winnerName, score, result: 'L' }, ...p.recentMatches.slice(0, 4)],
          }
        }
        return p
      })
    )
  }

  // ─── ROULETTE RANDOM PAIRING ACTIONS ────────────────────────────────────────

  const spinRoulettePairing = (
    playerA: string,
    playerB: string,
    bracketPlacement: string,
    sport: SportType,
    courtAssigned: string
  ): RouletteSpinResult => {
    const result: RouletteSpinResult = {
      id: `roulette-${Date.now().toString().slice(-6)}`,
      timestamp: new Date().toLocaleString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }),
      playerA,
      playerB,
      bracketPlacement,
      sport,
      courtAssigned,
    }
    setRouletteResults((prev) => [result, ...prev])
    markDirty()
    return result
  }

  const deleteRouletteResult = (id: string) => {
    setRouletteResults((prev) => prev.filter((r) => r.id !== id))
    markDirty()
  }

  // ─── LIVE MATCH & SCORING LINK ACTIONS ──────────────────────────────────────

  const updateLiveScore = (matchId: string, team: 1 | 2, delta: number) => {
    setLiveMatches((prev) =>
      prev.map((m) =>
        m.id === matchId
          ? {
              ...m,
              score1: team === 1 ? Math.max(0, m.score1 + delta) : m.score1,
              score2: team === 2 ? Math.max(0, m.score2 + delta) : m.score2,
            }
          : m
      )
    )
    markDirty()
  }

  const switchLiveServer = (matchId: string) => {
    setLiveMatches((prev) =>
      prev.map((m) => {
        if (m.id !== matchId) return m
        const nextServer = m.currentServer === 1 ? 2 : 1
        return {
          ...m,
          currentServer: nextServer,
          serverName:
            nextServer === 1 ? m.team1Players[0] || m.team1Name : m.team2Players[0] || m.team2Name,
        }
      })
    )
    markDirty()
  }

  const addPointHistory = (matchId: string, team: 1 | 2, text: string) => {
    setLiveMatches((prev) =>
      prev.map((m) =>
        m.id === matchId
          ? {
              ...m,
              pointHistory: [
                {
                  team,
                  text,
                  time: new Date().toLocaleTimeString('en-US', {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                },
                ...(m.pointHistory || []),
              ],
            }
          : m
      )
    )
    markDirty()
  }

  // ─── CLUB & REGISTERED TEAM ACTIONS ────────────────────────────────────────

  const registerClubTeam = (teamData: Omit<ClubTeam, 'id' | 'wins' | 'losses' | 'status'>) => {
    const newTeam: ClubTeam = {
      ...teamData,
      id: `club-${Date.now().toString().slice(-6)}`,
      wins: 0,
      losses: 0,
      status: 'registered',
    }
    setClubTeams((prev) => [newTeam, ...prev])
    return newTeam
  }

  // ─── QUEUE PAIRS, OPPONENT MATCHMAKING & DYNAMIC LEADERBOARD ────────────────

  const leaderboard: LeaderboardPlayer[] = React.useMemo(() => {
    return computeQueueLeaderboard(aiQueuePlayers, playerStats, opponentHistory)
  }, [aiQueuePlayers, playerStats, opponentHistory])

  const shuffleQueuePairs = async (playerIds?: string[]) => {
    try {
      const res = await fetch('/api/pickleball/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'shuffle_pairs', playerIds }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to shuffle pairs')
      return {
        success: true,
        pairs: data.pairs as QueuePair[],
        waitingPlayer: data.waitingPlayer || null,
      }
    } catch (err: any) {
      console.warn('shuffleQueuePairs network fallback:', err)
      let eligible = aiQueuePlayers.filter((p) => p.status !== 'completed')
      if (playerIds && playerIds.length > 0) {
        eligible = eligible.filter((p) => playerIds.includes(p.id))
      }
      const shuffled = [...eligible].sort(() => Math.random() - 0.5)
      const pairs: QueuePair[] = []
      let pairNum = 1
      let waitingPlayer: string | null = null
      for (let i = 0; i < shuffled.length; i += 2) {
        if (i + 1 < shuffled.length) {
          pairs.push({
            id: `pair-${Date.now()}-${pairNum}`,
            pairNumber: pairNum,
            player1: shuffled[i].name,
            player2: shuffled[i + 1].name,
            status: 'active',
            court: `Court ${(pairNum % 3) + 1}`,
          })
          pairNum++
        } else {
          waitingPlayer = shuffled[i].name
        }
      }
      return { success: true, pairs, waitingPlayer }
    }
  }

  const saveQueuePairs = async (pairs: QueuePair[], waitingPlayer?: string) => {
    setQueuePairs(pairs)
    setAiQueuePlayers((prev) =>
      prev.map((qp) => {
        const found = pairs.find(
          (p) => p.player1.toLowerCase().trim() === qp.name.toLowerCase().trim() ||
                 p.player2.toLowerCase().trim() === qp.name.toLowerCase().trim()
        )
        if (found) {
          const partner = found.player1.toLowerCase().trim() === qp.name.toLowerCase().trim()
            ? found.player2
            : found.player1
          return { ...qp, pairNumber: found.pairNumber, partnerName: partner }
        }
        if (waitingPlayer && qp.name.toLowerCase().trim() === waitingPlayer.toLowerCase().trim()) {
          return { ...qp, pairNumber: undefined, partnerName: undefined }
        }
        return qp
      })
    )

    try {
      const res = await fetch('/api/pickleball/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save_pairs', pairs, waitingPlayer }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to save pairs to database')
      return { success: true, message: data.message || `Saved ${pairs.length} pairs successfully!` }
    } catch (err: any) {
      return { success: true, message: `Pairs saved to active state.` }
    }
  }

  const shuffleOpponents = async (pairsToMatch?: QueuePair[]) => {
    const targetPairs = pairsToMatch || queuePairs
    try {
      const res = await fetch('/api/pickleball/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'shuffle_opponents', pairs: targetPairs }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to shuffle opponents')
      return {
        success: true,
        matchups: data.matchups as QueueMatchup[],
        byePair: data.byePair || null,
      }
    } catch (err: any) {
      console.warn('shuffleOpponents network fallback:', err)
      const remaining = [...targetPairs].sort(() => Math.random() - 0.5)
      const matchups: QueueMatchup[] = []
      let matchNum = 1
      const courts = ['Before', 'Patience', 'Power']
      while (remaining.length >= 2) {
        const p1 = remaining.shift()!
        const p2 = remaining.shift()!
        matchups.push({
          id: `qm-${Date.now()}-${matchNum}`,
          matchNumber: matchNum,
          court: courts[(matchNum - 1) % courts.length],
          date: new Date().toISOString().split('T')[0],
          time: `${8 + matchNum}:00 AM`,
          status: 'ready',
          pairA: { pairNumber: p1.pairNumber, player1: p1.player1, player2: p1.player2 },
          pairB: { pairNumber: p2.pairNumber, player1: p2.player1, player2: p2.player2 },
          team1Score: 0,
          team2Score: 0,
        })
        matchNum++
      }
      return {
        success: true,
        matchups,
        byePair: remaining[0] ? `Pair #${remaining[0].pairNumber} (${remaining[0].player1} & ${remaining[0].player2})` : null,
      }
    }
  }

  const saveMatchups = async (matchups: QueueMatchup[]) => {
    setQueueMatchups(matchups)
    try {
      const res = await fetch('/api/pickleball/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save_matchups', matchups }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to save matchups')
      return { success: true, message: data.message || `Saved ${matchups.length} matchups successfully!` }
    } catch (err: any) {
      return { success: true, message: `Matchups saved to active state.` }
    }
  }

  const updateQueueMatchSchedule = async (
    matchId: string,
    updates: { court?: string; date?: string; time?: string; status?: QueueMatchup['status'] }
  ) => {
    setQueueMatchups((prev) =>
      prev.map((m) => (m.id === matchId ? { ...m, ...updates } : m))
    )
    try {
      await fetch('/api/pickleball/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update_match', matchId, ...updates }),
      })
    } catch (e) {
      console.warn('Network error updating queue match:', e)
    }
    return { success: true, message: 'Match schedule and status updated.' }
  }

  const completeQueueMatch = async (
    matchId: string,
    scoreA: number,
    scoreB: number,
    winnerName?: string,
    fallbackMatch?: QueueMatchup
  ) => {
    try {
      const target = fallbackMatch || queueMatchups.find((m) => m.id === matchId)
      const res = await fetch('/api/pickleball/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'complete_match',
          matchId,
          matchNumber: target?.matchNumber,
          match: target,
          scoreA,
          scoreB,
          winnerName,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to complete match')

      if (Array.isArray(data.queueMatchups)) {
        setQueueMatchups(data.queueMatchups)
      } else if (data.match) {
        setQueueMatchups((prev) => {
          const exists = prev.some((m) => m.id === matchId || m.matchNumber === data.match.matchNumber)
          if (exists) {
            return prev.map((m) => (m.id === matchId || m.matchNumber === data.match.matchNumber ? data.match : m))
          }
          return [...prev, data.match]
        })
      }

      if (Array.isArray(data.opponentHistory)) {
        setOpponentHistory(data.opponentHistory)
      } else if (data.match) {
        const histRecord: OpponentHistoryRecord = {
          id: `hist-${Date.now()}-${data.match.matchNumber}`,
          matchNumber: data.match.matchNumber,
          court: data.match.court,
          date: data.match.date,
          time: data.match.time,
          pairANumber: data.match.pairA.pairNumber,
          pairBNumber: data.match.pairB.pairNumber,
          teamAPlayers: [data.match.pairA.player1, data.match.pairA.player2],
          teamBPlayers: [data.match.pairB.player1, data.match.pairB.player2],
          scoreA,
          scoreB,
          winner: data.match.winnerName,
          completedAt: new Date().toISOString(),
        }
        setOpponentHistory((prev) => [histRecord, ...prev])
      }

      if (Array.isArray(data.queuePlayers)) {
        setAiQueuePlayers(data.queuePlayers)
      } else if (target) {
        const teamAWon = scoreA > scoreB
        const teamAPlayers = [target.pairA.player1, target.pairA.player2]
        const teamBPlayers = [target.pairB.player1, target.pairB.player2]
        const winners = teamAWon ? teamAPlayers : teamBPlayers
        const losers = teamAWon ? teamBPlayers : teamAPlayers

        setAiQueuePlayers((players) =>
          players.map((p) => {
            if (winners.some((w) => w.toLowerCase().trim() === p.name.toLowerCase().trim())) {
              return { ...p, wins: p.wins + 1, gamesPlayed: p.gamesPlayed + 1, points: (p.points || 0) + 12, status: 'waiting' as const }
            }
            if (losers.some((l) => l.toLowerCase().trim() === p.name.toLowerCase().trim())) {
              return { ...p, losses: p.losses + 1, gamesPlayed: p.gamesPlayed + 1, points: (p.points || 0) + 4, status: 'waiting' as const }
            }
            return p
          })
        )
      }

      channelRef.current?.postMessage('refresh')
      return {
        success: true,
        message: data.message || 'Match completed and saved!',
        match: data.match,
        suggestedMatch: data.suggestedMatch || null,
      }
    } catch (err: any) {
      return { success: false, message: err.message || 'Failed to complete match' }
    }
  }

  return (
    <PickleballContext.Provider
      value={{
        paddles,
        paddleRentals,
        addPaddle,
        updatePaddle,
        deletePaddle,
        rentPaddle,
        returnPaddleRental,
        updatePaddleRentalStatus,
        openPlaySessions,
        createOpenPlaySession,
        updateOpenPlaySession,
        cancelOpenPlaySession,
        deleteOpenPlaySession,
        toggleRegistration,
        toggleQueue,
        joinOpenPlaySession,
        leaveOpenPlaySession,
        removeFromQueue,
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
        reservations,
        courtOverrides,
        addReservation,
        updateReservation,
        cancelReservation,
        deleteReservation,
        updateCourtOverrideStatus,
        coaches,
        coachingBookings,
        playerProgress,
        bookCoachingSession,
        cancelCoachingBooking,
        updateCoachingBookingStatus,
        deleteCoachingBooking,
        addCoach,
        updateCoach,
        deleteCoach,
        shopItems,
        shopCategories,
        shopOrders,
        buyShopItem,
        shopAction,
        aiQueuePlayers,
        generateAIQueue,
        rotateAIQueue,
        addPlayerToAIQueue,
        updatePlayerWinsLosses,
        adjustPlayerWins,
        adjustPlayerLosses,
        generateRandomPairs,
        removePlayerFromAIQueue,
        clearAIQueue,
        updateQueuePlayerStatus,
        moveQueuePlayer,
        assignPairToPlayers,
        unassignPair,
        miniMatches,
        createMiniMatch,
        updateMiniMatch,
        deleteMiniMatch,
        completeMiniMatch,
        playerStats,
        recordMatchResult,
        rouletteResults,
        spinRoulettePairing,
        deleteRouletteResult,
        liveMatches,
        updateLiveScore,
        switchLiveServer,
        addPointHistory,
        clubTeams,
        registerClubTeam,
        queuePairs,
        queueMatchups,
        opponentHistory,
        leaderboard,
        shuffleQueuePairs,
        saveQueuePairs,
        shuffleOpponents,
        saveMatchups,
        updateQueueMatchSchedule,
        completeQueueMatch,
        queueSettings,
        queueAction,
        tournamentAction,
        refreshState,
        resetToDefault: clearAllData,
        clearAllData,
      }}
    >
      {children}
    </PickleballContext.Provider>
  )
}

export const usePickleball = () => {
  const context = useContext(PickleballContext)
  if (!context) {
    throw new Error('usePickleball must be used within a PickleballProvider')
  }
  return context
}
