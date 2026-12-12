/**
 * Shared Tournament Engine for ROL-EMS Pickleball Management System
 *
 * Implements:
 * 1. Official 3 Categories (Beginner, Novice, Intermediate) × 2 Divisions (Low, High) = 6 Divisions
 * 2. Fixed Pair validation (no duplicates, no player in multiple active pairs)
 * 3. Fair Fisher-Yates Division Assignment Roulette (respects manual assignments)
 * 4. Fair Fisher-Yates Bracket Box Assignment Roulette (Brackets A, B, C...)
 * 5. Automatic Round-Robin schedule generation per independent bracket box (n*(n-1)/2 + BYEs)
 * 6. Configurable Score Validation
 * 7. Automatic Standings (3 pts win / 0 pts loss) + Deterministic Tie-Breaking (H2H → Diff → PF → Decider)
 * 8. Qualification & Next-Round Knockout Generation (SF → Finals → Champion)
 */

import {
  TournamentPair,
  TournamentBracketBox,
  TournamentScoringRules,
  BracketMatch,
  BracketRound,
  BracketStandingRow,
  BracketSlot,
  BracketSetScore,
  KnockoutTemplateType,
  TieBreakerCriterion,
  TournamentMainCategory,
  TournamentDivisionTier,
  OFFICIAL_6_DIVISIONS,
  SingleTournamentLevel,
  getPairDisplayName,
} from './data'

export const DEFAULT_SCORING_RULES: TournamentScoringRules = {
  pointsToWin: 11,
  winByTwo: true,
  allowTies: false,
  bestOf: 1,
  includeThirdPlace: true,
  tieBreakerOrder: ['wins', 'h2h', 'diff', 'pf'],
  winPoints: 3,
  lossPoints: 0,
  qualifiersPerBracket: 2,
  maxPairsPerBracket: 4,
}

export function normalizeMainCategory(input?: string): TournamentMainCategory {
  const lower = (input || '').toLowerCase()
  if (lower.includes('intermediate')) return 'Intermediate'
  if (lower.includes('novice')) return 'Novice'
  return 'Beginner'
}

export function normalizeDivisionTier(input?: string | null): TournamentDivisionTier | null {
  if (!input) return null
  const lower = input.toLowerCase()
  if (lower.includes('high')) return 'High'
  if (lower.includes('low')) return 'Low'
  return null
}

export function normalizeSingleTournamentLevel(input?: string | null): SingleTournamentLevel {
  const lower = (input || '').toLowerCase()
  const tier = normalizeDivisionTier(lower)
  const cat = normalizeMainCategory(lower)
  return (tier ? `${tier} ${cat}` : cat) as SingleTournamentLevel
}

export function resolveLevelParts(input?: string | null): {
  canonicalLevel: SingleTournamentLevel
  category: TournamentMainCategory
  division: TournamentDivisionTier | null
  divisionKey: string
} {
  const canonicalLevel = normalizeSingleTournamentLevel(input)
  const category = normalizeMainCategory(canonicalLevel)
  const division = normalizeDivisionTier(canonicalLevel)
  return {
    canonicalLevel,
    category,
    division,
    divisionKey: canonicalLevel,
  }
}

export function validatePairForTournamentLevel(
  tournamentLevel: string | undefined,
  requestedLevelOrCategory?: string | null,
  requestedDivision?: string | null
): { valid: boolean; error?: string } {
  if (!tournamentLevel) return { valid: true }
  const tLower = tournamentLevel.toLowerCase()
  // Legacy generic tournaments remain unrestricted
  if (tLower === 'open category' || tLower === 'team event') return { valid: true }

  const tParts = resolveLevelParts(tournamentLevel)
  if (!requestedLevelOrCategory && !requestedDivision) return { valid: true }

  const combinedReq = requestedDivision && normalizeDivisionTier(requestedDivision)
    ? `${normalizeDivisionTier(requestedDivision)} ${normalizeMainCategory(requestedLevelOrCategory || tParts.category)}`
    : requestedLevelOrCategory || tParts.canonicalLevel
  const pParts = resolveLevelParts(combinedReq)

  // If tournament specifies a sub-tier (e.g. Low Novice), reject pairs from High Novice or Beginner
  if (tParts.division) {
    if (pParts.category !== tParts.category || (pParts.division && pParts.division !== tParts.division)) {
      return {
        valid: false,
        error: `Level mismatch: This tournament is restricted exclusively to "${tParts.canonicalLevel}". Pair belongs to "${pParts.canonicalLevel}".`,
      }
    }
  } else {
    // If tournament is e.g. "Beginner", reject Novice/Intermediate pairs
    if (pParts.category !== tParts.category) {
      return {
        valid: false,
        error: `Level mismatch: This tournament is restricted exclusively to "${tParts.canonicalLevel}". Pair belongs to "${pParts.canonicalLevel}".`,
      }
    }
  }

  return { valid: true }
}

export function buildDivisionKey(
  category: TournamentMainCategory | string,
  division?: TournamentDivisionTier | string | null
): string | null {
  const tier = normalizeDivisionTier(division)
  if (!tier) return null
  const main = normalizeMainCategory(category)
  return `${tier} ${main}`
}

export function getDivisionsForCategory(category: TournamentMainCategory): string[] {
  return [`Low ${category}`, `High ${category}`]
}

export function isValidOfficialDivisionKey(key?: string | null): boolean {
  if (!key) return false
  return (OFFICIAL_6_DIVISIONS as readonly string[]).includes(key)
}

/**
 * Cryptographically unbiased / Fisher-Yates in-place copy shuffle.
 */
export function fisherYatesShuffle<T>(items: T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

/**
 * Validates fixed pair registration inside a tournament.
 * Prevents:
 * - Missing players or identical Player 1 / Player 2
 * - Duplicate pairs
 * - Any player appearing in multiple active pairs in the same tournament
 */
export function validateFixedPairRegistration(
  existingPairs: TournamentPair[],
  player1: string,
  player2: string,
  excludePairId?: string
): { valid: boolean; error?: string } {
  const p1 = player1.trim()
  const p2 = player2.trim()

  if (!p1 || !p2) {
    return { valid: false, error: 'Both Player 1 and Player 2 names are required.' }
  }

  const p1Lower = p1.toLowerCase()
  const p2Lower = p2.toLowerCase()

  if (p1Lower === p2Lower) {
    return { valid: false, error: 'Player 1 and Player 2 cannot be the same player.' }
  }

  for (const pair of existingPairs) {
    if (excludePairId && pair.id === excludePairId) continue
    if (pair.status === 'eliminated') continue

    const ep1 = pair.player1.trim().toLowerCase()
    const ep2 = pair.player2.trim().toLowerCase()
    const extras = (pair.extraPlayers || []).map((e) => e.trim().toLowerCase())

    // Check duplicate pair
    if ((ep1 === p1Lower && ep2 === p2Lower) || (ep1 === p2Lower && ep2 === p1Lower)) {
      return {
        valid: false,
        error: `Duplicate pair: "${p1} & ${p2}" is already registered in this tournament.`,
      }
    }

    if (ep1 === p1Lower || ep2 === p1Lower || extras.includes(p1Lower)) {
      return {
        valid: false,
        error: `Player "${p1}" is already registered in active pair "${getPairDisplayName(pair)}".`,
      }
    }

    if (ep1 === p2Lower || ep2 === p2Lower || extras.includes(p2Lower)) {
      return {
        valid: false,
        error: `Player "${p2}" is already registered in active pair "${getPairDisplayName(pair)}".`,
      }
    }
  }

  return { valid: true }
}

/**
 * Stage 1: Division Assignment Roulette
 * Randomly assigns eligible fixed pairs in a main category (Beginner / Novice / Intermediate)
 * to either Low or High division.
 * - Never separates Player 1 and Player 2.
 * - Respects manual assignments (divisionSource === 'manual' && division != null) or locked pairs.
 */
export function runDivisionAssignmentRoulette(
  pairs: TournamentPair[],
  category: TournamentMainCategory,
  options?: { includeUnlockedRoulettePairs?: boolean }
): {
  assignments: Array<{
    pairId: string
    pairLabel: string
    player1: string
    player2: string
    category: TournamentMainCategory
    division: TournamentDivisionTier
    divisionKey: string
  }>
  skippedManualCount: number
} {
  const includeUnlockedRoulette = options?.includeUnlockedRoulettePairs ?? true

  let skippedManualCount = 0
  const eligible: TournamentPair[] = []

  for (const p of pairs) {
    const pCat = normalizeMainCategory(p.category)
    if (pCat !== category) continue
    if (p.status === 'eliminated') continue

    // Respect manual division assignment or already locked division
    if (p.divisionLocked) {
      skippedManualCount++
      continue
    }
    if (p.divisionSource === 'manual' && p.division) {
      skippedManualCount++
      continue
    }
    if (!includeUnlockedRoulette && p.division) {
      skippedManualCount++
      continue
    }

    eligible.push(p)
  }

  if (eligible.length === 0) {
    return { assignments: [], skippedManualCount }
  }

  // Fair balanced distribution: shuffle pairs first, then alternate Low / High
  // starting from a random initial tier so odd counts don't bias toward Low every time.
  const shuffled = fisherYatesShuffle(eligible)
  const startWithHigh = Math.random() >= 0.5

  const assignments = shuffled.map((pair, idx) => {
    const useHigh = startWithHigh ? idx % 2 === 0 : idx % 2 === 1
    const division: TournamentDivisionTier = useHigh ? 'High' : 'Low'
    const divisionKey = `${division} ${category}`

    return {
      pairId: pair.id,
      pairLabel: getPairDisplayName(pair),
      player1: pair.player1,
      player2: pair.player2,
      category,
      division,
      divisionKey,
    }
  })

  return { assignments, skippedManualCount }
}

export function getEligiblePairsForKey(pairs: TournamentPair[], divisionKey: string): TournamentPair[] {
  const isBaseLevel = divisionKey === 'Beginner' || divisionKey === 'Novice' || divisionKey === 'Intermediate'
  return pairs.filter((p) => {
    if (p.status === 'eliminated') return false
    if (p.divisionKey === divisionKey) return true
    if (buildDivisionKey(p.category || 'Beginner', p.division) === divisionKey) return true
    if (isBaseLevel && normalizeMainCategory(p.category) === divisionKey && !p.division) return true
    return false
  })
}

/**
 * Sequential Bracket Box Auto-Distribution
 * Places first `maxPairsPerBracket` registered pairs into Bracket A,
 * next `maxPairsPerBracket` into Bracket B, and so on (C, D...).
 * Never splits Player 1 and Player 2.
 */
export function generateSequentialBracketBoxes(
  tournamentId: string,
  pairs: TournamentPair[],
  divisionKey: string,
  maxPairsPerBracket: number = 4,
  qualifiersCount: number = 2
): {
  boxes: TournamentBracketBox[]
  pairAssignments: Array<{ pairId: string; bracketBoxId: string; bracketLabel: string }>
} {
  const safeMax = Math.max(2, Math.min(16, maxPairsPerBracket || 4))
  const eligible = getEligiblePairsForKey(pairs, divisionKey)

  if (eligible.length === 0) {
    return { boxes: [], pairAssignments: [] }
  }

  const boxCount = Math.max(1, Math.ceil(eligible.length / safeMax))
  const slugDiv = divisionKey.toLowerCase().replace(/[^a-z0-9]+/g, '-')

  const boxes: TournamentBracketBox[] = Array.from({ length: boxCount }, (_, i) => {
    const label = String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : '')
    return {
      id: `box-${tournamentId}-${slugDiv}-${label.toLowerCase()}`,
      tournamentId,
      divisionKey,
      label,
      name: `Bracket ${label}`,
      pairIds: [],
      maxPairs: safeMax,
      qualifiersCount: Math.max(1, qualifiersCount || 2),
      locked: false,
      createdAt: new Date().toISOString(),
    }
  })

  const pairAssignments: Array<{ pairId: string; bracketBoxId: string; bracketLabel: string }> = []
  eligible.forEach((pair, idx) => {
    const boxIndex = Math.min(boxCount - 1, Math.floor(idx / safeMax))
    const box = boxes[boxIndex]
    box.pairIds.push(pair.id)
    pairAssignments.push({
      pairId: pair.id,
      bracketBoxId: box.id,
      bracketLabel: box.label,
    })
  })

  return { boxes, pairAssignments }
}

