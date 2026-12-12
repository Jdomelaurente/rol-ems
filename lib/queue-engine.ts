import {
  AIQueuePlayer,
  LeaderboardPlayer,
  OpponentHistoryRecord,
  QUEUE_SKILL_LEVELS,
  QueueMatchup,
  QueuePair,
  QueuePairingMode,
  QueueSettings,
  QueueSkillLevel,
  getPickleballCourtName,
  getPickleballCourtNames,
} from './data'

export const DEFAULT_QUEUE_SETTINGS: QueueSettings = {
  pairingMode: 'mix',
  courtCount: 3,
  pointsToWin: 11,
  winByTwo: true,
  balanceByLevel: true,
}

export const SKILL_WEIGHT: Record<QueueSkillLevel, number> = {
  Beginner: 1,
  Intermediate: 2,
  Advanced: 3,
  Pro: 4,
}

export function normalizeSkillLevel(level?: string | null): QueueSkillLevel {
  const clean = (level || '').trim().toLowerCase()
  if (clean === 'beginner') return 'Beginner'
  if (clean === 'advanced') return 'Advanced'
  if (clean === 'pro') return 'Pro'
  return 'Intermediate'
}

export function getSkillBadgeClasses(level?: string | null): string {
  const norm = normalizeSkillLevel(level)
  switch (norm) {
    case 'Beginner':
      return 'bg-sky-100 text-sky-900 border-sky-300'
    case 'Intermediate':
      return 'bg-amber-100 text-amber-900 border-amber-300'
    case 'Advanced':
      return 'bg-purple-100 text-purple-900 border-purple-300'
    case 'Pro':
      return 'bg-rose-100 text-rose-900 border-rose-300'
  }
}

function normName(name?: string | null): string {
  return (name || '').trim().toLowerCase()
}

export function validateQueueScore(
  scoreA: number,
  scoreB: number,
  settings: Partial<QueueSettings> = DEFAULT_QUEUE_SETTINGS
): { valid: boolean; error?: string } {
  const pts = Math.max(1, Number(settings.pointsToWin) || 11)
  const winByTwo = settings.winByTwo !== false

  if (!Number.isInteger(scoreA) || !Number.isInteger(scoreB) || scoreA < 0 || scoreB < 0) {
    return { valid: false, error: 'Scores must be valid non-negative whole numbers.' }
  }
  if (scoreA === scoreB) {
    return { valid: false, error: 'Match score cannot be a tie. A winner must be decided.' }
  }
  const hi = Math.max(scoreA, scoreB)
  const lo = Math.min(scoreA, scoreB)
  if (hi < pts) {
    return { valid: false, error: `Winning score must be at least ${pts} points.` }
  }
  if (winByTwo && hi - lo < 2) {
    return { valid: false, error: `Win-by-2 is ON: winner must lead by at least 2 points (e.g. ${pts}-${pts - 2} or ${lo + 2}-${lo}).` }
  }
  return { valid: true }
}

/**
 * Computes historical encounter stats between two pairs / teams,
 * plus whether they played each other in the most recent match (back-to-back).
 */
export function getHistoricalEncounterScore(
  pairA: { player1: string; player2: string },
  pairB: { player1: string; player2: string },
  history: OpponentHistoryRecord[]
): { count: number; lastTimestamp: number; isBackToBack: boolean } {
  let count = 0
  let lastTimestamp = 0
  let isBackToBack = false

  const playersA = [normName(pairA.player1), normName(pairA.player2)]
  const playersB = [normName(pairB.player1), normName(pairB.player2)]

  const sortedHistory = [...history].sort(
    (a, b) => new Date(b.completedAt || b.date).getTime() - new Date(a.completedAt || a.date).getTime()
  )

  for (let idx = 0; idx < sortedHistory.length; idx++) {
    const record = sortedHistory[idx]
    const teamAPlayers = (record.teamAPlayers || []).map(normName)
    const teamBPlayers = (record.teamBPlayers || []).map(normName)

    const aInA = playersA.filter((p) => teamAPlayers.includes(p)).length
    const aInB = playersA.filter((p) => teamBPlayers.includes(p)).length
    const bInA = playersB.filter((p) => teamAPlayers.includes(p)).length
    const bInB = playersB.filter((p) => teamBPlayers.includes(p)).length

    if ((aInA > 0 && bInB > 0) || (aInB > 0 && bInA > 0)) {
      count += (aInA === 2 && bInB === 2) || (aInB === 2 && bInA === 2) ? 2 : 1
      const t = new Date(record.completedAt || record.date).getTime()
      if (t > lastTimestamp) lastTimestamp = t
      if (idx < 3) isBackToBack = true
    }
  }

  return { count, lastTimestamp, isBackToBack }
}

