import { NextResponse } from 'next/server'
import {
  getPickleballStateDocument,
  savePickleballStateDocument,
  getTournaments,
  createTournament,
  updateTournament,
  deleteTournament,
} from '@/lib/pickleball/service'
import { getSession, hasPickleballStaffAccess, hasPickleballAdminAccess } from '@/lib/auth/session'
import {
  Tournament,
  TournamentPair,
  TournamentBracketBox,
  BracketMatch,
  BracketSlot,
  KnockoutTemplateType,
  TournamentMainCategory,
  TournamentDivisionTier,
  TournamentAuditLog,
  getPairDisplayName,
} from '@/lib/data'
import {
  DEFAULT_SCORING_RULES,
  normalizeMainCategory,
  normalizeDivisionTier,
  normalizeSingleTournamentLevel,
  resolveLevelParts,
  validatePairForTournamentLevel,
  buildDivisionKey,
  validateFixedPairRegistration,
  runDivisionAssignmentRoulette,
  generateSequentialBracketBoxes,
  generateSeededSnakeBracketBoxes,
  runBracketBoxAssignmentRoulette,
  generateRoundRobinMatchesForBox,
  validateMatchScore,
  computeBracketStandings,
  isBoxGroupStageComplete,
  generateQualifierSlotsFromStandings,
  generatePresetKnockoutBlueprint,
  validateKnockoutBlueprint,
  materializeKnockoutBlueprint,
  findDownstreamKnockoutDependencies,
  propagateKnockoutResult,
  generateKnockoutRoundFromQualifiers,
} from '@/lib/tournament-engine'
import { prisma } from '@/lib/prisma'