/**
 * Seeded Snake Bracket Distribution
 * Separates top seeds into distinct Groups (A, B, C...) using snake order
 * (e.g. for 3 groups: A, B, C, C, B, A, A, B, C...) for fair group strength balance.
 */
export function generateSeededSnakeBracketBoxes(
  tournamentId: string,
  pairs: TournamentPair[],
  divisionKey: string,
  maxPairsPerBracket: number = 4,
  qualifiersCount: number = 2
): {
  boxes: TournamentBracketBox[]
  pairAssignments: Array<{ pairId: string; bracketBoxId: string; bracketLabel: string }>
} {
  const safeMax = Math.max(2, Math.min(16, maxPairsPerBracket || 4))
  const eligible = [...getEligiblePairsForKey(pairs, divisionKey)].sort(
    (a, b) => (a.seed ?? 9999) - (b.seed ?? 9999)
  )

  if (eligible.length === 0) {
    return { boxes: [], pairAssignments: [] }
  }

  const boxCount = Math.max(1, Math.ceil(eligible.length / safeMax))
  const slugDiv = divisionKey.toLowerCase().replace(/[^a-z0-9]+/g, '-')

  const boxes: TournamentBracketBox[] = Array.from({ length: boxCount }, (_, i) => {
    const label = String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : '')
    return {
      id: `box-${tournamentId}-${slugDiv}-${label.toLowerCase()}`,
      tournamentId,
      divisionKey,
      label,
      name: `Bracket ${label}`,
      pairIds: [],
      maxPairs: safeMax,
      qualifiersCount: Math.max(1, qualifiersCount || 2),
      locked: false,
      createdAt: new Date().toISOString(),
    }
  })

  const pairAssignments: Array<{ pairId: string; bracketBoxId: string; bracketLabel: string }> = []
  eligible.forEach((pair, idx) => {
    const row = Math.floor(idx / boxCount)
    const offset = idx % boxCount
    const boxIndex = row % 2 === 0 ? offset : boxCount - 1 - offset
    const box = boxes[boxIndex]
    box.pairIds.push(pair.id)
    pairAssignments.push({
      pairId: pair.id,
      bracketBoxId: box.id,
      bracketLabel: box.label,
    })
  })

  return { boxes, pairAssignments }
}

/**
 * Stage 2: Random Bracket Box Roulette
 * Distributes fixed pairs belonging to a single division across Alphabetical Bracket Boxes (A, B, C...)
 * according to maxPairsPerBracket.
 * - Balanced chunk distribution so no box ends up with only 1 pair if avoidable
 * - Never duplicates a pair, never leaves an eligible pair unassigned
 */
export function runBracketBoxAssignmentRoulette(
  tournamentId: string,
  pairs: TournamentPair[],
  divisionKey: string,
  maxPairsPerBracket: number = 4,
  qualifiersCount: number = 2
): {
  boxes: TournamentBracketBox[]
  pairAssignments: Array<{ pairId: string; bracketBoxId: string; bracketLabel: string }>
} {
  const safeMax = Math.max(2, Math.min(16, maxPairsPerBracket || 4))
  const eligible = getEligiblePairsForKey(pairs, divisionKey)

  if (eligible.length === 0) {
    return { boxes: [], pairAssignments: [] }
  }

  const shuffled = fisherYatesShuffle(eligible)
  const boxCount = Math.max(1, Math.ceil(shuffled.length / safeMax))

  const boxes: TournamentBracketBox[] = Array.from({ length: boxCount }, (_, i) => {
    const label = String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : '')
    const slugDiv = divisionKey.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    return {
      id: `box-${tournamentId}-${slugDiv}-${label.toLowerCase()}`,
      tournamentId,
      divisionKey,
      label,
      name: `Bracket ${label}`,
      pairIds: [],
      maxPairs: safeMax,
      qualifiersCount: Math.max(1, qualifiersCount || 2),
      locked: false,
      createdAt: new Date().toISOString(),
    }
  })

  // Round-robin card-deal distribution ensures boxes stay balanced (e.g. 5 pairs / max 4 -> 3 & 2, never 4 & 1!)
  const pairAssignments: Array<{ pairId: string; bracketBoxId: string; bracketLabel: string }> = []
  shuffled.forEach((pair, idx) => {
    const box = boxes[idx % boxCount]
    box.pairIds.push(pair.id)
    pairAssignments.push({
      pairId: pair.id,
      bracketBoxId: box.id,
      bracketLabel: box.label,
    })
  })

  return { boxes, pairAssignments }
}

/**
 * Generates independent round-robin matches for a single Bracket Box.
 * Formula: n * (n - 1) / 2 real matches.
 * Handles odd number of pairs cleanly using BYE rounds (marked with isBye=true, status='bye').
 * Never allows a pair to play itself or face the same opponent twice in the group stage.
 */