export function getPartnerEncounterInfo(
  playerA: string,
  playerB: string,
  history: OpponentHistoryRecord[]
): { count: number; isBackToBack: boolean } {
  const a = normName(playerA)
  const b = normName(playerB)
  let count = 0
  let isBackToBack = false

  const sortedHistory = [...history].sort(
    (aRec, bRec) =>
      new Date(bRec.completedAt || bRec.date).getTime() - new Date(aRec.completedAt || aRec.date).getTime()
  )

  // Track the last partner seen for player A and player B
  let lastPartnerA: string | null = null
  let lastPartnerB: string | null = null

  for (const record of sortedHistory) {
    const tA = (record.teamAPlayers || []).map(normName)
    const tB = (record.teamBPlayers || []).map(normName)

    if (lastPartnerA === null) {
      if (tA.includes(a)) lastPartnerA = tA.find((p) => p !== a) || null
      else if (tB.includes(a)) lastPartnerA = tB.find((p) => p !== a) || null
    }
    if (lastPartnerB === null) {
      if (tA.includes(b)) lastPartnerB = tA.find((p) => p !== b) || null
      else if (tB.includes(b)) lastPartnerB = tB.find((p) => p !== b) || null
    }

    if ((tA.includes(a) && tA.includes(b)) || (tB.includes(a) && tB.includes(b))) {
      count++
    }
  }

  if (lastPartnerA === b || lastPartnerB === a) {
    isBackToBack = true
  }

  return { count, isBackToBack }
}

function getEffectiveGamesPlayed(player: AIQueuePlayer): number {
  return typeof player.gamesPlayed === 'number'
    ? Math.max(player.gamesPlayed, (player.wins || 0) + (player.losses || 0))
    : (player.wins || 0) + (player.losses || 0)
}

/**
 * Sorts players fairly: fewest games played first, random jitter among equals.
 */
export function sortPlayersByFairness(players: AIQueuePlayer[]): AIQueuePlayer[] {
  const jitter = new Map<string, number>()
  players.forEach((p) => jitter.set(p.id, Math.random()))

  return [...players].sort((a, b) => {
    const ga = getEffectiveGamesPlayed(a)
    const gb = getEffectiveGamesPlayed(b)
    if (ga !== gb) return ga - gb
    return (jitter.get(a.id) || 0) - (jitter.get(b.id) || 0)
  })
}

/**
 * Generates partner teams (pairs) from eligible players.
 * Prioritizes players with fewest games played, avoids repeat partners,
 * and supports skill-level balancing (e.g. Advanced + Beginner).
 */