function appendAudit(
  tournament: Tournament,
  action: string,
  actorUsername: string,
  details: string
): TournamentAuditLog {
  const entry: TournamentAuditLog = {
    id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    tournamentId: tournament.id,
    action,
    actorUsername,
    details,
    createdAt: new Date().toISOString(),
  }
  tournament.auditLogs = [entry, ...(tournament.auditLogs || [])].slice(0, 100)

  prisma.pickleballTournamentAuditLog
    .create({
      data: {
        id: entry.id,
        tournamentId: tournament.id,
        action: entry.action,
        actorUsername: entry.actorUsername,
        details: entry.details,
      },
    })
    .catch(() => {})

  return entry
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const tournamentId = searchParams.get('id')
    const session = await getSession()
    const isAdmin = Boolean(session && hasPickleballStaffAccess(session))

    const tournaments = await getTournaments()
    const visible = isAdmin ? tournaments : tournaments.filter((t) => t.published !== false)

    if (tournamentId) {
      const found = visible.find((t) => t.id === tournamentId)
      if (!found) {
        return NextResponse.json({ error: 'Tournament not found' }, { status: 404 })
      }
      return NextResponse.json(found)
    }

    return NextResponse.json(visible)
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to get tournaments' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json(
      { error: 'Unauthorized. Owner or Admin authentication required for tournament operations.' },
      { status: 403 }
    )
  }

  const actor = session.username || 'admin'

  try {
    const body = await request.json()
    const action = body.action as string | undefined

    // Legacy plain creation without `action`
    if (!action || action === 'create_tournament') {
      if (!body.name || !body.date) {
        return NextResponse.json({ error: 'Tournament name and date are required' }, { status: 400 })
      }

      const scoringRules = {
        ...DEFAULT_SCORING_RULES,
        ...(body.scoringRules || {}),
        qualifiersPerBracket: Number(body.qualifiersPerBracket || body.scoringRules?.qualifiersPerBracket || 2),
        maxPairsPerBracket: Number(body.maxPairsPerBracket || body.scoringRules?.maxPairsPerBracket || 4),
      }

      const rawLevel = body.selectedLevel || body.type || 'Beginner'
      const levelParts =
        String(rawLevel).toLowerCase() === 'open category' || String(rawLevel).toLowerCase() === 'team event'
          ? { canonicalLevel: rawLevel, divisionMode: body.divisionMode || 'manual' }
          : {
              canonicalLevel: normalizeSingleTournamentLevel(rawLevel),
              divisionMode: body.divisionMode || 'manual',
            }

      const tournament = await createTournament({
        ...body,
        type: body.type || levelParts.canonicalLevel,
        selectedLevel: levelParts.canonicalLevel,
        scoringRules,
        qualifiersPerBracket: scoringRules.qualifiersPerBracket,
        maxPairsPerBracket: scoringRules.maxPairsPerBracket,
        divisionMode: levelParts.divisionMode,
        confirmedQualifierIds: {},
        bracketBoxes: [],
        auditLogs: [],
      })
      return NextResponse.json(tournament, { status: 201 })
    }

    const tournamentId = body.tournamentId || body.id
    if (!tournamentId) {
      return NextResponse.json({ error: 'Tournament ID is required' }, { status: 400 })
    }

    const state = await getPickleballStateDocument()
    const tournaments: Tournament[] = Array.isArray(state.tournaments) ? state.tournaments : []
    const tIndex = tournaments.findIndex((t) => t.id === tournamentId)
    if (tIndex === -1) {
      return NextResponse.json({ error: 'Tournament not found' }, { status: 404 })
    }

    const tournament: Tournament = { ...tournaments[tIndex] }
    const pairs: TournamentPair[] = Array.isArray(tournament.pairs) ? [...tournament.pairs] : []
    const bracketBoxes: TournamentBracketBox[] = Array.isArray(tournament.bracketBoxes)
      ? [...tournament.bracketBoxes]
      : []
    const bracketMatches: BracketMatch[] = Array.isArray(state.bracketMatches)
      ? [...state.bracketMatches]
      : []
    const rules = {
      ...DEFAULT_SCORING_RULES,
      ...(tournament.scoringRules || {}),
      qualifiersPerBracket:
        tournament.qualifiersPerBracket ?? tournament.scoringRules?.qualifiersPerBracket ?? 2,
      maxPairsPerBracket:
        tournament.maxPairsPerBracket ?? tournament.scoringRules?.maxPairsPerBracket ?? 4,
    }

    // ─── 1. REGISTER FIXED PAIR ─────────────────────────────────────────────
    if (action === 'register_pair') {
      const { player1, player2, pairName, extraPlayers, category, division } = body
      const check = validateFixedPairRegistration(pairs, player1 || '', player2 || '')
      if (!check.valid) {
        return NextResponse.json({ error: check.error }, { status: 400 })
      }

      const activeTournLevel = tournament.selectedLevel || tournament.type
      const levelCheck = validatePairForTournamentLevel(activeTournLevel, category, division)
      if (!levelCheck.valid) {
        return NextResponse.json({ error: levelCheck.error }, { status: 400 })
      }

      const isSingleLevelTourn =
        Boolean(activeTournLevel) &&
        activeTournLevel.toLowerCase() !== 'open category' &&
        activeTournLevel.toLowerCase() !== 'team event'

      let mainCat: TournamentMainCategory
      let tier: TournamentDivisionTier | null
      let divisionKey: string | null

      if (isSingleLevelTourn) {
        const tParts = resolveLevelParts(activeTournLevel)
        mainCat = tParts.category
        if (tParts.division) {
          tier = tParts.division
          divisionKey = tParts.divisionKey
        } else {
          // Base level (Beginner / Novice / Intermediate): stay strictly in single level unless roulette explicitly chosen
          tier = tournament.divisionMode === 'roulette' ? normalizeDivisionTier(division) : null
          divisionKey = tier ? buildDivisionKey(mainCat, tier) : (tournament.divisionMode === 'roulette' ? null : tParts.canonicalLevel)
        }
      } else {
        mainCat = normalizeMainCategory(category || tournament.type)
        tier = normalizeDivisionTier(division)
        divisionKey = tier ? buildDivisionKey(mainCat, tier) : null
      }

      const newPair: TournamentPair = {
        id: `pair-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        tournamentId,
        pairName: pairName && String(pairName).trim() ? String(pairName).trim() : undefined,
        player1: String(player1).trim(),
        player2: String(player2).trim(),
        extraPlayers: Array.isArray(extraPlayers) ? extraPlayers : undefined,
        category: mainCat,
        division: tier,
        divisionKey,
        divisionSource: divisionKey && !division ? 'manual' : tier ? 'manual' : 'roulette',
        divisionLocked: Boolean(divisionKey),
        bracketBoxId: null,
        bracketLabel: null,
        seed: pairs.length + 1,
        status: 'active',
      }

      const nextPairs = [...pairs, newPair]
      tournament.pairs = nextPairs
      tournament.registeredTeams = nextPairs.length
      appendAudit(
        tournament,
        'REGISTER_PAIR',
        actor,
        `Registered fixed pair "${getPairDisplayName(newPair)}" (${divisionKey || `${mainCat} → Pending Division Roulette`})`
      )

      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({ success: true, pair: newPair, tournament }, { status: 201 })
    }

    // ─── 2. UPDATE FIXED PAIR ───────────────────────────────────────────────
    if (action === 'update_pair') {
      const { pairId, player1, player2, pairName, category, division, seed, extraPlayers } = body
      const existing = pairs.find((p) => p.id === pairId)
      if (!existing) {
        return NextResponse.json({ error: 'Pair not found' }, { status: 404 })
      }

      const p1 = (player1 ?? existing.player1).trim()
      const p2 = (player2 ?? existing.player2).trim()
      const check = validateFixedPairRegistration(pairs, p1, p2, pairId)
      if (!check.valid) {
        return NextResponse.json({ error: check.error }, { status: 400 })
      }

      const mainCat = category !== undefined ? normalizeMainCategory(category) : normalizeMainCategory(existing.category)
      const tier = division !== undefined ? normalizeDivisionTier(division) : existing.division ?? null
      const divisionKey = tier ? buildDivisionKey(mainCat, tier) : null

      const oldLabel = getPairDisplayName(existing)
      const updatedPair: TournamentPair = {
        ...existing,
        pairName: pairName !== undefined ? (String(pairName).trim() || undefined) : existing.pairName,
        player1: p1,
        player2: p2,
        extraPlayers: extraPlayers !== undefined ? extraPlayers : existing.extraPlayers,
        category: mainCat,
        division: tier,
        divisionKey,
        divisionSource: division !== undefined ? (tier ? 'manual' : 'roulette') : existing.divisionSource,
        divisionLocked: division !== undefined ? Boolean(tier) : existing.divisionLocked,
        seed: seed !== undefined ? Number(seed) : existing.seed,
      }
      const newLabel = getPairDisplayName(updatedPair)

      tournament.pairs = pairs.map((p) => (p.id === pairId ? updatedPair : p))

      // Sync label in any tournament matches referencing this pair
      state.bracketMatches = bracketMatches.map((m) => {
        if (m.tournamentId !== tournamentId) return m
        const isSide1 = m.pair1Id === pairId || m.team1 === oldLabel
        const isSide2 = m.pair2Id === pairId || m.team2 === oldLabel
        if (!isSide1 && !isSide2) return m
        return {
          ...m,
          team1: isSide1 ? newLabel : m.team1,
          team1Players: isSide1 ? [p1, p2] : m.team1Players,
          team2: isSide2 ? newLabel : m.team2,
          team2Players: isSide2 ? [p1, p2] : m.team2Players,
          winner: m.winner === oldLabel ? newLabel : m.winner,
        }
      })

      appendAudit(tournament, 'UPDATE_PAIR', actor, `Updated fixed pair "${oldLabel}" → "${newLabel}"`)
      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({ success: true, pair: updatedPair, tournament })
    }

    // ─── 3. DELETE FIXED PAIR ───────────────────────────────────────────────
    if (action === 'delete_pair') {
      const { pairId } = body
      const existing = pairs.find((p) => p.id === pairId)
      if (!existing) {
        return NextResponse.json({ error: 'Pair not found' }, { status: 404 })
      }

      if (existing.bracketBoxId) {
        const box = bracketBoxes.find((b) => b.id === existing.bracketBoxId)
        if (box?.locked) {
          return NextResponse.json(
            { error: `Cannot delete pair "${getPairDisplayName(existing)}" because ${box.name} is locked. Reset brackets first.` },
            { status: 400 }
          )
        }
        tournament.bracketBoxes = bracketBoxes.map((b) =>
          b.id === existing.bracketBoxId ? { ...b, pairIds: b.pairIds.filter((id) => id !== pairId) } : b
        )
      }

      const nextPairs = pairs.filter((p) => p.id !== pairId)
      tournament.pairs = nextPairs
      tournament.registeredTeams = nextPairs.length
      appendAudit(tournament, 'DELETE_PAIR', actor, `Removed pair "${getPairDisplayName(existing)}"`)

      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({ success: true, tournament })
    }

    // ─── 4. STAGE 1: DIVISION ROULETTE (RANDOMIZE / FINALIZE / RESET) ───────
    if (action === 'run_division_roulette') {
      const category = normalizeMainCategory(body.category || 'Beginner')
      const { assignments, skippedManualCount } = runDivisionAssignmentRoulette(pairs, category, {
        includeUnlockedRoulettePairs: true,
      })

      if (assignments.length === 0) {
        return NextResponse.json(
          {
            error:
              skippedManualCount > 0
                ? `All ${skippedManualCount} pairs in ${category} already have locked/manual divisions.`
                : `No eligible pairs registered under ${category} category.`,
          },
          { status: 400 }
        )
      }

      return NextResponse.json({
        success: true,
        category,
        assignments,
        skippedManualCount,
      })
    }

    if (action === 'finalize_divisions') {
      const assignments: Array<{ pairId: string; category: TournamentMainCategory; division: TournamentDivisionTier; divisionKey: string }> =
        body.assignments || []
      if (!Array.isArray(assignments) || assignments.length === 0) {
        return NextResponse.json({ error: 'No division assignments provided to finalize.' }, { status: 400 })
      }

      const mapById = new Map(assignments.map((a) => [a.pairId, a]))
      tournament.pairs = pairs.map((p) => {
        const assigned = mapById.get(p.id)
        if (!assigned) return p
        // Respect existing manual/locked divisions — never overwrite
        if (p.divisionLocked || (p.divisionSource === 'manual' && p.division)) {
          return p
        }
        return {
          ...p,
          category: assigned.category,
          division: assigned.division,
          divisionKey: assigned.divisionKey,
          divisionSource: 'roulette',
          divisionLocked: true,
        }
      })

      appendAudit(
        tournament,
        'FINALIZE_DIVISION_ROULETTE',
        actor,
        `Finalized & locked roulette division assignments for ${assignments.length} fixed pairs.`
      )
      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({ success: true, tournament })
    }

    if (action === 'reset_divisions') {
      const category = body.category ? normalizeMainCategory(body.category) : null
      tournament.pairs = pairs.map((p) => {
        if (category && normalizeMainCategory(p.category) !== category) return p
        return {
          ...p,
          division: null,
          divisionKey: null,
          divisionSource: 'roulette',
          divisionLocked: false,
          bracketBoxId: null,
          bracketLabel: null,
        }
      })
      // Also clear bracket boxes & group matches for reset category
      tournament.bracketBoxes = bracketBoxes.filter((b) =>
        category ? !b.divisionKey.endsWith(category) : false
      )
      state.bracketMatches = bracketMatches.filter((m) => {
        if (m.tournamentId !== tournamentId) return true
        if (!category) return false
        return !(m.divisionKey || '').endsWith(category)
      })

      appendAudit(
        tournament,
        'RESET_DIVISIONS',
        actor,
        `Reset division and bracket assignments${category ? ` for ${category}` : ' for entire tournament'}.`
      )
      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({ success: true, tournament })
    }

    // ─── 5. STAGE 2: SEQUENTIAL / ROULETTE BRACKETS + MANUAL MOVE ────────────
    if (action === 'run_bracket_sequential') {
      const divisionKey = (body.divisionKey || tournament.selectedLevel || tournament.type || 'Beginner') as string
      const maxPairsPerBracket = Number(body.maxPairsPerBracket || rules.maxPairsPerBracket || 4)
      const qualifiersCount = Number(body.qualifiersPerBracket || rules.qualifiersPerBracket || 2)
      const confirmOverwrite = Boolean(body.confirmOverwrite)

      const existingLockedBox = bracketBoxes.find((b) => b.divisionKey === divisionKey && b.locked)
      if (existingLockedBox && !confirmOverwrite) {
        return NextResponse.json(
          { error: `Brackets for ${divisionKey} are already finalized and locked. Confirm overwrite or reset brackets first.` },
          { status: 400 }
        )
      }

      const result = generateSequentialBracketBoxes(
        tournamentId,
        pairs,
        divisionKey,
        maxPairsPerBracket,
        qualifiersCount
      )

      if (result.boxes.length === 0) {
        return NextResponse.json(
          { error: `No active pairs registered under "${divisionKey}" yet.` },
          { status: 400 }
        )
      }

      return NextResponse.json({
        success: true,
        divisionKey,
        mode: 'sequential',
        boxes: result.boxes,
        pairAssignments: result.pairAssignments,
      })
    }

    if (action === 'run_bracket_seeded') {
      const divisionKey = (body.divisionKey || tournament.selectedLevel || tournament.type || 'Beginner') as string
      const maxPairsPerBracket = Number(body.maxPairsPerBracket || rules.maxPairsPerBracket || 4)
      const qualifiersCount = Number(body.qualifiersPerBracket || rules.qualifiersPerBracket || 2)
      const confirmOverwrite = Boolean(body.confirmOverwrite)

      const existingLockedBox = bracketBoxes.find((b) => b.divisionKey === divisionKey && b.locked)
      if (existingLockedBox && !confirmOverwrite) {
        return NextResponse.json(
          { error: `Brackets for ${divisionKey} are already finalized and locked. Confirm overwrite or reset brackets first.` },
          { status: 400 }
        )
      }

      const result = generateSeededSnakeBracketBoxes(
        tournamentId,
        pairs,
        divisionKey,
        maxPairsPerBracket,
        qualifiersCount
      )

      if (result.boxes.length === 0) {
        return NextResponse.json(
          { error: `No active pairs registered under "${divisionKey}" yet.` },
          { status: 400 }
        )
      }

      return NextResponse.json({
        success: true,
        divisionKey,
        mode: 'seeded',
        boxes: result.boxes,
        pairAssignments: result.pairAssignments,
      })
    }

    if (action === 'run_bracket_roulette') {
      const divisionKey = (body.divisionKey || tournament.selectedLevel || tournament.type || 'Beginner') as string
      const maxPairsPerBracket = Number(body.maxPairsPerBracket || rules.maxPairsPerBracket || 4)
      const qualifiersCount = Number(body.qualifiersPerBracket || rules.qualifiersPerBracket || 2)
      const confirmOverwrite = Boolean(body.confirmOverwrite)

      if (!divisionKey) {
        return NextResponse.json({ error: 'Division or tournament level is required.' }, { status: 400 })
      }

      const existingLockedBox = bracketBoxes.find((b) => b.divisionKey === divisionKey && b.locked)
      if (existingLockedBox && !confirmOverwrite) {
        return NextResponse.json(
          { error: `Bracket boxes for ${divisionKey} are already finalized and locked. Reset or confirm reshuffle first.` },
          { status: 400 }
        )
      }

      const result = runBracketBoxAssignmentRoulette(
        tournamentId,
        pairs,
        divisionKey,
        maxPairsPerBracket,
        qualifiersCount
      )

      if (result.boxes.length === 0) {
        return NextResponse.json(
          { error: `No active pairs assigned to "${divisionKey}" yet.` },
          { status: 400 }
        )
      }

      return NextResponse.json({
        success: true,
        divisionKey,
        mode: 'roulette',
        boxes: result.boxes,
        pairAssignments: result.pairAssignments,
      })
    }

    if (action === 'move_pair_bracket') {
      const { pairId, targetBoxId, divisionKey } = body
      if (!pairId || !targetBoxId) {
        return NextResponse.json({ error: 'pairId and targetBoxId are required.' }, { status: 400 })
      }

      const targetPair = pairs.find((p) => p.id === pairId)
      const targetBox = bracketBoxes.find((b) => b.id === targetBoxId)
      if (!targetPair || !targetBox) {
        return NextResponse.json({ error: 'Fixed pair or target bracket not found.' }, { status: 404 })
      }

      // Guard against moving pairs while scored matches exist
      const hasScoredGroupMatch = bracketMatches.some(
        (m) =>
          m.tournamentId === tournamentId &&
          (!divisionKey || m.divisionKey === divisionKey) &&
          m.status === 'completed' &&
          (m.pair1Id === pairId || m.pair2Id === pairId)
      )
      if (hasScoredGroupMatch && !body.confirmForceMove) {
        return NextResponse.json(
          { error: `Pair "${getPairDisplayName(targetPair)}" already has completed match results. Reset group matches before moving brackets.` },
          { status: 400 }
        )
      }

      tournament.bracketBoxes = bracketBoxes.map((b) => {
        if (b.divisionKey !== targetBox.divisionKey) return b
        const filtered = b.pairIds.filter((id) => id !== pairId)
        if (b.id === targetBoxId) {
          return { ...b, pairIds: [...filtered, pairId] }
        }
        return { ...b, pairIds: filtered }
      })

      tournament.pairs = pairs.map((p) =>
        p.id === pairId ? { ...p, bracketBoxId: targetBox.id, bracketLabel: targetBox.label } : p
      )

      // Clear stale unplayed group matches for affected division so schedule stays valid
      state.bracketMatches = bracketMatches.filter(
        (m) => !(m.tournamentId === tournamentId && m.divisionKey === targetBox.divisionKey && m.stage === 'group')
      )

      appendAudit(
        tournament,
        'MOVE_PAIR_BRACKET',
        actor,
        `Moved fixed pair "${getPairDisplayName(targetPair)}" to ${targetBox.name} (${targetBox.divisionKey}).`
      )
      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({ success: true, tournament, bracketMatches: state.bracketMatches })
    }

    if (action === 'finalize_brackets') {
      const divisionKey = body.divisionKey as string
      const incomingBoxes: TournamentBracketBox[] = body.boxes || []
      if (!divisionKey || !Array.isArray(incomingBoxes) || incomingBoxes.length === 0) {
        return NextResponse.json({ error: 'Division key and bracket boxes are required.' }, { status: 400 })
      }

      // Validate: no duplicate pair across boxes and no unassigned pairs in division
      const seenPairIds = new Set<string>()
      for (const box of incomingBoxes) {
        for (const pid of box.pairIds) {
          if (seenPairIds.has(pid)) {
            return NextResponse.json(
              { error: 'Duplicate pair detected across bracket boxes. Every pair must belong to exactly one bracket box.' },
              { status: 400 }
            )
          }
          seenPairIds.add(pid)
        }
      }

      const lockedBoxes: TournamentBracketBox[] = incomingBoxes.map((b) => ({
        ...b,
        tournamentId,
        divisionKey,
        locked: true,
      }))

      // Merge into tournament bracketBoxes (replacing unlocked/same division boxes)
      const otherBoxes = bracketBoxes.filter((b) => b.divisionKey !== divisionKey)
      tournament.bracketBoxes = [...otherBoxes, ...lockedBoxes]

      // Update pair links
      const pairToBox = new Map<string, { boxId: string; label: string }>()
      lockedBoxes.forEach((b) => {
        b.pairIds.forEach((pid) => pairToBox.set(pid, { boxId: b.id, label: b.label }))
      })

      tournament.pairs = pairs.map((p) => {
        const assignment = pairToBox.get(p.id)
        if (assignment) {
          return { ...p, bracketBoxId: assignment.boxId, bracketLabel: assignment.label, status: 'active' }
        }
        return p
      })

      tournament.status = 'in-progress'
      appendAudit(
        tournament,
        'FINALIZE_BRACKETS',
        actor,
        `Finalized & locked ${lockedBoxes.length} bracket boxes (${lockedBoxes.map((b) => b.name).join(', ')}) for ${divisionKey}.`
      )

      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({ success: true, tournament, boxes: lockedBoxes })
    }

    if (action === 'reset_brackets') {
      const divisionKey = body.divisionKey as string
      if (!divisionKey) {
        return NextResponse.json({ error: 'Division key is required.' }, { status: 400 })
      }

      tournament.bracketBoxes = bracketBoxes.filter((b) => b.divisionKey !== divisionKey)
      tournament.pairs = pairs.map((p) =>
        p.divisionKey === divisionKey
          ? { ...p, bracketBoxId: null, bracketLabel: null, status: 'active' }
          : p
      )
      state.bracketMatches = bracketMatches.filter(
        (m) => !(m.tournamentId === tournamentId && m.divisionKey === divisionKey)
      )

      appendAudit(tournament, 'RESET_BRACKETS', actor, `Reset bracket boxes and matches for ${divisionKey}.`)
      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({ success: true, tournament, bracketMatches: state.bracketMatches })
    }

    // ─── 6. GENERATE INDEPENDENT ROUND-ROBIN MATCHES PER BRACKET BOX ─────────
    if (action === 'generate_group_matches') {
      const divisionKey = body.divisionKey as string
      if (!divisionKey) {
        return NextResponse.json({ error: 'Division key is required.' }, { status: 400 })
      }

      const divBoxes = bracketBoxes
        .filter((b) => b.divisionKey === divisionKey)
        .sort((a, b) => a.label.localeCompare(b.label))

      if (divBoxes.length === 0) {
        return NextResponse.json(
          { error: `No bracket boxes finalized for ${divisionKey}. Run Bracket Box Roulette first.` },
          { status: 400 }
        )
      }

      const pairsMap = new Map(pairs.map((p) => [p.id, p]))
      let nextNum = 1
      const generatedMatches: BracketMatch[] = []

      for (const box of divBoxes) {
        const boxMatches = generateRoundRobinMatchesForBox(
          tournamentId,
          divisionKey,
          box,
          pairsMap,
          tournament.date,
          nextNum
        )
        generatedMatches.push(...boxMatches)
        nextNum += boxMatches.length
      }

      // Preserve matches for other tournaments / divisions / knockout
      const existingScoredGroup = bracketMatches.some(
        (m) => m.tournamentId === tournamentId && m.divisionKey === divisionKey && m.stage === 'group' && m.status === 'completed'
      )
      if (existingScoredGroup && !body.confirmRegenerate) {
        return NextResponse.json(
          { error: `Confirmed group match scores already exist for ${divisionKey}. Confirm overwrite before regenerating the round-robin schedule.` },
          { status: 400 }
        )
      }

      const remainingMatches = bracketMatches.filter(
        (m) => !(m.tournamentId === tournamentId && m.divisionKey === divisionKey && m.stage === 'group')
      )

      state.bracketMatches = [...remainingMatches, ...generatedMatches]
      tournament.status = 'in-progress'

      appendAudit(
        tournament,
        'GENERATE_GROUP_MATCHES',
        actor,
        `Generated ${generatedMatches.length} independent round-robin matches across ${divBoxes.length} bracket boxes in ${divisionKey}.`
      )

      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({
        success: true,
        matches: generatedMatches,
        bracketMatches: state.bracketMatches,
        tournament,
      })
    }

    // ─── 7. SCHEDULE TIE-BREAKER DECIDER MATCH ──────────────────────────────
    if (action === 'schedule_decider_match') {
      const { divisionKey, bracketBoxId, pair1Id, pair2Id, court, date, time } = body
      const p1 = pairs.find((p) => p.id === pair1Id)
      const p2 = pairs.find((p) => p.id === pair2Id)
      const box = bracketBoxes.find((b) => b.id === bracketBoxId)
      if (!p1 || !p2 || !box) {
        return NextResponse.json({ error: 'Valid bracket box and two pairs are required.' }, { status: 400 })
      }

      const existingCount = bracketMatches.filter((m) => m.tournamentId === tournamentId).length
      const deciderMatch: BracketMatch = {
        id: `decider-${box.id}-${Date.now().toString(36)}`,
        tournamentId,
        stage: 'decider',
        divisionKey: divisionKey || box.divisionKey,
        bracketBoxId: box.id,
        bracketLabel: box.label,
        round: 'Decider',
        matchNumber: existingCount + 1,
        pair1Id: p1.id,
        pair2Id: p2.id,
        team1: getPairDisplayName(p1),
        team2: getPairDisplayName(p2),
        team1Players: [p1.player1, p1.player2],
        team2Players: [p2.player1, p2.player2],
        court: court || 'Before',
        date: date || tournament.date,
        time: time || '4:00 PM',
        status: 'scheduled',
      }

      state.bracketMatches = [...bracketMatches, deciderMatch]
      appendAudit(
        tournament,
        'SCHEDULE_DECIDER',
        actor,
        `Scheduled tie-break decider in ${box.name}: ${deciderMatch.team1} vs ${deciderMatch.team2}.`
      )
      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({ success: true, match: deciderMatch, bracketMatches: state.bracketMatches })
    }

    // ─── 8. SUBMIT OR EDIT CONFIRMED MATCH SCORE (ATOMIC + CASCADE RESET) ────
    if (action === 'submit_match_score') {
      const { matchId, score1, score2, setScores, confirmCascadeReset } = body
      const mIdx = bracketMatches.findIndex((m) => m.id === matchId && m.tournamentId === tournamentId)
      if (mIdx === -1) {
        return NextResponse.json({ error: 'Match not found in this tournament.' }, { status: 404 })
      }

      const targetMatch = bracketMatches[mIdx]
      if (targetMatch.isBye || targetMatch.team2 === 'BYE') {
        return NextResponse.json({ error: 'BYE rounds cannot be scored manually.' }, { status: 400 })
      }

      const validation = validateMatchScore(score1, score2, rules, setScores)
      if (!validation.valid) {
        return NextResponse.json({ error: validation.error }, { status: 400 })
      }

      const s1 = validation.score1!
      const s2 = validation.score2!
      const validatedSets = validation.setScores
      const sets1 = validatedSets?.length ? validatedSets.filter((s) => s.score1 > s.score2).length : s1
      const sets2 = validatedSets?.length ? validatedSets.filter((s) => s.score2 > s.score1).length : s2
      const winnerIsSide1 = sets1 > sets2
      const officialWinner = winnerIsSide1 ? targetMatch.team1 : targetMatch.team2
      const winnerPairId = winnerIsSide1 ? targetMatch.pair1Id : targetMatch.pair2Id
      const winningPlayers = winnerIsSide1
        ? targetMatch.team1Players || []
        : targetMatch.team2Players || []
      const loserName = winnerIsSide1 ? targetMatch.team2 : targetMatch.team1
      const loserPairId = winnerIsSide1 ? targetMatch.pair2Id : targetMatch.pair1Id

      const nowIso = new Date().toISOString()
      const wasPreviouslyCompleted = targetMatch.status === 'completed'

      // Warn and require explicit confirmation when editing an already-completed knockout match that feeds completed later matches
      let cascadeReset = false
      if (wasPreviouslyCompleted && targetMatch.stage === 'knockout') {
        const downstream = findDownstreamKnockoutDependencies(bracketMatches, targetMatch.id)
        if (downstream.length > 0 && targetMatch.winner !== officialWinner) {
          if (!confirmCascadeReset) {
            return NextResponse.json(
              {
                error: `Editing this result changes the winner and affects ${downstream.length} already-played downstream match(es) (${downstream.map((d) => `${d.round} #${d.matchNumber}`).join(', ')}). Confirm cascade reset to update the bracket.`,
                requiresCascadeReset: true,
                affectedMatches: downstream.map((d) => ({ id: d.id, round: d.round, matchNumber: d.matchNumber })),
              },
              { status: 409 }
            )
          }
          cascadeReset = true
        }
      }

      const updatedMatch: BracketMatch = {
        ...targetMatch,
        score1: s1,
        score2: s2,
        setScores: validatedSets,
        winner: officialWinner,
        winnerPairId,
        loserName,
        loserPairId,
        status: 'completed',
        scoreUpdatedBy: actor,
        scoreUpdatedAt: nowIso,
        confirmedBy: actor,
        confirmedAt: nowIso,
      }

      const nextMatches = propagateKnockoutResult(bracketMatches, updatedMatch, cascadeReset)

      // Clear stale tournament champion if Final itself was reset downstream
      if (cascadeReset && nextMatches.some((m) => m.tournamentId === tournamentId && m.round === 'Final' && m.status !== 'completed')) {
        tournament.championPairId = undefined
        tournament.championPairName = undefined
        tournament.championPlayers = undefined
        tournament.status = 'in-progress'
      }

      // If Final completed, mark tournament champion cleanly
      if (updatedMatch.round === 'Final') {
        tournament.championPairId = winnerPairId
        tournament.championPairName = officialWinner
        tournament.championPlayers = winningPlayers
        tournament.status = 'completed'
        tournament.pairs = pairs.map((p) => {
          if (winnerPairId && p.id === winnerPairId) return { ...p, status: 'champion' }
          if (getPairDisplayName(p) === officialWinner) return { ...p, status: 'champion' }
          return p
        })
      }

      // Auto-lock bracket box if all scheduled non-BYE group matches in that box are completed
      if (updatedMatch.bracketBoxId && (updatedMatch.stage === 'group' || updatedMatch.round === 'Group')) {
        const divGroupMatches = nextMatches.filter((m) => m.tournamentId === tournamentId)
        if (isBoxGroupStageComplete(updatedMatch.bracketBoxId, divGroupMatches)) {
          tournament.bracketBoxes = (tournament.bracketBoxes || []).map((b) =>
            b.id === updatedMatch.bracketBoxId ? { ...b, locked: true } : b
          )
        }
      }

      state.bracketMatches = nextMatches

      // Persist atomic match result record
      prisma.pickleballTournamentMatchResult
        .upsert({
          where: { matchId: updatedMatch.id },
          update: {
            score1: s1,
            score2: s2,
            winnerPairId: winnerPairId || null,
            winnerName: officialWinner,
            recordedBy: actor,
            confirmedAt: new Date(nowIso),
          },
          create: {
            id: `res-${updatedMatch.id}`,
            matchId: updatedMatch.id,
            tournamentId,
            bracketBoxId: updatedMatch.bracketBoxId || null,
            pair1Id: updatedMatch.pair1Id || null,
            pair2Id: updatedMatch.pair2Id || null,
            score1: s1,
            score2: s2,
            winnerPairId: winnerPairId || null,
            winnerName: officialWinner,
            recordedBy: actor,
            confirmedAt: new Date(nowIso),
          },
        })
        .catch(() => {})

      appendAudit(
        tournament,
        wasPreviouslyCompleted ? 'EDIT_CONFIRMED_SCORE' : 'CONFIRM_MATCH_SCORE',
        actor,
        `${wasPreviouslyCompleted ? 'Edited' : 'Confirmed'} ${updatedMatch.bracketLabel ? `Bracket ${updatedMatch.bracketLabel} ` : ''}${updatedMatch.round} #${updatedMatch.matchNumber}: ${updatedMatch.team1} (${s1}) vs ${updatedMatch.team2} (${s2}) → Winner: ${officialWinner}`
      )

      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      // Compute fresh standings for the affected bracket box if group/decider match
      let updatedStandings = null
      if (updatedMatch.bracketBoxId) {
        const box = bracketBoxes.find((b) => b.id === updatedMatch.bracketBoxId)
        if (box) {
          const pairsMap = new Map((tournament.pairs || []).map((p) => [p.id, p]))
          updatedStandings = computeBracketStandings(box, pairsMap, nextMatches, rules)
        }
      }

      return NextResponse.json({
        success: true,
        match: updatedMatch,
        bracketMatches: state.bracketMatches,
        tournament,
        standings: updatedStandings,
      })
    }

    // ─── 9. UPDATE MATCH SCHEDULE ───────────────────────────────────────────
    if (action === 'update_match_schedule') {
      const { matchId, court, date, time } = body
      state.bracketMatches = bracketMatches.map((m) =>
        m.id === matchId && m.tournamentId === tournamentId
          ? {
              ...m,
              court: court || m.court,
              date: date || m.date,
              time: time || m.time,
            }
          : m
      )
      appendAudit(tournament, 'UPDATE_MATCH_SCHEDULE', actor, `Updated schedule for match ${matchId} → ${court} ${date} ${time}`)
      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({ success: true, bracketMatches: state.bracketMatches, tournament })
    }

    // ─── 10. CONFIRM QUALIFIERS & GENERATE KNOCKOUT (SF -> FINAL -> CHAMPION) ──
    if (action === 'confirm_qualifiers') {
      const divisionKey = (body.divisionKey || tournament.selectedLevel || tournament.type) as string
      const qualifierIds: string[] = Array.isArray(body.qualifierIds) ? body.qualifierIds : []
      if (!divisionKey || qualifierIds.length < 2) {
        return NextResponse.json(
          { error: 'Please select at least 2 qualifying pairs before confirming.' },
          { status: 400 }
        )
      }

      const uniqueIds = Array.from(new Set(qualifierIds))
      tournament.confirmedQualifierIds = {
        ...(tournament.confirmedQualifierIds || {}),
        [divisionKey]: uniqueIds,
      }

      const qSet = new Set(uniqueIds)
      tournament.pairs = pairs.map((p) => {
        if (p.divisionKey !== divisionKey && buildDivisionKey(p.category || 'Beginner', p.division) !== divisionKey) {
          return p
        }
        return qSet.has(p.id) ? { ...p, status: 'qualified' } : { ...p, status: 'eliminated' }
      })

      appendAudit(
        tournament,
        'CONFIRM_QUALIFIERS',
        actor,
        `Confirmed ${uniqueIds.length} qualifying pairs for ${divisionKey}.`
      )
      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({ success: true, confirmedQualifierIds: uniqueIds, tournament })
    }

    if (action === 'generate_knockout_round') {
      const divisionKey = (body.divisionKey || tournament.selectedLevel || tournament.type) as string
      if (!divisionKey) {
        return NextResponse.json({ error: 'Division key is required.' }, { status: 400 })
      }

      const explicitQualifierIds: string[] | undefined =
        Array.isArray(body.qualifierIds) && body.qualifierIds.length > 0
          ? body.qualifierIds
          : tournament.confirmedQualifierIds?.[divisionKey]

      const pairsMap = new Map(pairs.map((p) => [p.id, p]))
      const koResult = generateKnockoutRoundFromQualifiers(
        tournamentId,
        divisionKey,
        bracketBoxes,
        pairsMap,
        bracketMatches,
        rules,
        tournament.date,
        explicitQualifierIds
      )

      if (koResult.error) {
        return NextResponse.json({ error: koResult.error }, { status: 400 })
      }

      const qualifiedIds = new Set(koResult.qualifiedPairs.map((q) => q.pairId))
      tournament.confirmedQualifierIds = {
        ...(tournament.confirmedQualifierIds || {}),
        [divisionKey]: Array.from(qualifiedIds),
      }
      tournament.pairs = pairs.map((p) => {
        if (p.divisionKey !== divisionKey && buildDivisionKey(p.category || 'Beginner', p.division) !== divisionKey) {
          return p
        }
        if (qualifiedIds.has(p.id)) {
          return { ...p, status: 'qualified' }
        }
        return { ...p, status: 'eliminated' }
      })

      const nonKoMatches = bracketMatches.filter(
        (m) => !(m.tournamentId === tournamentId && m.divisionKey === divisionKey && m.stage === 'knockout')
      )
      state.bracketMatches = [...nonKoMatches, ...koResult.matches]

      appendAudit(
        tournament,
        'GENERATE_KNOCKOUT_ROUND',
        actor,
        `Advanced ${koResult.qualifiedPairs.length} qualified pairs in ${divisionKey} to knockout stage (${koResult.matches.length} matches).`
      )

      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({
        success: true,
        qualifiedPairs: koResult.qualifiedPairs,
        matches: koResult.matches,
        bracketMatches: state.bracketMatches,
        tournament,
      })
    }

    // ─── 10B. GROUP MANUAL TIE-BREAK OVERRIDE & BRACKET BUILDER ACTIONS ─────
    if (action === 'save_tie_override') {
      const { bracketBoxId, orderedPairIds } = body
      if (!bracketBoxId || !Array.isArray(orderedPairIds)) {
        return NextResponse.json({ error: 'bracketBoxId and orderedPairIds are required.' }, { status: 400 })
      }
      const box = bracketBoxes.find((b) => b.id === bracketBoxId)
      if (!box) {
        return NextResponse.json({ error: 'Bracket box not found.' }, { status: 404 })
      }

      tournament.bracketBoxes = bracketBoxes.map((b) =>
        b.id === bracketBoxId ? { ...b, manualTieOrder: orderedPairIds } : b
      )
      appendAudit(
        tournament,
        'TIE_BREAK_OVERRIDE',
        actor,
        `Applied Admin manual tie-break order / coin toss for ${box.name} (${box.divisionKey}).`
      )
      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({ success: true, tournament })
    }

    if (action === 'generate_qualifier_slots') {
      const divisionKey = (body.divisionKey || tournament.selectedLevel || tournament.type) as string
      const qualifiersPerGroup = Number(body.qualifiersPerBracket || rules.qualifiersPerBracket || 2)
      const pairsMap = new Map(pairs.map((p) => [p.id, p]))
      const { slots, unresolvedTieErrors } = generateQualifierSlotsFromStandings(
        tournamentId,
        divisionKey,
        bracketBoxes,
        pairsMap,
        bracketMatches,
        rules,
        qualifiersPerGroup
      )

      if (unresolvedTieErrors.length > 0 && !body.ignoreTieWarnings) {
        return NextResponse.json(
          { error: unresolvedTieErrors[0], unresolvedTieErrors, slots },
          { status: 400 }
        )
      }

      const otherSlots = (tournament.bracketSlots || []).filter((s) => s.divisionKey !== divisionKey)
      tournament.bracketSlots = [...otherSlots, ...slots]
      tournament.confirmedQualifierIds = {
        ...(tournament.confirmedQualifierIds || {}),
        [divisionKey]: slots.map((s) => s.pairId).filter((id): id is string => Boolean(id)),
      }

      appendAudit(
        tournament,
        'GENERATE_QUALIFIER_SLOTS',
        actor,
        `Generated ${slots.length} qualifier slot(s) (${slots.map((s) => s.slotCode).join(', ')}) for ${divisionKey}.`
      )
      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({ success: true, slots, tournament })
    }

    if (action === 'preview_knockout_preset') {
      const divisionKey = (body.divisionKey || tournament.selectedLevel || tournament.type) as string
      const template = (body.template || 'cross-group') as KnockoutTemplateType
      const startingRound =
        body.startingRound === 'FINAL' || body.startingRound === 'QF' || body.startingRound === 'SF'
          ? body.startingRound
          : undefined
      const includeThirdPlace = Boolean(body.includeThirdPlace ?? rules.includeThirdPlace ?? true)
      const qualifiersPerGroup = Number(body.qualifiersPerBracket || rules.qualifiersPerBracket || 2)
      const pairsMap = new Map(pairs.map((p) => [p.id, p]))

      const { slots, unresolvedTieErrors } = generateQualifierSlotsFromStandings(
        tournamentId,
        divisionKey,
        bracketBoxes,
        pairsMap,
        bracketMatches,
        rules,
        qualifiersPerGroup
      )

      const preset = generatePresetKnockoutBlueprint(tournamentId, divisionKey, slots, template, {
        startingRound,
        includeThirdPlace,
        defaultDate: tournament.date,
      })

      if (preset.error) {
        return NextResponse.json({ error: preset.error }, { status: 400 })
      }

      const validation = validateKnockoutBlueprint(preset.matches, slots)
      return NextResponse.json({
        success: true,
        divisionKey,
        template,
        suggestedStartingRound: preset.suggestedStartingRound,
        activeStartingRound: preset.activeStartingRound,
        slots,
        matches: preset.matches,
        validation,
        unresolvedTieErrors,
      })
    }

    if (action === 'save_custom_knockout_bracket') {
      const divisionKey = (body.divisionKey || tournament.selectedLevel || tournament.type) as string
      const template = (body.template || 'custom') as KnockoutTemplateType
      const incomingMatches: BracketMatch[] = Array.isArray(body.matches) ? body.matches : []
      const incomingSlots: BracketSlot[] | undefined = Array.isArray(body.slots) ? body.slots : undefined
      const pairsMap = new Map(pairs.map((p) => [p.id, p]))

      const slots =
        incomingSlots && incomingSlots.length > 0
          ? incomingSlots
          : generateQualifierSlotsFromStandings(
              tournamentId,
              divisionKey,
              bracketBoxes,
              pairsMap,
              bracketMatches,
              rules
            ).slots

      const validation = validateKnockoutBlueprint(incomingMatches, slots)
      if (!validation.valid) {
        return NextResponse.json(
          { error: validation.errors[0], validation },
          { status: 400 }
        )
      }

      if (validation.warnings.length > 0 && !body.allowSameGroupWarning) {
        return NextResponse.json(
          {
            error: validation.warnings[0],
            requiresWarningOverride: true,
            validation,
          },
          { status: 409 }
        )
      }

      const materialized = materializeKnockoutBlueprint(incomingMatches, slots)
      const qualifiedIds = new Set(slots.map((s) => s.pairId).filter((id): id is string => Boolean(id)))

      const otherSlots = (tournament.bracketSlots || []).filter((s) => s.divisionKey !== divisionKey)
      tournament.bracketSlots = [...otherSlots, ...slots]
      tournament.bracketTemplate = template
      tournament.confirmedQualifierIds = {
        ...(tournament.confirmedQualifierIds || {}),
        [divisionKey]: Array.from(qualifiedIds),
      }
      tournament.pairs = pairs.map((p) => {
        if (p.divisionKey !== divisionKey && buildDivisionKey(p.category || 'Beginner', p.division) !== divisionKey) {
          return p
        }
        return qualifiedIds.has(p.id) ? { ...p, status: 'qualified' } : { ...p, status: 'eliminated' }
      })
      tournament.championPairId = undefined
      tournament.championPairName = undefined
      tournament.championPlayers = undefined

      const nonKoMatches = bracketMatches.filter(
        (m) => !(m.tournamentId === tournamentId && m.divisionKey === divisionKey && m.stage === 'knockout')
      )
      state.bracketMatches = [...nonKoMatches, ...materialized]

      appendAudit(
        tournament,
        'SAVE_CUSTOM_KNOCKOUT_BRACKET',
        actor,
        `Saved ${template} knockout bracket for ${divisionKey} (${slots.length} slots → ${materialized.length} knockout matches).`
      )
      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({
        success: true,
        slots,
        matches: materialized,
        bracketMatches: state.bracketMatches,
        validation,
        tournament,
      })
    }

    // ─── 11. UPDATE SCORING & QUALIFICATION RULES ───────────────────────────
    if (action === 'update_scoring_rules') {
      const nextRules = {
        ...rules,
        pointsToWin: Math.max(1, Number(body.pointsToWin || rules.pointsToWin)),
        winByTwo: body.winByTwo !== undefined ? Boolean(body.winByTwo) : rules.winByTwo,
        allowTies: body.allowTies !== undefined ? Boolean(body.allowTies) : rules.allowTies,
        bestOf: body.bestOf === 3 ? (3 as const) : (1 as const),
        includeThirdPlace:
          body.includeThirdPlace !== undefined ? Boolean(body.includeThirdPlace) : Boolean(rules.includeThirdPlace),
        qualifiersPerBracket: Math.max(1, Number(body.qualifiersPerBracket || rules.qualifiersPerBracket)),
        maxPairsPerBracket: Math.max(2, Number(body.maxPairsPerBracket || rules.maxPairsPerBracket)),
      }
      tournament.scoringRules = nextRules
      tournament.qualifiersPerBracket = nextRules.qualifiersPerBracket
      tournament.maxPairsPerBracket = nextRules.maxPairsPerBracket

      // Sync qualifiers count on unlocked boxes
      tournament.bracketBoxes = bracketBoxes.map((b) =>
        b.locked ? b : { ...b, qualifiersCount: nextRules.qualifiersPerBracket, maxPairs: nextRules.maxPairsPerBracket }
      )

      appendAudit(
        tournament,
        'UPDATE_SCORING_RULES',
        actor,
        `Updated rules: bestOf=${nextRules.bestOf}, play to ${nextRules.pointsToWin}, win-by-2=${nextRules.winByTwo}, 3rdPlace=${nextRules.includeThirdPlace}, qualifiers=${nextRules.qualifiersPerBracket}/box.`
      )
      tournaments[tIndex] = tournament
      state.tournaments = tournaments
      await savePickleballStateDocument(state)

      return NextResponse.json({ success: true, tournament })
    }

    return NextResponse.json({ error: `Unknown tournament action "${action}"` }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Tournament operation failed' }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const body = await request.json()
    const { id, ...updates } = body
    if (!id) {
      return NextResponse.json({ error: 'Tournament ID is required' }, { status: 400 })
    }

    const updated = await updateTournament(id, updates)
    return NextResponse.json(updated || { ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to update tournament' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballAdminAccess(session)) {
    return NextResponse.json({ error: 'Only Pickleball Admin can delete tournaments' }, { status: 403 })
  }

  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    if (!id) {
      return NextResponse.json({ error: 'Tournament ID is required' }, { status: 400 })
    }

    await deleteTournament(id)
    return NextResponse.json({ ok: true, message: 'Tournament deleted' })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to delete tournament' }, { status: 500 })
  }
}