export function generateRoundRobinMatchesForBox(
  tournamentId: string,
  divisionKey: string,
  box: TournamentBracketBox,
  pairsMap: Map<string, TournamentPair>,
  defaultDate: string,
  startingMatchNumber: number = 1
): BracketMatch[] {
  const boxPairs = box.pairIds
    .map((id) => pairsMap.get(id))
    .filter((p): p is TournamentPair => Boolean(p))

  if (boxPairs.length < 2) return []

  const items: (TournamentPair | null)[] = [...boxPairs]
  const hasBye = items.length % 2 === 1
  if (hasBye) items.push(null)

  const n = items.length
  const totalRounds = n - 1
  const half = n / 2
  const matches: BracketMatch[] = []
  const courts = ['Before', 'Patience', 'Power']

  let matchNumber = startingMatchNumber
  const rotating = [...items]

  for (let roundIdx = 0; roundIdx < totalRounds; roundIdx++) {
    for (let i = 0; i < half; i++) {
      const p1 = rotating[i]
      const p2 = rotating[n - 1 - i]

      if (!p1 && !p2) continue

      const courtIndex = (matchNumber - 1) % courts.length
      const hourSlot = 8 + Math.floor((matchNumber - 1) / courts.length)
      const displayHour = hourSlot > 12 ? hourSlot - 12 : hourSlot
      const amPm = hourSlot >= 12 ? 'PM' : 'AM'

      if (!p1 || !p2) {
        // Explicit BYE round tracking (never counted as played match in standings)
        const activePair = (p1 || p2)!
        matches.push({
          id: `grp-${box.id}-m${matchNumber}-bye`,
          tournamentId,
          stage: 'group',
          divisionKey,
          bracketBoxId: box.id,
          bracketLabel: box.label,
          round: 'Group',
          matchNumber: matchNumber++,
          pair1Id: activePair.id,
          pair2Id: undefined,
          team1: getPairDisplayName(activePair),
          team2: 'BYE',
          team1Players: [activePair.player1, activePair.player2],
          team2Players: [],
          winner: getPairDisplayName(activePair),
          winnerPairId: activePair.id,
          isBye: true,
          court: 'BYE Round',
          date: defaultDate,
          time: `Round ${roundIdx + 1}`,
          status: 'bye',
        })
      } else {
        matches.push({
          id: `grp-${box.id}-m${matchNumber}`,
          tournamentId,
          stage: 'group',
          divisionKey,
          bracketBoxId: box.id,
          bracketLabel: box.label,
          round: 'Group',
          matchNumber: matchNumber++,
          pair1Id: p1.id,
          pair2Id: p2.id,
          team1: getPairDisplayName(p1),
          team2: getPairDisplayName(p2),
          team1Players: [p1.player1, p1.player2],
          team2Players: [p2.player1, p2.player2],
          score1: undefined,
          score2: undefined,
          winner: undefined,
          winnerPairId: undefined,
          isBye: false,
          court: courts[courtIndex],
          date: defaultDate,
          time: `${displayHour}:00 ${amPm}`,
          status: 'scheduled',
        })
      }
    }

    // Circle method rotation: keep index 0 fixed, rotate 1..n-1 clockwise
    const last = rotating.pop()!
    rotating.splice(1, 0, last)
  }

  return matches
}

/**
 * Validates single-game or Best-of-3 match scores against configured TournamentScoringRules.
 */
export function validateMatchScore(
  rawScore1: unknown,
  rawScore2: unknown,
  rules: TournamentScoringRules = DEFAULT_SCORING_RULES,
  setScores?: BracketSetScore[]
): { valid: boolean; score1?: number; score2?: number; setScores?: BracketSetScore[]; error?: string } {
  // Best-of-3 sets validation when setScores are explicitly supplied
  if (rules.bestOf === 3 && Array.isArray(setScores) && setScores.length > 0) {
    if (setScores.length < 2 || setScores.length > 3) {
      return { valid: false, error: 'Best-of-3 matches require 2 or 3 completed sets.' }
    }
    let sets1 = 0
    let sets2 = 0
    let total1 = 0
    let total2 = 0
    const validatedSets: BracketSetScore[] = []
    for (let i = 0; i < setScores.length; i++) {
      const check = validateMatchScore(setScores[i].score1, setScores[i].score2, { ...rules, bestOf: 1 })
      if (!check.valid) {
        return { valid: false, error: `Set ${i + 1}: ${check.error}` }
      }
      const s1 = check.score1!
      const s2 = check.score2!
      if (s1 > s2) sets1++
      else if (s2 > s1) sets2++
      total1 += s1
      total2 += s2
      validatedSets.push({ score1: s1, score2: s2 })
      if ((sets1 === 2 || sets2 === 2) && i < setScores.length - 1) {
        return { valid: false, error: 'Best-of-3 match already decided in 2 sets; remove extra 3rd set.' }
      }
    }
    if (sets1 < 2 && sets2 < 2) {
      return { valid: false, error: 'Best-of-3 match requires one pair to win 2 sets.' }
    }
    return { valid: true, score1: total1, score2: total2, setScores: validatedSets }
  }

  const s1 = typeof rawScore1 === 'number' ? rawScore1 : Number(rawScore1)
  const s2 = typeof rawScore2 === 'number' ? rawScore2 : Number(rawScore2)

  if (!Number.isInteger(s1) || !Number.isInteger(s2) || s1 < 0 || s2 < 0) {
    return { valid: false, error: 'Both scores must be valid non-negative whole numbers.' }
  }

  if (!rules.allowTies && s1 === s2) {
    return { valid: false, error: 'Tied scores are not allowed under the selected scoring format.' }
  }

  const maxScore = Math.max(s1, s2)
  const minScore = Math.min(s1, s2)

  if (maxScore < rules.pointsToWin) {
    return {
      valid: false,
      error: `Winning score must reach at least ${rules.pointsToWin} points under current scoring rules.`,
    }
  }

  if (rules.winByTwo && maxScore - minScore < 2) {
    return {
      valid: false,
      error: `Winning pair must lead by at least 2 points (win-by-two rule active).`,
    }
  }

  return { valid: true, score1: s1, score2: s2 }
}

/**
 * Computes live Bracket Box Standings directly from confirmed/completed group matches.
 * Supports configurable tie-breaker order and Admin manual tie-break / coin-toss overrides.
 */