export function generatePairsFromPlayers(
  players: AIQueuePlayer[],
  history: OpponentHistoryRecord[],
  options?: {
    balanceByLevel?: boolean
    respectFixedPartners?: boolean
    courtCount?: number
  }
): { pairs: QueuePair[]; waitingPlayer: AIQueuePlayer | null } {
  const balanceByLevel = options?.balanceByLevel ?? true
  const respectFixedPartners = options?.respectFixedPartners ?? false
  const courtCount = Math.max(1, options?.courtCount || 3)

  const eligible = players.filter((p) => p.status !== 'resting')
  if (eligible.length < 2) {
    return { pairs: [], waitingPlayer: eligible[0] || null }
  }

  const ordered = sortPlayersByFairness(eligible)
  const usedIds = new Set<string>()
  const pairs: QueuePair[] = []
  let pairNum = 1

  // 1. Honor explicit fixedPartner links if requested (Fixed Mode)
  if (respectFixedPartners) {
    for (const p of ordered) {
      if (usedIds.has(p.id) || !p.fixedPartner) continue
      const partner = ordered.find(
        (cand) => !usedIds.has(cand.id) && cand.id !== p.id && normName(cand.name) === normName(p.fixedPartner)
      )
      if (partner) {
        pairs.push({
          id: `pair-${Date.now()}-${pairNum}`,
          pairNumber: pairNum,
          player1: p.name,
          player2: partner.name,
          status: 'active',
          court: getPickleballCourtName((pairNum - 1) % courtCount),
          createdAt: new Date().toISOString(),
        })
        usedIds.add(p.id)
        usedIds.add(partner.id)
        pairNum++
      }
    }
  }

  // 2. Pair remaining players using fairness + repeat-partner avoidance (+ level balance if enabled)
  const remaining = ordered.filter((p) => !usedIds.has(p.id))

  // Target combined weight ~5 (Pro(4)+Beginner(1) or Advanced(3)+Intermediate(2))
  const targetTeamSkill = 5

  while (remaining.length >= 2) {
    const p1 = remaining.shift()!
    let bestIdx = 0
    let bestScore = Infinity

    for (let i = 0; i < remaining.length; i++) {
      const p2 = remaining[i]
      const partnerHist = getPartnerEncounterInfo(p1.name, p2.name, history)
      let penalty = 0
      if (partnerHist.isBackToBack) penalty += 1000
      penalty += partnerHist.count * 200
      // Fair games proximity penalty so low-game players group cleanly
      penalty += Math.abs(getEffectiveGamesPlayed(p1) - getEffectiveGamesPlayed(p2)) * 25

      if (balanceByLevel) {
        const w1 = SKILL_WEIGHT[normalizeSkillLevel(p1.skillLevel)]
        const w2 = SKILL_WEIGHT[normalizeSkillLevel(p2.skillLevel)]
        penalty += Math.abs(w1 + w2 - targetTeamSkill) * 40
      }

      if (penalty < bestScore) {
        bestScore = penalty
        bestIdx = i
      }
    }

    const [p2] = remaining.splice(bestIdx, 1)
    pairs.push({
      id: `pair-${Date.now()}-${pairNum}`,
      pairNumber: pairNum,
      player1: p1.name,
      player2: p2.name,
      status: 'active',
      court: getPickleballCourtName((pairNum - 1) % courtCount),
      createdAt: new Date().toISOString(),
    })
    pairNum++
  }

  return { pairs, waitingPlayer: remaining[0] || null }
}

/**
 * Matches existing pairs against opponents, prioritizing pairs with fewest
 * games played and minimizing back-to-back/historical opponent repeats.
 */
export function generateMatchupsFromPairs(
  pairs: QueuePair[],
  players: AIQueuePlayer[],
  history: OpponentHistoryRecord[],
  options?: {
    courtCount?: number
    pairingMode?: QueuePairingMode
    balanceByLevel?: boolean
    startMatchNumber?: number
    preferredCourts?: string[]
  }
): { matchups: QueueMatchup[]; byePair: QueuePair | null } {
  if (pairs.length < 2) {
    return { matchups: [], byePair: pairs[0] || null }
  }

  const courtCount = Math.max(1, options?.courtCount || 3)
  const pairingMode = options?.pairingMode || 'fixed'
  const balanceByLevel = options?.balanceByLevel ?? true
  const playerMap = new Map<string, AIQueuePlayer>()
  players.forEach((p) => playerMap.set(normName(p.name), p))

  const getPairGames = (pair: QueuePair) => {
    const p1 = playerMap.get(normName(pair.player1))
    const p2 = playerMap.get(normName(pair.player2))
    const g1 = p1 ? getEffectiveGamesPlayed(p1) : 0
    const g2 = p2 ? getEffectiveGamesPlayed(p2) : 0
    return (g1 + g2) / 2
  }

  const getPairSkill = (pair: QueuePair) => {
    const w1 = SKILL_WEIGHT[normalizeSkillLevel(playerMap.get(normName(pair.player1))?.skillLevel)]
    const w2 = SKILL_WEIGHT[normalizeSkillLevel(playerMap.get(normName(pair.player2))?.skillLevel)]
    return w1 + w2
  }

  // Sort pairs fairly: fewest games played first, slight random jitter on ties
  const jitter = new Map<string, number>()
  pairs.forEach((p) => jitter.set(p.id, Math.random()))
  const pool = [...pairs].sort((a, b) => {
    const diff = getPairGames(a) - getPairGames(b)
    if (Math.abs(diff) > 0.01) return diff
    return (jitter.get(a.id) || 0) - (jitter.get(b.id) || 0)
  })

  const matchups: QueueMatchup[] = []
  let matchNumber = options?.startMatchNumber || 1
  const today = new Date().toISOString().split('T')[0]
  const courts =
    options?.preferredCourts && options.preferredCourts.length > 0
      ? options.preferredCourts
      : getPickleballCourtNames(courtCount)

  while (pool.length >= 2) {
    const pair1 = pool.shift()!
    let bestOpponentIdx = 0
    let bestPenalty = Infinity

    for (let i = 0; i < pool.length; i++) {
      const candidate = pool[i]
      const enc = getHistoricalEncounterScore(pair1, candidate, history)
      let penalty = 0
      if (enc.isBackToBack) penalty += 1000
      penalty += enc.count * 150
      if (balanceByLevel) {
        penalty += Math.abs(getPairSkill(pair1) - getPairSkill(candidate)) * 45
      }
      // Slight preference to match teams with similar game count
      penalty += Math.abs(getPairGames(pair1) - getPairGames(candidate)) * 20

      if (penalty < bestPenalty) {
        bestPenalty = penalty
        bestOpponentIdx = i
      }
    }

    const [pair2] = pool.splice(bestOpponentIdx, 1)
    const court = courts[(matchNumber - 1) % courts.length]
    const nowTime = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

    matchups.push({
      id: `qm-${Date.now()}-${matchNumber}-${Math.floor(Math.random() * 1000)}`,
      matchNumber,
      court,
      date: today,
      time: nowTime,
      pairingMode,
      status: 'ready',
      pairA: {
        pairNumber: pair1.pairNumber,
        player1: pair1.player1,
        player2: pair1.player2,
      },
      pairB: {
        pairNumber: pair2.pairNumber,
        player1: pair2.player1,
        player2: pair2.player2,
      },
      team1Score: 0,
      team2Score: 0,
    })
    matchNumber++
  }

  return { matchups, byePair: pool[0] || null }
}

/**
 * Generates optimized 4-player Mix Mode matchups from active waiting players.
 * Prioritizes fewest games played, avoids repeat partners & opponents back-to-back,
 * and balances team skill levels when balanceByLevel is true.
 */