export function computeBracketStandings(
  box: TournamentBracketBox,
  pairsMap: Map<string, TournamentPair>,
  allTournamentMatches: BracketMatch[],
  rules: TournamentScoringRules = DEFAULT_SCORING_RULES
): BracketStandingRow[] {
  const boxMatches = allTournamentMatches.filter(
    (m) =>
      m.bracketBoxId === box.id &&
      (m.stage === 'group' || m.stage === 'decider' || m.round === 'Group' || m.round === 'Decider') &&
      m.status === 'completed' &&
      !m.isBye &&
      m.team2 !== 'BYE' &&
      m.score1 !== undefined &&
      m.score2 !== undefined
  )

  const statsMap = new Map<string, BracketStandingRow>()

  for (const pairId of box.pairIds) {
    const pair = pairsMap.get(pairId)
    if (!pair) continue
    statsMap.set(pairId, {
      rank: 0,
      pairId,
      pairLabel: getPairDisplayName(pair),
      player1: pair.player1,
      player2: pair.player2,
      bracketBoxId: box.id,
      bracketLabel: box.label,
      divisionKey: box.divisionKey,
      played: 0,
      wins: 0,
      losses: 0,
      pointsScored: 0,
      pointsConceded: 0,
      pointDiff: 0,
      standingPoints: 0,
      qualified: false,
    })
  }

  const getRowByMatchSide = (pairId?: string, teamName?: string): BracketStandingRow | undefined => {
    if (pairId && statsMap.has(pairId)) return statsMap.get(pairId)
    if (!teamName) return undefined
    const clean = teamName.trim().toLowerCase()
    for (const row of statsMap.values()) {
      if (row.pairLabel.trim().toLowerCase() === clean) return row
    }
    return undefined
  }

  // Head-to-head tracker: key = `${winnerId}::${loserId}` -> wins count
  const h2hWins = new Map<string, number>()

  for (const m of boxMatches) {
    const r1 = getRowByMatchSide(m.pair1Id, m.team1)
    const r2 = getRowByMatchSide(m.pair2Id, m.team2)
    if (!r1 || !r2) continue

    const s1 = m.setScores?.length ? m.setScores.reduce((sum, s) => sum + s.score1, 0) : (m.score1 ?? 0)
    const s2 = m.setScores?.length ? m.setScores.reduce((sum, s) => sum + s.score2, 0) : (m.score2 ?? 0)
    const sets1 = m.setScores?.length ? m.setScores.filter((s) => s.score1 > s.score2).length : s1
    const sets2 = m.setScores?.length ? m.setScores.filter((s) => s.score2 > s.score1).length : s2

    r1.played += 1
    r2.played += 1
    r1.pointsScored += s1
    r1.pointsConceded += s2
    r2.pointsScored += s2
    r2.pointsConceded += s1

    if (sets1 > sets2 || (sets1 === sets2 && (m.winnerPairId === r1.pairId || m.winner === r1.pairLabel))) {
      r1.wins += 1
      r1.standingPoints += rules.winPoints
      r2.losses += 1
      r2.standingPoints += rules.lossPoints
      const hKey = `${r1.pairId}::${r2.pairId}`
      h2hWins.set(hKey, (h2hWins.get(hKey) || 0) + 1)
    } else if (sets2 > sets1 || (sets1 === sets2 && (m.winnerPairId === r2.pairId || m.winner === r2.pairLabel))) {
      r2.wins += 1
      r2.standingPoints += rules.winPoints
      r1.losses += 1
      r1.standingPoints += rules.lossPoints
      const hKey = `${r2.pairId}::${r1.pairId}`
      h2hWins.set(hKey, (h2hWins.get(hKey) || 0) + 1)
    }
  }

  for (const row of statsMap.values()) {
    row.pointDiff = row.pointsScored - row.pointsConceded
  }

  const rows = Array.from(statsMap.values())
  const tieOrder: TieBreakerCriterion[] =
    rules.tieBreakerOrder && rules.tieBreakerOrder.length > 0
      ? rules.tieBreakerOrder
      : ['wins', 'h2h', 'diff', 'pf']

  // Count how many pairs share the exact same standing points (for 2-way H2H safety)
  const ptsCounts = new Map<number, number>()
  rows.forEach((r) => ptsCounts.set(r.standingPoints, (ptsCounts.get(r.standingPoints) || 0) + 1))

  const manualIndexMap = new Map<string, number>()
  if (Array.isArray(box.manualTieOrder)) {
    box.manualTieOrder.forEach((pid, idx) => manualIndexMap.set(pid, idx))
  }

  rows.sort((a, b) => {
    for (const crit of tieOrder) {
      if (crit === 'wins') {
        if (b.standingPoints !== a.standingPoints) return b.standingPoints - a.standingPoints
        if (b.wins !== a.wins) return b.wins - a.wins
      } else if (crit === 'h2h') {
        if (ptsCounts.get(a.standingPoints) === 2) {
          const aBeatB = h2hWins.get(`${a.pairId}::${b.pairId}`) || 0
          const bBeatA = h2hWins.get(`${b.pairId}::${a.pairId}`) || 0
          if (aBeatB !== bBeatA) return bBeatA - aBeatB
        }
      } else if (crit === 'diff') {
        if (b.pointDiff !== a.pointDiff) return b.pointDiff - a.pointDiff
      } else if (crit === 'pf') {
        if (b.pointsScored !== a.pointsScored) return b.pointsScored - a.pointsScored
      }
    }

    // 5. Admin manual tie-break override / coin toss
    const mA = manualIndexMap.get(a.pairId)
    const mB = manualIndexMap.get(b.pairId)
    if (mA !== undefined && mB !== undefined && mA !== mB) {
      return mA - mB
    }

    // Deterministic display order if still completely equal
    return a.pairLabel.localeCompare(b.pairLabel)
  })

  const qualLimit = box.qualifiersCount || rules.qualifiersPerBracket || 2
  const schedGroupMatches = allTournamentMatches.filter(
    (m) => m.bracketBoxId === box.id && (m.stage === 'group' || m.round === 'Group') && !m.isBye
  )
  const allGroupFinished =
    schedGroupMatches.length > 0 && schedGroupMatches.every((m) => m.status === 'completed')

  // Annotate tie-break notes & unresolved tie detection
  return rows.map((row, idx) => {
    const rank = idx + 1
    let tieBreakNote: string | undefined
    let tieUnresolved = false

    const prev = idx > 0 ? rows[idx - 1] : null
    const next = idx < rows.length - 1 ? rows[idx + 1] : null
    const sharesPtsWithNeighbor =
      (prev && prev.standingPoints === row.standingPoints) ||
      (next && next.standingPoints === row.standingPoints)
    const isTwoWayTie = ptsCounts.get(row.standingPoints) === 2

    if (sharesPtsWithNeighbor && row.played > 0) {
      const checkExactTieWith = (other: BracketStandingRow | null) => {
        if (!other || other.standingPoints !== row.standingPoints) return false
        const h1 = isTwoWayTie ? (h2hWins.get(`${row.pairId}::${other.pairId}`) || 0) : 0
        const h2 = isTwoWayTie ? (h2hWins.get(`${other.pairId}::${row.pairId}`) || 0) : 0
        return h1 === h2 && other.pointDiff === row.pointDiff && other.pointsScored === row.pointsScored
      }

      if (checkExactTieWith(prev) || checkExactTieWith(next)) {
        if (manualIndexMap.has(row.pairId)) {
          tieBreakNote = 'Tie-Break: Admin Coin Toss / Override'
        } else {
          tieBreakNote = 'Exact Tie · Admin Decider / Coin Toss Needed'
          tieUnresolved = true
        }
      } else {
        const peer = prev && prev.standingPoints === row.standingPoints ? prev : next!
        const h1 = isTwoWayTie ? (h2hWins.get(`${row.pairId}::${peer.pairId}`) || 0) : 0
        const h2 = isTwoWayTie ? (h2hWins.get(`${peer.pairId}::${row.pairId}`) || 0) : 0
        if (isTwoWayTie && h1 !== h2) tieBreakNote = 'Tie-Break: Head-to-Head'
        else if (row.pointDiff !== peer.pointDiff) tieBreakNote = 'Tie-Break: Point Diff'
        else tieBreakNote = 'Tie-Break: Points Scored'
      }
    }

    return {
      ...row,
      rank,
      qualified: rank <= qualLimit && (allGroupFinished || row.wins > 0),
      tieBreakNote,
      tieUnresolved,
    }
  })
}

/**
 * Checks if all non-BYE group stage matches in a bracket box (or division) are completed.
 */
export function isBoxGroupStageComplete(boxId: string, matches: BracketMatch[]): boolean {
  const groupMatches = matches.filter(
    (m) => m.bracketBoxId === boxId && (m.stage === 'group' || m.round === 'Group') && !m.isBye && m.team2 !== 'BYE'
  )
  return groupMatches.length > 0 && groupMatches.every((m) => m.status === 'completed')
}

/**
 * Stage 3: Generate Next Round (Knockout Bracket) using ONLY top K qualified pairs per bracket box.
 * Cross-seeds across brackets (e.g. A1 vs B2, B1 vs A2), handles non-power-of-2 counts with BYEs,
 * never includes eliminated pairs, and links nextMatchId / nextMatchSlot for automatic advancement.
 */