export function generateMixRound(
  players: AIQueuePlayer[],
  history: OpponentHistoryRecord[],
  options?: {
    courtCount?: number
    balanceByLevel?: boolean
    startMatchNumber?: number
    maxMatches?: number
    preferredCourts?: string[]
  }
): { pairs: QueuePair[]; matchups: QueueMatchup[]; waitingPlayers: AIQueuePlayer[] } {
  const courtCount = Math.max(1, options?.courtCount || 3)
  const balanceByLevel = options?.balanceByLevel ?? true
  const eligible = sortPlayersByFairness(players.filter((p) => p.status !== 'resting'))

  const maxMatches = options?.maxMatches ?? Math.floor(eligible.length / 4)
  const countToTake = Math.min(Math.floor(eligible.length / 4) * 4, maxMatches * 4)
  const selected = eligible.slice(0, countToTake)
  const waitingPlayers = eligible.slice(countToTake)

  const pairs: QueuePair[] = []
  const matchups: QueueMatchup[] = []
  let pairNum = 1
  let matchNumber = options?.startMatchNumber || 1
  const today = new Date().toISOString().split('T')[0]
  const courts =
    options?.preferredCourts && options.preferredCourts.length > 0
      ? options.preferredCourts
      : getPickleballCourtNames(courtCount)

  for (let i = 0; i + 3 < selected.length; i += 4) {
    const group = selected.slice(i, i + 4)
    const splits: Array<[[AIQueuePlayer, AIQueuePlayer], [AIQueuePlayer, AIQueuePlayer]]> = [
      [
        [group[0], group[1]],
        [group[2], group[3]],
      ],
      [
        [group[0], group[2]],
        [group[1], group[3]],
      ],
      [
        [group[0], group[3]],
        [group[1], group[2]],
      ],
    ]

    let bestSplit = splits[0]
    let bestScore = Infinity

    for (const split of splits) {
      const [tA, tB] = split
      const partA = getPartnerEncounterInfo(tA[0].name, tA[1].name, history)
      const partB = getPartnerEncounterInfo(tB[0].name, tB[1].name, history)
      const enc = getHistoricalEncounterScore(
        { player1: tA[0].name, player2: tA[1].name },
        { player1: tB[0].name, player2: tB[1].name },
        history
      )

      let penalty = 0
      if (partA.isBackToBack) penalty += 1000
      if (partB.isBackToBack) penalty += 1000
      penalty += (partA.count + partB.count) * 200
      if (enc.isBackToBack) penalty += 300
      penalty += enc.count * 40

      if (balanceByLevel) {
        const sA = SKILL_WEIGHT[normalizeSkillLevel(tA[0].skillLevel)] + SKILL_WEIGHT[normalizeSkillLevel(tA[1].skillLevel)]
        const sB = SKILL_WEIGHT[normalizeSkillLevel(tB[0].skillLevel)] + SKILL_WEIGHT[normalizeSkillLevel(tB[1].skillLevel)]
        penalty += Math.abs(sA - sB) * 80
      }

      if (penalty < bestScore) {
        bestScore = penalty
        bestSplit = split
      }
    }

    const [teamA, teamB] = bestSplit
    const pairA: QueuePair = {
      id: `pair-${Date.now()}-${pairNum}`,
      pairNumber: pairNum++,
      player1: teamA[0].name,
      player2: teamA[1].name,
      status: 'active',
      court: courts[(matchNumber - 1) % courts.length],
      createdAt: new Date().toISOString(),
    }
    const pairB: QueuePair = {
      id: `pair-${Date.now()}-${pairNum}`,
      pairNumber: pairNum++,
      player1: teamB[0].name,
      player2: teamB[1].name,
      status: 'active',
      court: courts[(matchNumber - 1) % courts.length],
      createdAt: new Date().toISOString(),
    }
    pairs.push(pairA, pairB)

    matchups.push({
      id: `qm-${Date.now()}-${matchNumber}-${Math.floor(Math.random() * 1000)}`,
      matchNumber,
      court: courts[(matchNumber - 1) % courts.length],
      date: today,
      time: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
      pairingMode: 'mix',
      status: 'ready',
      pairA: { pairNumber: pairA.pairNumber, player1: pairA.player1, player2: pairA.player2 },
      pairB: { pairNumber: pairB.pairNumber, player1: pairB.player1, player2: pairB.player2 },
      team1Score: 0,
      team2Score: 0,
    })
    matchNumber++
  }

  return { pairs, matchups, waitingPlayers }
}

/**
 * Generates or promotes the next single match for an open court,
 * returning both the created/updated match or a preview suggestion.
 */