export function generateKnockoutRoundFromQualifiers(
  tournamentId: string,
  divisionKey: string,
  boxes: TournamentBracketBox[],
  pairsMap: Map<string, TournamentPair>,
  allTournamentMatches: BracketMatch[],
  rules: TournamentScoringRules,
  defaultDate: string,
  explicitQualifierIds?: string[]
): { matches: BracketMatch[]; qualifiedPairs: BracketStandingRow[]; error?: string } {
  const divBoxes = boxes
    .filter((b) => b.divisionKey === divisionKey)
    .sort((a, b) => a.label.localeCompare(b.label))

  if (divBoxes.length === 0) {
    return { matches: [], qualifiedPairs: [], error: `No bracket boxes found for ${divisionKey}.` }
  }

  const standingsByBox = divBoxes.map((b) => ({
    box: b,
    rows: computeBracketStandings(b, pairsMap, allTournamentMatches, rules),
  }))

  // Check if any unresolved ties cross the qualification boundary (unless admin explicitly confirmed qualifier IDs)
  if (!explicitQualifierIds || explicitQualifierIds.length === 0) {
    for (const { box, rows } of standingsByBox) {
      const q = box.qualifiersCount || rules.qualifiersPerBracket || 2
      if (rows.length > q && rows[q - 1]?.tieUnresolved && rows[q]?.tieUnresolved) {
        return {
          matches: [],
          qualifiedPairs: [],
          error: `${box.name} has an unresolved tie at the qualification cutoff (Rank #${q}). Schedule a deciding match first.`,
        }
      }
    }
  }

  // Extract confirmed qualifying pairs if provided, else Top K qualified rows per bracket box
  const explicitSet = explicitQualifierIds && explicitQualifierIds.length > 0 ? new Set(explicitQualifierIds) : null
  const qualifiedPerBox: BracketStandingRow[][] = standingsByBox.map(({ box, rows }) => {
    if (explicitSet) {
      return rows.filter((r) => explicitSet.has(r.pairId))
    }
    const qCount = box.qualifiersCount || rules.qualifiersPerBracket || 2
    return rows.slice(0, qCount)
  })

  const allQualified = qualifiedPerBox.flat()
  if (allQualified.length < 2) {
    return {
      matches: [],
      qualifiedPairs: allQualified,
      error: 'At least 2 qualified pairs are required to generate the next knockout round.',
    }
  }

  // Cross-seed order so #1 from Bracket A meets #2 from Bracket B (instead of same-box pairs meeting in R1!)
  let orderedQualifiers: BracketStandingRow[] = []
  if (divBoxes.length === 2 && qualifiedPerBox[0].length === 2 && qualifiedPerBox[1].length === 2) {
    // Classic Semifinal cross-over: SF1 = A1 vs B2, SF2 = B1 vs A2
    orderedQualifiers = [
      qualifiedPerBox[0][0],
      qualifiedPerBox[1][1],
      qualifiedPerBox[1][0],
      qualifiedPerBox[0][1],
    ]
  } else {
    // General balanced seeding: rank 1 seeds paired against lower qualifiers from other boxes
    const maxQ = Math.max(...qualifiedPerBox.map((q) => q.length))
    const topSeeds: BracketStandingRow[] = []
    for (let r = 0; r < maxQ; r++) {
      for (let b = 0; b < qualifiedPerBox.length; b++) {
        if (qualifiedPerBox[b][r]) topSeeds.push(qualifiedPerBox[b][r])
      }
    }
    orderedQualifiers = topSeeds
  }

  // Deduplicate safety check: ensure same pair never appears twice
  const seen = new Set<string>()
  const uniqueQualifiers = orderedQualifiers.filter((q) => {
    if (seen.has(q.pairId)) return false
    seen.add(q.pairId)
    return true
  })

  const N = uniqueQualifiers.length
  const k = Math.max(1, Math.ceil(Math.log2(N)))
  const M = Math.pow(2, k)

  const getRoundName = (r: number): BracketRound => {
    const dist = k - 1 - r
    if (dist === 0) return 'Final'
    if (dist === 1) return 'SF'
    if (dist === 2) return 'QF'
    if (dist === 3) return 'R16'
    if (dist === 4) return 'R32'
    return 'R1'
  }

  // Standard bracket placement for round 0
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

  // If exactly 2 boxes with 2 qualifiers each, preserve exact A1 vs B2 and B1 vs A2 order
  const useExactCrossOrder = divBoxes.length === 2 && N === 4
  const seededSlots: (BracketStandingRow | null)[] = useExactCrossOrder
    ? [uniqueQualifiers[0], uniqueQualifiers[1], uniqueQualifiers[2], uniqueQualifiers[3]]
    : buildSeedOrder(M).map((seedNum) => (seedNum <= N ? uniqueQualifiers[seedNum - 1] : null))

  const slugDiv = divisionKey.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const roundsMatches: BracketMatch[][] = []
  let globalMatchNumber = 1
  const courts = ['Before', 'Patience', 'Power']

  for (let r = 0; r < k; r++) {
    const roundName = getRoundName(r)
    const matchesInRound = M / Math.pow(2, r + 1)
    const roundList: BracketMatch[] = []

    for (let m = 0; m < matchesInRound; m++) {
      const matchNum = globalMatchNumber++
      const matchId =
        r === k - 1
          ? `ko-${tournamentId}-${slugDiv}-final`
          : `ko-${tournamentId}-${slugDiv}-${roundName.toLowerCase()}-${m + 1}`

      roundList.push({
        id: matchId,
        tournamentId,
        stage: 'knockout',
        divisionKey,
        round: roundName,
        matchNumber: matchNum,
        team1: r === 0 ? 'TBD' : `Winner ${getRoundName(r - 1)} #${2 * m + 1}`,
        team2: r === 0 ? 'TBD' : `Winner ${getRoundName(r - 1)} #${2 * m + 2}`,
        team1Players: [],
        team2Players: [],
        court: courts[(matchNum - 1) % courts.length],
        date: defaultDate,
        time: `${1 + r}:00 PM`,
        status: 'pending',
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
      roundsMatches[r][m].nextMatchSlot = (m % 2 === 0 ? 1 : 2) as 1 | 2
    }
  }

  // Populate Round 0 with qualified pairs + handle BYEs cleanly
  const round0 = roundsMatches[0]
  for (let m = 0; m < round0.length; m++) {
    const q1 = seededSlots[2 * m]
    const q2 = seededSlots[2 * m + 1]
    const cur = round0[m]

    cur.pair1Id = q1?.pairId
    cur.pair2Id = q2?.pairId
    cur.team1 = q1 ? q1.pairLabel : 'BYE'
    cur.team2 = q2 ? q2.pairLabel : 'BYE'
    cur.team1Players = q1 ? [q1.player1, q1.player2] : []
    cur.team2Players = q2 ? [q2.player1, q2.player2] : []

    if (q1 && !q2) {
      cur.status = 'bye'
      cur.isBye = true
      cur.winner = q1.pairLabel
      cur.winnerPairId = q1.pairId
      if (k > 1 && cur.nextMatchId) {
        const nextMatch = roundsMatches[1][Math.floor(m / 2)]
        if (cur.nextMatchSlot === 1) {
          nextMatch.pair1Id = q1.pairId
          nextMatch.team1 = q1.pairLabel
          nextMatch.team1Players = [q1.player1, q1.player2]
        } else {
          nextMatch.pair2Id = q1.pairId
          nextMatch.team2 = q1.pairLabel
          nextMatch.team2Players = [q1.player1, q1.player2]
        }
      }
    } else if (!q1 && q2) {
      cur.status = 'bye'
      cur.isBye = true
      cur.winner = q2.pairLabel
      cur.winnerPairId = q2.pairId
      if (k > 1 && cur.nextMatchId) {
        const nextMatch = roundsMatches[1][Math.floor(m / 2)]
        if (cur.nextMatchSlot === 1) {
          nextMatch.pair1Id = q2.pairId
          nextMatch.team1 = q2.pairLabel
          nextMatch.team1Players = [q2.player1, q2.player2]
        } else {
          nextMatch.pair2Id = q2.pairId
          nextMatch.team2 = q2.pairLabel
          nextMatch.team2Players = [q2.player1, q2.player2]
        }
      }
    } else if (q1 && q2) {
      cur.status = 'scheduled'
    } else {
      cur.status = 'bye'
      cur.isBye = true
      cur.winner = 'BYE'
    }
  }

  for (let r = 1; r < k; r++) {
    for (const m of roundsMatches[r]) {
      if (
        m.team1 &&
        m.team2 &&
        !m.team1.startsWith('Winner') &&
        !m.team2.startsWith('Winner') &&
        m.team1 !== 'TBD' &&
        m.team2 !== 'TBD'
      ) {
        m.status = 'scheduled'
      }
    }
  }

  return {
    matches: roundsMatches.flat(),
    qualifiedPairs: uniqueQualifiers,
  }
}

/**
 * Stage 2A: Generate structured Qualifier Slots ('A1', 'A2', 'B1', 'B2', ...)
 * from the live Group Stage standings of each Bracket Box in a division.
 */
export function generateQualifierSlotsFromStandings(
  tournamentId: string,
  divisionKey: string,
  boxes: TournamentBracketBox[],
  pairsMap: Map<string, TournamentPair>,
  allTournamentMatches: BracketMatch[],
  rules: TournamentScoringRules = DEFAULT_SCORING_RULES,
  qualifiersPerGroupOverride?: number
): { slots: BracketSlot[]; unresolvedTieErrors: string[] } {
  const divBoxes = boxes
    .filter((b) => b.divisionKey === divisionKey)
    .sort((a, b) => a.label.localeCompare(b.label))

  const slots: BracketSlot[] = []
  const unresolvedTieErrors: string[] = []
  const slugDiv = divisionKey.toLowerCase().replace(/[^a-z0-9]+/g, '-')

  for (const box of divBoxes) {
    const qLimit = qualifiersPerGroupOverride || box.qualifiersCount || rules.qualifiersPerBracket || 2
    const rows = computeBracketStandings(box, pairsMap, allTournamentMatches, rules)

    if (rows.length > qLimit && rows[qLimit - 1]?.tieUnresolved && rows[qLimit]?.tieUnresolved) {
      unresolvedTieErrors.push(
        `Group ${box.label} has an exact unresolved tie at Rank #${qLimit}. Use Manual Coin Toss Override or a Decider Match.`
      )
    }

    const advancing = rows.slice(0, qLimit)
    advancing.forEach((row, idx) => {
      const rank = idx + 1
      const slotCode = `${box.label}${rank}`
      slots.push({
        id: `slot-${tournamentId}-${slugDiv}-${slotCode.toLowerCase()}`,
        tournamentId,
        divisionKey,
        slotCode,
        groupLabel: box.label,
        rank,
        pairId: row.pairId,
        pairLabel: row.pairLabel,
        player1: row.player1,
        player2: row.player2,
        wins: row.wins,
        losses: row.losses,
        pointDiff: row.pointDiff,
        pointsScored: row.pointsScored,
        standingPoints: row.standingPoints,
      })
    })
  }

  return { slots, unresolvedTieErrors }
}

function resolveKnockoutRoundName(k: number, roundIndex: number): BracketRound {
  const dist = k - 1 - roundIndex
  if (dist === 0) return 'Final'
  if (dist === 1) return 'SF'
  if (dist === 2) return 'QF'
  if (dist === 3) return 'R16'
  if (dist === 4) return 'R32'
  return 'R1'
}

export function suggestStartingRound(slotCount: number): 'FINAL' | 'QF' | 'SF' {
  if (slotCount <= 2) return 'FINAL'
  if (slotCount <= 4) return 'SF'
  return 'QF'
}

/**
 * Stage 2B: Generate an editable Preset Knockout Bracket Blueprint
 * Supports:
 * - Admin-chosen startingRound ('FINAL' | 'SF' | 'QF') with automatic suggestion based on slot count
 * - 'cross-group': A1 vs B2, C1 vs D2, B1 vs A2, D1 vs C2 (auto-BYEs on top seeds if N != 2^k)
 * - 'straight-seeding': Rank slots #1..#N by Wins -> Points -> Diff -> PF, then bracket #1 vs #N (#1.. gets BYEs if N != 2^k)
 * - 'custom': Pre-populates structural matches so Admin picks any slot pairing freely
 */
export function generatePresetKnockoutBlueprint(
  tournamentId: string,
  divisionKey: string,
  slots: BracketSlot[],
  template: KnockoutTemplateType = 'cross-group',
  options?: { startingRound?: 'FINAL' | 'QF' | 'SF'; includeThirdPlace?: boolean; defaultDate?: string }
): { matches: BracketMatch[]; suggestedStartingRound: 'FINAL' | 'QF' | 'SF'; activeStartingRound: 'FINAL' | 'QF' | 'SF' | 'R16'; error?: string } {
  const N = slots.length
  const suggestedStartingRound = suggestStartingRound(N)
  if (N < 2) {
    return {
      matches: [],
      suggestedStartingRound,
      activeStartingRound: suggestedStartingRound,
      error: 'At least 2 qualified slots are required to build a knockout bracket.',
    }
  }

  if (options?.startingRound === 'FINAL' && N > 2) {
    return {
      matches: [],
      suggestedStartingRound,
      activeStartingRound: 'FINAL',
      error: `Cannot start directly at the Final with ${N} qualified slots (only 2 slots fit in the Final). Select Semifinals or Quarterfinals.`,
    }
  }

  if (options?.startingRound === 'SF' && N > 4) {
    return {
      matches: [],
      suggestedStartingRound,
      activeStartingRound: 'SF',
      error: `Cannot start at Semifinals with ${N} qualified slots (max 4 slots fit in Semifinals). Select Quarterfinals or reduce qualifiers per group.`,
    }
  }

  const defaultDate = options?.defaultDate || new Date().toISOString().slice(0, 10)
  const includeThirdPlace = options?.includeThirdPlace ?? true
  let k = Math.max(1, Math.ceil(Math.log2(N)))
  if (options?.startingRound === 'FINAL') {
    k = 1
  } else if (options?.startingRound === 'SF') {
    k = 2
  } else if (options?.startingRound === 'QF') {
    k = Math.max(3, k)
  } else if (N <= 2) {
    k = 1
  } else if (N <= 4) {
    k = 2
  }
  const M = Math.pow(2, k) // Next power of 2
  const activeStartingRound: 'FINAL' | 'QF' | 'SF' | 'R16' =
    k === 1 ? 'FINAL' : k === 2 ? 'SF' : k === 3 ? 'QF' : 'R16'
  const slugDiv = divisionKey.toLowerCase().replace(/[^a-z0-9]+/g, '-')

  // Order slots globally for ranking / BYE assignment (rank 1 group winners first, then wins/diff/PF)
  const rankedGlobal = [...slots].sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank
    if (b.standingPoints !== a.standingPoints) return b.standingPoints - a.standingPoints
    if (b.wins !== a.wins) return b.wins - a.wins
    if (b.pointDiff !== a.pointDiff) return b.pointDiff - a.pointDiff
    if (b.pointsScored !== a.pointsScored) return b.pointsScored - a.pointsScored
    return a.slotCode.localeCompare(b.slotCode)
  })

  // Build initial seed order `[1, M, ..., 2, M-1]` so seed #1 gets BYEs first when N < M
  const buildBracketTreeSeedOrder = (size: number): number[] => {
    let order = [1, 2]
    while (order.length < size) {
      const nextSize = order.length * 2
      const next: number[] = []
      for (const s of order) {
        next.push(s)
        next.push(nextSize + 1 - s)
      }
      order = next
    }
    return order
  }

  // Group slots into ordered pairings depending on template
  let round1Pairs: Array<[BracketSlot | null, BracketSlot | null]> = []

  if (template === 'cross-group') {
    const groupsMap = new Map<string, BracketSlot[]>()
    slots.forEach((s) => {
      const arr = groupsMap.get(s.groupLabel) || []
      arr.push(s)
      groupsMap.set(s.groupLabel, arr)
    })
    const groupLabels = Array.from(groupsMap.keys()).sort()
    groupLabels.forEach((g) => groupsMap.get(g)!.sort((a, b) => a.rank - b.rank))

    const orderedCross: BracketSlot[] = []
    if (groupLabels.length === 4 && N === M) {
      // Half-split cross-group Quarterfinals so poolmates can only meet in the Final:
      // QF1: A1 vs B2, QF2: C1 vs D2, QF3: B1 vs A2, QF4: D1 vs C2
      const [gA, gB, gC, gD] = groupLabels.map((l) => groupsMap.get(l) || [])
      orderedCross.push(
        ...[gA[0], gB[1], gC[0], gD[1], gB[0], gA[1], gD[0], gC[1]].filter(Boolean)
      )
    } else if (groupLabels.length >= 2 && groupLabels.length % 2 === 0 && N === M) {
      // Pair adjacent groups: (A & B) => A1 vs B2, B1 vs A2
      for (let gIdx = 0; gIdx < groupLabels.length; gIdx += 2) {
        const g1 = groupsMap.get(groupLabels[gIdx]) || []
        const g2 = groupsMap.get(groupLabels[gIdx + 1]) || []
        const depth = Math.max(g1.length, g2.length)
        for (let r = 0; r < depth; r++) {
          const opp = depth - 1 - r
          if (g1[r]) orderedCross.push(g1[r])
          if (g2[opp]) orderedCross.push(g2[opp])
          if (g2[r] && r !== opp) orderedCross.push(g2[r])
          if (g1[opp] && opp !== r) orderedCross.push(g1[opp])
        }
      }
    }

    // Deduplicate orderedCross in case uneven group depths left gaps; append any leftover slots cleanly
    const seenCodes = new Set<string>()
    const dedupCross = orderedCross.filter((s) => {
      if (seenCodes.has(s.slotCode)) return false
      seenCodes.add(s.slotCode)
      return true
    })
    rankedGlobal.forEach((s) => {
      if (!seenCodes.has(s.slotCode)) {
        dedupCross.push(s)
        seenCodes.add(s.slotCode)
      }
    })

    if (dedupCross.length === M) {
      for (let i = 0; i < M; i += 2) {
        round1Pairs.push([dedupCross[i], dedupCross[i + 1]])
      }
    } else {
      // Non-power-of-2 cross-group: assign top rankedGlobal seeds BYEs via standard tree positions,
      // shifting opponent group pairings when possible
      const seedOrder = buildBracketTreeSeedOrder(M)
      for (let i = 0; i < M; i += 2) {
        const s1 = seedOrder[i] <= N ? dedupCross[seedOrder[i] - 1] : null
        const s2 = seedOrder[i + 1] <= N ? dedupCross[seedOrder[i + 1] - 1] : null
        round1Pairs.push([s1, s2])
      }
    }
  } else {
    // 'straight-seeding' or 'custom' base layout: seed #1..#N into M slots so top seeds receive auto BYEs
    const seedOrder = buildBracketTreeSeedOrder(M)
    for (let i = 0; i < M; i += 2) {
      const s1 = seedOrder[i] <= N ? rankedGlobal[seedOrder[i] - 1] : null
      const s2 = seedOrder[i + 1] <= N ? rankedGlobal[seedOrder[i + 1] - 1] : null
      round1Pairs.push([s1, s2])
    }
  }

  const roundsMatches: BracketMatch[][] = []
  let globalMatchNum = 1
  const courts = ['Before', 'Patience', 'Power']

  for (let r = 0; r < k; r++) {
    const roundName = resolveKnockoutRoundName(k, r)
    const count = M / Math.pow(2, r + 1)
    const list: BracketMatch[] = []
    for (let pos = 0; pos < count; pos++) {
      const mNum = globalMatchNum++
      const id =
        r === k - 1
          ? `ko-${tournamentId}-${slugDiv}-final`
          : `ko-${tournamentId}-${slugDiv}-${roundName.toLowerCase()}-${pos + 1}`
      list.push({
        id,
        tournamentId,
        stage: 'knockout',
        divisionKey,
        round: roundName,
        position: pos + 1,
        matchNumber: mNum,
        homeSourceType: r === 0 ? 'BYE' : 'WINNER_OF',
        homeSourceRef: r === 0 ? 'BYE' : '',
        awaySourceType: r === 0 ? 'BYE' : 'WINNER_OF',
        awaySourceRef: r === 0 ? 'BYE' : '',
        team1: 'TBD',
        team2: 'TBD',
        team1Players: [],
        team2Players: [],
        court: courts[(mNum - 1) % courts.length],
        date: defaultDate,
        time: `${1 + r}:00 PM`,
        status: 'pending',
      })
    }
    roundsMatches.push(list)
  }

  // Link progression pointers (WINNER_OF)
  for (let r = 0; r < k - 1; r++) {
    const curRound = roundsMatches[r]
    const nextRound = roundsMatches[r + 1]
    for (let pos = 0; pos < curRound.length; pos++) {
      const nextM = nextRound[Math.floor(pos / 2)]
      const slotNum = (pos % 2 === 0 ? 1 : 2) as 1 | 2
      curRound[pos].nextMatchId = nextM.id
      curRound[pos].nextMatchSlot = slotNum
      if (slotNum === 1) {
        nextM.homeSourceType = 'WINNER_OF'
        nextM.homeSourceRef = curRound[pos].id
        nextM.team1 = `Winner ${curRound[pos].round}${curRound.length > 1 ? ` #${pos + 1}` : ''}`
      } else {
        nextM.awaySourceType = 'WINNER_OF'
        nextM.awaySourceRef = curRound[pos].id
        nextM.team2 = `Winner ${curRound[pos].round}${curRound.length > 1 ? ` #${pos + 1}` : ''}`
      }
    }
  }

  // Assign Round 1 slots (SLOT / BYE)
  const round0 = roundsMatches[0]
  round1Pairs.forEach(([homeSlot, awaySlot], idx) => {
    const m = round0[idx]
    m.homeSourceType = homeSlot ? 'SLOT' : 'BYE'
    m.homeSourceRef = homeSlot ? homeSlot.slotCode : 'BYE'
    m.awaySourceType = awaySlot ? 'SLOT' : 'BYE'
    m.awaySourceRef = awaySlot ? awaySlot.slotCode : 'BYE'
  })

  // Optional 3rd Place Match if Semifinals exist (k >= 2)
  const thirdPlaceMatches: BracketMatch[] = []
  if (includeThirdPlace && k >= 2) {
    const sfRound = roundsMatches[k - 2]
    if (sfRound.length === 2) {
      const thirdId = `ko-${tournamentId}-${slugDiv}-3rd-place`
      const mNum = globalMatchNum++
      sfRound[0].loserNextMatchId = thirdId
      sfRound[0].loserNextSlot = 1
      sfRound[1].loserNextMatchId = thirdId
      sfRound[1].loserNextSlot = 2
      thirdPlaceMatches.push({
        id: thirdId,
        tournamentId,
        stage: 'knockout',
        divisionKey,
        round: '3rdPlace',
        position: 1,
        matchNumber: mNum,
        homeSourceType: 'LOSER_OF',
        homeSourceRef: sfRound[0].id,
        awaySourceType: 'LOSER_OF',
        awaySourceRef: sfRound[1].id,
        team1: 'Loser SF1',
        team2: 'Loser SF2',
        team1Players: [],
        team2Players: [],
        court: 'Patience',
        date: defaultDate,
        time: `${k}:00 PM`,
        status: 'pending',
      })
    }
  }

  const combined = [...roundsMatches.flat(), ...thirdPlaceMatches]
  const materialized = materializeKnockoutBlueprint(combined, slots)
  return { matches: materialized, suggestedStartingRound, activeStartingRound }
}

/**
 * Validates an Admin-Configured Knockout Bracket Blueprint before saving:
 * - Every qualified slotCode must be used EXACTLY once in Round 1
 * - Zero empty/unmapped Round 1 positions
 * - Valid WINNER_OF / LOSER_OF links without self-reference cycles
 * - Emits non-blocking warning whenever two slots from the same group face off in Round 1
 */
export function validateKnockoutBlueprint(
  blueprintMatches: BracketMatch[],
  slots: BracketSlot[]
): { valid: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []

  if (blueprintMatches.length === 0) {
    return { valid: false, errors: ['At least one knockout match must be defined.'], warnings }
  }

  const slotMap = new Map(slots.map((s) => [s.slotCode, s]))
  const matchMap = new Map(blueprintMatches.map((m) => [m.id, m]))
  const round1Matches = blueprintMatches.filter(
    (m) =>
      m.homeSourceType === 'SLOT' ||
      m.homeSourceType === 'BYE' ||
      m.awaySourceType === 'SLOT' ||
      m.awaySourceType === 'BYE'
  )

  if (round1Matches.length === 0) {
    errors.push('Round 1 must contain at least one match with SLOT / BYE assignments.')
  }

  const slotCounts = new Map<string, number>()

  for (const m of round1Matches) {
    // Check empty slots
    if (!m.homeSourceType || (m.homeSourceType === 'SLOT' && !m.homeSourceRef)) {
      errors.push(`Match #${m.matchNumber} (${m.round}) has an empty Home slot.`)
    }
    if (!m.awaySourceType || (m.awaySourceType === 'SLOT' && !m.awaySourceRef)) {
      errors.push(`Match #${m.matchNumber} (${m.round}) has an empty Away slot.`)
    }

    if (m.homeSourceType === 'SLOT' && m.homeSourceRef) {
      if (!slotMap.has(m.homeSourceRef)) {
        errors.push(`Unknown qualified slot "${m.homeSourceRef}" in Match #${m.matchNumber}.`)
      }
      slotCounts.set(m.homeSourceRef, (slotCounts.get(m.homeSourceRef) || 0) + 1)
    }
    if (m.awaySourceType === 'SLOT' && m.awaySourceRef) {
      if (!slotMap.has(m.awaySourceRef)) {
        errors.push(`Unknown qualified slot "${m.awaySourceRef}" in Match #${m.matchNumber}.`)
      }
      slotCounts.set(m.awaySourceRef, (slotCounts.get(m.awaySourceRef) || 0) + 1)
    }

    if (m.homeSourceType === 'BYE' && m.awaySourceType === 'BYE') {
      errors.push(`Match #${m.matchNumber} (${m.round}) has BYE vs BYE with no active pair.`)
    }

    // Same-group Round 1 non-blocking warning
    if (m.homeSourceType === 'SLOT' && m.awaySourceType === 'SLOT' && m.homeSourceRef && m.awaySourceRef) {
      const hSlot = slotMap.get(m.homeSourceRef)
      const aSlot = slotMap.get(m.awaySourceRef)
      if (hSlot && aSlot && hSlot.groupLabel === aSlot.groupLabel) {
        warnings.push(
          `Match #${m.matchNumber} (${m.round}): Same-group matchup detected (${hSlot.slotCode} vs ${aSlot.slotCode} from Group ${hSlot.groupLabel}).`
        )
      }
    }
  }

  // Every qualified slot must be used once (no duplicates, no omissions)
  for (const [code, count] of slotCounts.entries()) {
    if (count > 1) {
      errors.push(`Slot "${code}" is assigned ${count} times. Each qualified slot can only be used once.`)
    }
  }
  for (const s of slots) {
    if (!slotCounts.has(s.slotCode)) {
      errors.push(`Qualified slot "${s.slotCode}" (${s.pairLabel}) is missing from Round 1 matchups.`)
    }
  }

  // Later-round flow validation (no empty feeds, no self-links)
  for (const m of blueprintMatches) {
    if (m.homeSourceType === 'WINNER_OF' || m.homeSourceType === 'LOSER_OF') {
      if (!m.homeSourceRef || !matchMap.has(m.homeSourceRef)) {
        errors.push(`Match #${m.matchNumber} (${m.round}) Home feed references invalid match.`)
      } else if (m.homeSourceRef === m.id) {
        errors.push(`Match #${m.matchNumber} (${m.round}) cannot reference itself.`)
      }
    }
    if (m.awaySourceType === 'WINNER_OF' || m.awaySourceType === 'LOSER_OF') {
      if (!m.awaySourceRef || !matchMap.has(m.awaySourceRef)) {
        errors.push(`Match #${m.matchNumber} (${m.round}) Away feed references invalid match.`)
      } else if (m.awaySourceRef === m.id) {
        errors.push(`Match #${m.matchNumber} (${m.round}) cannot reference itself.`)
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings }
}

/**
 * Resolves SLOT / BYE teams in Round 1 and propagates automatic BYE winners + any completed matches forward.
 */
export function materializeKnockoutBlueprint(
  blueprintMatches: BracketMatch[],
  slots: BracketSlot[]
): BracketMatch[] {
  const slotMap = new Map(slots.map((s) => [s.slotCode, s]))
  const nextMatches: BracketMatch[] = blueprintMatches.map((m) => ({ ...m }))

  // Step 1: Hydrate SLOT / BYE sources
  for (const m of nextMatches) {
    if (m.homeSourceType === 'SLOT' && m.homeSourceRef) {
      const s = slotMap.get(m.homeSourceRef)
      if (s) {
        m.pair1Id = s.pairId
        m.team1 = s.pairLabel
        m.team1Players = s.player1 && s.player2 ? [s.player1, s.player2] : []
      }
    } else if (m.homeSourceType === 'BYE') {
      m.pair1Id = undefined
      m.team1 = 'BYE'
      m.team1Players = []
    }

    if (m.awaySourceType === 'SLOT' && m.awaySourceRef) {
      const s = slotMap.get(m.awaySourceRef)
      if (s) {
        m.pair2Id = s.pairId
        m.team2 = s.pairLabel
        m.team2Players = s.player1 && s.player2 ? [s.player1, s.player2] : []
      }
    } else if (m.awaySourceType === 'BYE') {
      m.pair2Id = undefined
      m.team2 = 'BYE'
      m.team2Players = []
    }

    // Mark Round 1 readiness or auto-BYE completion
    if (m.homeSourceType === 'SLOT' || m.homeSourceType === 'BYE' || m.awaySourceType === 'SLOT' || m.awaySourceType === 'BYE') {
      const homeBye = m.homeSourceType === 'BYE'
      const awayBye = m.awaySourceType === 'BYE'
      if (homeBye && !awayBye) {
        m.isBye = true
        m.status = 'bye'
        m.winner = m.team2
        m.winnerPairId = m.pair2Id
      } else if (!homeBye && awayBye) {
        m.isBye = true
        m.status = 'bye'
        m.winner = m.team1
        m.winnerPairId = m.pair1Id
      } else if (!homeBye && !awayBye && m.status === 'pending') {
        m.isBye = false
        m.status = 'scheduled'
      }
    }
  }

  // Step 2: Synchronize nextMatchId / loserNextMatchId pointers from WINNER_OF / LOSER_OF declarations
  const byId = new Map(nextMatches.map((m) => [m.id, m]))
  for (const m of nextMatches) {
    if (m.homeSourceType === 'WINNER_OF' && m.homeSourceRef && byId.has(m.homeSourceRef)) {
      const parent = byId.get(m.homeSourceRef)!
      parent.nextMatchId = m.id
      parent.nextMatchSlot = 1
    } else if (m.homeSourceType === 'LOSER_OF' && m.homeSourceRef && byId.has(m.homeSourceRef)) {
      const parent = byId.get(m.homeSourceRef)!
      parent.loserNextMatchId = m.id
      parent.loserNextSlot = 1
    }

    if (m.awaySourceType === 'WINNER_OF' && m.awaySourceRef && byId.has(m.awaySourceRef)) {
      const parent = byId.get(m.awaySourceRef)!
      parent.nextMatchId = m.id
      parent.nextMatchSlot = 2
    } else if (m.awaySourceType === 'LOSER_OF' && m.awaySourceRef && byId.has(m.awaySourceRef)) {
      const parent = byId.get(m.awaySourceRef)!
      parent.loserNextMatchId = m.id
      parent.loserNextSlot = 2
    }
  }

  // Step 3: Propagate auto-BYEs and already completed matches into downstream matches
  for (const m of nextMatches) {
    if ((m.status === 'bye' || m.status === 'completed') && m.winner) {
      const winPlayers = m.winnerPairId === m.pair1Id ? (m.team1Players || []) : (m.team2Players || [])
      if (m.nextMatchId && byId.has(m.nextMatchId)) {
        const target = byId.get(m.nextMatchId)!
        const slot = m.nextMatchSlot || (m.homeSourceRef === m.id ? 1 : 2)
        if (slot === 1) {
          target.pair1Id = m.winnerPairId
          target.team1 = m.winner
          target.team1Players = winPlayers
        } else {
          target.pair2Id = m.winnerPairId
          target.team2 = m.winner
          target.team2Players = winPlayers
        }
      }
      if (m.status === 'completed' && m.loserNextMatchId && byId.has(m.loserNextMatchId)) {
        const loserName = m.loserName || (m.winner === m.team1 ? m.team2 : m.team1)
        const loserId = m.loserPairId || (m.winnerPairId === m.pair1Id ? m.pair2Id : m.pair1Id)
        const loserPlayers = loserId === m.pair1Id ? (m.team1Players || []) : (m.team2Players || [])
        const lTarget = byId.get(m.loserNextMatchId)!
        if ((m.loserNextSlot || 1) === 1) {
          lTarget.pair1Id = loserId
          lTarget.team1 = loserName
          lTarget.team1Players = loserPlayers
        } else {
          lTarget.pair2Id = loserId
          lTarget.team2 = loserName
          lTarget.team2Players = loserPlayers
        }
      }
    }
  }

  // Mark any downstream match with both opponents populated as 'scheduled'
  for (const m of nextMatches) {
    if (
      m.status === 'pending' &&
      m.team1 &&
      m.team2 &&
      !m.team1.startsWith('Winner') &&
      !m.team1.startsWith('Loser') &&
      !m.team2.startsWith('Winner') &&
      !m.team2.startsWith('Loser') &&
      m.team1 !== 'TBD' &&
      m.team2 !== 'TBD'
    ) {
      m.status = 'scheduled'
    }
  }

  return nextMatches
}

/**
 * Recursively finds all downstream knockout matches that depend on `sourceMatchId`
 * and already have completed/entered scores (requiring Admin confirmation & cascade reset on edit).
 */
export function findDownstreamKnockoutDependencies(
  matches: BracketMatch[],
  sourceMatchId: string
): BracketMatch[] {
  const byId = new Map(matches.map((m) => [m.id, m]))
  const visited = new Set<string>()
  const affected: BracketMatch[] = []
  const queue = [sourceMatchId]

  while (queue.length > 0) {
    const curId = queue.shift()!
    const cur = byId.get(curId)
    if (!cur) continue

    const childIds = [
      cur.nextMatchId,
      cur.loserNextMatchId,
      ...matches
        .filter((m) => m.homeSourceRef === curId || m.awaySourceRef === curId)
        .map((m) => m.id),
    ].filter((id): id is string => Boolean(id))

    for (const cid of childIds) {
      if (visited.has(cid)) continue
      visited.add(cid)
      const child = byId.get(cid)
      if (child) {
        if (child.status === 'completed' || child.score1 !== undefined || child.score2 !== undefined) {
          affected.push(child)
        }
        queue.push(cid)
      }
    }
  }

  return affected
}

/**
 * Propagates winner AND optional loser from `updatedMatch` forward,
 * and if `cascadeReset === true`, resets scores/winners/statuses on all downstream dependent matches cleanly.
 */
export function propagateKnockoutResult(
  allMatches: BracketMatch[],
  updatedMatch: BracketMatch,
  cascadeReset: boolean = false
): BracketMatch[] {
  const nextMatches = allMatches.map((m) => (m.id === updatedMatch.id ? updatedMatch : { ...m }))
  const byId = new Map(nextMatches.map((m) => [m.id, m]))

  // If cascading reset requested on a prior completed score edit, clear all downstream match results first
  if (cascadeReset) {
    const visited = new Set<string>()
    const queue = [updatedMatch.id]
    while (queue.length > 0) {
      const curId = queue.shift()!
      const cur = byId.get(curId)
      if (!cur) continue
      const children = [
        cur.nextMatchId,
        cur.loserNextMatchId,
        ...nextMatches.filter((m) => m.homeSourceRef === curId || m.awaySourceRef === curId).map((m) => m.id),
      ].filter((id): id is string => Boolean(id))

      for (const cid of children) {
        if (visited.has(cid)) continue
        visited.add(cid)
        const child = byId.get(cid)
        if (child) {
          child.score1 = undefined
          child.score2 = undefined
          child.setScores = undefined
          child.winner = undefined
          child.winnerPairId = undefined
          child.loserPairId = undefined
          child.loserName = undefined
          child.status = 'pending'
          queue.push(cid)
        }
      }
    }
  }

  const winningPlayers = updatedMatch.winnerPairId === updatedMatch.pair1Id
    ? (updatedMatch.team1Players || [])
    : (updatedMatch.team2Players || [])
  const loserPairId = updatedMatch.winnerPairId === updatedMatch.pair1Id
    ? updatedMatch.pair2Id
    : updatedMatch.pair1Id
  const loserName = updatedMatch.winner === updatedMatch.team1
    ? updatedMatch.team2
    : updatedMatch.team1
  const loserPlayers = loserPairId === updatedMatch.pair1Id
    ? (updatedMatch.team1Players || [])
    : (updatedMatch.team2Players || [])

  // Advance Winner
  if (updatedMatch.nextMatchId && byId.has(updatedMatch.nextMatchId)) {
    const nextM = byId.get(updatedMatch.nextMatchId)!
    const slot = updatedMatch.nextMatchSlot || (nextM.homeSourceRef === updatedMatch.id ? 1 : nextM.awaySourceRef === updatedMatch.id ? 2 : (updatedMatch.matchNumber % 2 === 1 ? 1 : 2))
    if (slot === 1) {
      nextM.pair1Id = updatedMatch.winnerPairId
      nextM.team1 = updatedMatch.winner || 'TBD'
      nextM.team1Players = winningPlayers
    } else {
      nextM.pair2Id = updatedMatch.winnerPairId
      nextM.team2 = updatedMatch.winner || 'TBD'
      nextM.team2Players = winningPlayers
    }
    const ready =
      nextM.team1 &&
      nextM.team2 &&
      !nextM.team1.startsWith('Winner') &&
      !nextM.team1.startsWith('Loser') &&
      !nextM.team2.startsWith('Winner') &&
      !nextM.team2.startsWith('Loser') &&
      nextM.team1 !== 'TBD' &&
      nextM.team2 !== 'TBD'
    if (nextM.status !== 'completed' && ready) {
      nextM.status = 'scheduled'
    }
  }

  // Advance Loser (e.g. SF losers -> 3rd Place Match)
  if (updatedMatch.loserNextMatchId && byId.has(updatedMatch.loserNextMatchId)) {
    const lM = byId.get(updatedMatch.loserNextMatchId)!
    const lSlot = updatedMatch.loserNextSlot || (lM.homeSourceRef === updatedMatch.id ? 1 : 2)
    if (lSlot === 1) {
      lM.pair1Id = loserPairId
      lM.team1 = loserName || 'TBD'
      lM.team1Players = loserPlayers
    } else {
      lM.pair2Id = loserPairId
      lM.team2 = loserName || 'TBD'
      lM.team2Players = loserPlayers
    }
    const ready =
      lM.team1 &&
      lM.team2 &&
      !lM.team1.startsWith('Loser') &&
      !lM.team2.startsWith('Loser') &&
      lM.team1 !== 'TBD' &&
      lM.team2 !== 'TBD'
    if (lM.status !== 'completed' && ready) {
      lM.status = 'scheduled'
    }
  }

  return nextMatches
}