export function buildSuggestedNextMatch(
  players: AIQueuePlayer[],
  pairs: QueuePair[],
  existingMatchups: QueueMatchup[],
  history: OpponentHistoryRecord[],
  settings: QueueSettings,
  courtName?: string
): QueueMatchup | null {
  const busyNames = new Set<string>()
  existingMatchups
    .filter((m) => m.status === 'ongoing')
    .forEach((m) => {
      busyNames.add(normName(m.pairA.player1))
      busyNames.add(normName(m.pairA.player2))
      busyNames.add(normName(m.pairB.player1))
      busyNames.add(normName(m.pairB.player2))
    })

  const maxMatchNum = existingMatchups.reduce((acc, m) => Math.max(acc, m.matchNumber || 0), 0)
  const nextNum = maxMatchNum + 1
  const targetCourt = courtName || 'Before'

  if (settings.pairingMode === 'fixed') {
    const eligiblePairs = pairs.filter((pair) => {
      const p1 = players.find((pl) => normName(pl.name) === normName(pair.player1))
      const p2 = players.find((pl) => normName(pl.name) === normName(pair.player2))
      if (!p1 || !p2) return false
      if (p1.status === 'resting' || p2.status === 'resting') return false
      if (busyNames.has(normName(p1.name)) || busyNames.has(normName(p2.name))) return false
      return true
    })

    if (eligiblePairs.length < 2) return null

    const { matchups } = generateMatchupsFromPairs(eligiblePairs, players, history, {
      courtCount: settings.courtCount,
      pairingMode: 'fixed',
      balanceByLevel: settings.balanceByLevel,
      startMatchNumber: nextNum,
      preferredCourts: [targetCourt],
    })
    return matchups[0] || null
  }

  // Mix Pairing
  const eligiblePlayers = players.filter(
    (p) => p.status !== 'resting' && !busyNames.has(normName(p.name))
  )
  if (eligiblePlayers.length < 4) return null

  const { matchups } = generateMixRound(eligiblePlayers, history, {
    courtCount: settings.courtCount,
    balanceByLevel: settings.balanceByLevel,
    startMatchNumber: nextNum,
    maxMatches: 1,
    preferredCourts: [targetCourt],
  })
  return matchups[0] || null
}

/**
 * Computes Leaderboard ranked strictly by:
 * 1. Wins (descending)
 * 2. Win Rate % (descending)
 * 3. Point Difference (descending)
 * 4. Points For (descending)
 */
export function computeQueueLeaderboard(
  queuePlayers: AIQueuePlayer[],
  playerStats: any[],
  history: OpponentHistoryRecord[],
  levelFilter?: QueueSkillLevel | 'ALL'
): LeaderboardPlayer[] {
  const map = new Map<
    string,
    {
      id: string
      name: string
      skillLevel: QueueSkillLevel
      wins: number
      losses: number
      pointsFor: number
      pointsAgainst: number
      points: number
      rating: number
    }
  >()

  // Aggregate PF/PA directly from completed opponentHistory where available
  const historyAgg = new Map<string, { wins: number; losses: number; pf: number; pa: number }>()
  for (const rec of history) {
    const teamAWon = rec.scoreA > rec.scoreB
    for (const name of rec.teamAPlayers || []) {
      const k = normName(name)
      const cur = historyAgg.get(k) || { wins: 0, losses: 0, pf: 0, pa: 0 }
      cur.pf += rec.scoreA || 0
      cur.pa += rec.scoreB || 0
      if (teamAWon) cur.wins += 1
      else cur.losses += 1
      historyAgg.set(k, cur)
    }
    for (const name of rec.teamBPlayers || []) {
      const k = normName(name)
      const cur = historyAgg.get(k) || { wins: 0, losses: 0, pf: 0, pa: 0 }
      cur.pf += rec.scoreB || 0
      cur.pa += rec.scoreA || 0
      if (!teamAWon) cur.wins += 1
      else cur.losses += 1
      historyAgg.set(k, cur)
    }
  }

  queuePlayers.forEach((qp) => {
    if (!qp || !qp.name) return
    const key = normName(qp.name)
    const agg = historyAgg.get(key)
    const wins = qp.wins || 0
    const losses = qp.losses || 0
    const pts = qp.points !== undefined ? qp.points : wins * 12 + losses * 4
    const pointsFor = qp.pointsFor !== undefined ? qp.pointsFor : agg?.pf || 0
    const pointsAgainst = qp.pointsAgainst !== undefined ? qp.pointsAgainst : agg?.pa || 0
    map.set(key, {
      id: qp.id,
      name: qp.name.trim(),
      skillLevel: normalizeSkillLevel(qp.skillLevel),
      wins,
      losses,
      pointsFor,
      pointsAgainst,
      points: pts,
      rating: qp.skillLevel === 'Pro' ? 4.8 : qp.skillLevel === 'Advanced' ? 4.2 : qp.skillLevel === 'Beginner' ? 2.8 : 3.5,
    })
  })

  playerStats.forEach((ps) => {
    if (!ps || !ps.name) return
    const key = normName(ps.name)
    const existing = map.get(key)
    const agg = historyAgg.get(key)
    const pts = ps.points !== undefined ? ps.points : (ps.wins || 0) * 12 + (ps.losses || 0) * 4
    if (!existing) {
      map.set(key, {
        id: ps.id || `ply-${key.replace(/[^a-z0-9]/g, '-')}`,
        name: ps.name.trim(),
        skillLevel: normalizeSkillLevel(ps.skillLevel),
        wins: ps.wins || 0,
        losses: ps.losses || 0,
        pointsFor: ps.pointsFor ?? agg?.pf ?? 0,
        pointsAgainst: ps.pointsAgainst ?? agg?.pa ?? 0,
        points: pts,
        rating: ps.rating || 3.5,
      })
    } else {
      existing.wins = Math.max(existing.wins, ps.wins || 0)
      existing.losses = Math.max(existing.losses, ps.losses || 0)
      existing.points = Math.max(existing.points, pts)
      existing.rating = ps.rating || existing.rating
      if (ps.skillLevel && !existing.skillLevel) {
        existing.skillLevel = normalizeSkillLevel(ps.skillLevel)
      }
    }
  })

  let list: LeaderboardPlayer[] = Array.from(map.values()).map((p) => {
    const totalMatches = p.wins + p.losses
    const winRate = totalMatches > 0 ? Number(((p.wins / totalMatches) * 100).toFixed(1)) : 0
    const pointDiff = p.pointsFor - p.pointsAgainst
    return {
      rank: 0,
      id: p.id,
      name: p.name,
      skillLevel: p.skillLevel,
      matches: totalMatches,
      wins: p.wins,
      losses: p.losses,
      pointsFor: p.pointsFor,
      pointsAgainst: p.pointsAgainst,
      pointDiff,
      points: p.points,
      winRate,
      rating: p.rating,
    }
  })

  if (levelFilter && levelFilter !== 'ALL') {
    list = list.filter((p) => p.skillLevel === levelFilter)
  }

  // Sort strictly: Wins -> Win Rate % -> Point Difference -> Points For -> Name
  list.sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins
    if (b.winRate !== a.winRate) return b.winRate - a.winRate
    const diffA = a.pointDiff ?? 0
    const diffB = b.pointDiff ?? 0
    if (diffB !== diffA) return diffB - diffA
    const pfA = a.pointsFor ?? 0
    const pfB = b.pointsFor ?? 0
    if (pfB !== pfA) return pfB - pfA
    return a.name.localeCompare(b.name)
  })

  return list.slice(0, 100).map((player, idx) => ({
    ...player,
    rank: idx + 1,
  }))
}

export function isValidQueueSkillLevel(val: string): val is QueueSkillLevel {
  return (QUEUE_SKILL_LEVELS as readonly string[]).includes(val)
}
