import { NextResponse } from 'next/server'
import { getPickleballStateDocument, savePickleballStateDocument } from '@/lib/pickleball/service'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'
import {
  AIQueuePlayer,
  LeaderboardPlayer,
  OpponentHistoryRecord,
  QueueMatchup,
  QueuePair,
  QueueSettings,
  QueueSkillLevel,
  getPickleballCourtName,
  getPickleballCourtNames,
  isSamePickleballCourt,
} from '@/lib/data'
import {
  DEFAULT_QUEUE_SETTINGS,
  buildSuggestedNextMatch,
  computeQueueLeaderboard,
  generateMatchupsFromPairs,
  generateMixRound,
  generatePairsFromPlayers,
  getHistoricalEncounterScore as engineGetHistoricalEncounterScore,
  normalizeSkillLevel,
  validateQueueScore,
} from '@/lib/queue-engine'

/**
 * Computes transparent, dynamic leaderboard rankings:
 * 1. Wins (descending)
 * 2. Win Rate % (descending)
 * 3. Point Difference (descending)
 * 4. Points For (descending)
 */
function computeDynamicLeaderboard(
  queuePlayers: AIQueuePlayer[],
  playerStats: any[],
  history: OpponentHistoryRecord[],
  levelFilter?: QueueSkillLevel | 'ALL'
): LeaderboardPlayer[] {
  return computeQueueLeaderboard(queuePlayers, playerStats, history, levelFilter)
}

function getHistoricalEncounterScore(
  pairA: QueuePair,
  pairB: QueuePair,
  history: OpponentHistoryRecord[]
) {
  return engineGetHistoricalEncounterScore(pairA, pairB, history)
}

function resolveSettings(raw?: any): QueueSettings {
  return {
    pairingMode: raw?.pairingMode === 'fixed' ? 'fixed' : 'mix',
    courtCount: Math.max(1, Math.min(8, Number(raw?.courtCount) || DEFAULT_QUEUE_SETTINGS.courtCount)),
    pointsToWin: Math.max(1, Math.min(50, Number(raw?.pointsToWin) || DEFAULT_QUEUE_SETTINGS.pointsToWin)),
    winByTwo: raw?.winByTwo !== undefined ? Boolean(raw.winByTwo) : DEFAULT_QUEUE_SETTINGS.winByTwo,
    balanceByLevel: raw?.balanceByLevel !== undefined ? Boolean(raw.balanceByLevel) : DEFAULT_QUEUE_SETTINGS.balanceByLevel,
  }
}

function norm(s?: string | null): string {
  return (s || '').trim().toLowerCase()
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const levelParam = searchParams.get('level') as QueueSkillLevel | 'ALL' | null
    const state = await getPickleballStateDocument()
    const queuePlayers: AIQueuePlayer[] = state.aiQueuePlayers || []
    const queuePairs: QueuePair[] = state.queuePairs || []
    const queueMatchups: QueueMatchup[] = state.queueMatchups || []
    const opponentHistory: OpponentHistoryRecord[] = state.opponentHistory || []
    const playerStats = state.playerStats || []
    const queueSettings = resolveSettings(state.queueSettings)

    const leaderboard = computeDynamicLeaderboard(
      queuePlayers,
      playerStats,
      opponentHistory,
      levelParam || 'ALL'
    )

    const suggestedMatch = buildSuggestedNextMatch(
      queuePlayers,
      queuePairs,
      queueMatchups,
      opponentHistory,
      queueSettings
    )

    return NextResponse.json({
      queuePlayers,
      queuePairs,
      queueMatchups,
      opponentHistory,
      queueSettings,
      leaderboard,
      suggestedMatch,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to fetch queue data' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession()
    if (!session || !hasPickleballStaffAccess(session)) {
      return NextResponse.json(
        { error: 'Unauthorized. Owner or administrator access required for queue management operations.' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { action } = body

    if (!action) {
      return NextResponse.json({ error: 'Action is required' }, { status: 400 })
    }

    const state = await getPickleballStateDocument()
    const queuePlayers: AIQueuePlayer[] = state.aiQueuePlayers || []
    const queuePairs: QueuePair[] = state.queuePairs || []
    const queueMatchups: QueueMatchup[] = state.queueMatchups || []
    const opponentHistory: OpponentHistoryRecord[] = state.opponentHistory || []
    const queueSettings = resolveSettings(state.queueSettings)

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: RESET QUEUE (Owner / Admin)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'reset_queue') {
      state.aiQueuePlayers = []
      state.queuePairs = []
      state.queueMatchups = []
      await savePickleballStateDocument(state)
      return NextResponse.json({
        success: true,
        message: 'Active queue roster, teams, and court matches reset successfully.',
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: UPDATE SESSION SETTINGS (Mode, Courts, Scoring Rules, Level Balance)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'update_settings') {
      const nextSettings = resolveSettings({ ...queueSettings, ...(body.settings || {}) })
      state.queueSettings = nextSettings
      await savePickleballStateDocument(state)
      return NextResponse.json({
        success: true,
        queueSettings: nextSettings,
        message: `Queue settings updated (${nextSettings.pairingMode === 'fixed' ? 'Fixed Pairing' : 'Mix Pairing'}, ${nextSettings.courtCount} courts, play to ${nextSettings.pointsToWin}).`,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: ADD PLAYER (Simple: Name + Skill Level)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'add_player') {
      const cleanName = (body.name || '').trim()
      if (!cleanName) {
        return NextResponse.json({ error: 'Player name is required.' }, { status: 400 })
      }
      const dup = queuePlayers.find((p) => norm(p.name) === norm(cleanName))
      if (dup) {
        return NextResponse.json({ error: `Player "${cleanName}" is already in the queue.` }, { status: 400 })
      }

      const skillLevel = normalizeSkillLevel(body.skillLevel)
      const newPlayer: AIQueuePlayer = {
        id: `qp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: cleanName,
        sport: 'Pickleball',
        skillLevel,
        wins: 0,
        losses: 0,
        pointsFor: 0,
        pointsAgainst: 0,
        points: 0,
        gamesPlayed: 0,
        waitTimeMinutes: 0,
        sitOutCount: 0,
        fixedPartner: body.fixedPartner ? String(body.fixedPartner).trim() : undefined,
        status: 'waiting',
      }

      state.aiQueuePlayers = [...queuePlayers, newPlayer]
      await savePickleballStateDocument(state)

      return NextResponse.json({
        success: true,
        player: newPlayer,
        queuePlayers: state.aiQueuePlayers,
        leaderboard: computeDynamicLeaderboard(state.aiQueuePlayers, state.playerStats || [], opponentHistory),
        message: `${cleanName} (${skillLevel}) joined the queue.`,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: UPDATE PLAYER (Edit Name, Level, Fixed Partner, Status)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'update_player') {
      const { playerId } = body
      if (!playerId) {
        return NextResponse.json({ error: 'Player ID is required.' }, { status: 400 })
      }
      const existing = queuePlayers.find((p) => p.id === playerId)
      if (!existing) {
        return NextResponse.json({ error: 'Player not found.' }, { status: 404 })
      }

      const nextName = body.name !== undefined ? String(body.name).trim() : existing.name
      if (!nextName) {
        return NextResponse.json({ error: 'Player name cannot be empty.' }, { status: 400 })
      }
      if (
        norm(nextName) !== norm(existing.name) &&
        queuePlayers.some((p) => p.id !== playerId && norm(p.name) === norm(nextName))
      ) {
        return NextResponse.json({ error: `Another player named "${nextName}" already exists.` }, { status: 400 })
      }

      const nextLevel = body.skillLevel !== undefined ? normalizeSkillLevel(body.skillLevel) : existing.skillLevel
      const nextStatus =
        body.status === 'resting' || body.status === 'waiting' || body.status === 'playing'
          ? body.status
          : existing.status

      const oldName = existing.name
      state.aiQueuePlayers = queuePlayers.map((p) =>
        p.id === playerId
          ? {
              ...p,
              name: nextName,
              skillLevel: nextLevel,
              status: nextStatus,
              fixedPartner:
                body.fixedPartner !== undefined ? body.fixedPartner || undefined : p.fixedPartner,
            }
          : norm(p.fixedPartner) === norm(oldName)
          ? { ...p, fixedPartner: nextName }
          : p
      )

      if (norm(oldName) !== norm(nextName)) {
        state.queuePairs = queuePairs.map((pair) => ({
          ...pair,
          player1: norm(pair.player1) === norm(oldName) ? nextName : pair.player1,
          player2: norm(pair.player2) === norm(oldName) ? nextName : pair.player2,
        }))
        state.queueMatchups = queueMatchups.map((m) => ({
          ...m,
          pairA: {
            ...m.pairA,
            player1: norm(m.pairA.player1) === norm(oldName) ? nextName : m.pairA.player1,
            player2: norm(m.pairA.player2) === norm(oldName) ? nextName : m.pairA.player2,
          },
          pairB: {
            ...m.pairB,
            player1: norm(m.pairB.player1) === norm(oldName) ? nextName : m.pairB.player1,
            player2: norm(m.pairB.player2) === norm(oldName) ? nextName : m.pairB.player2,
          },
        }))
      }

      await savePickleballStateDocument(state)
      return NextResponse.json({
        success: true,
        queuePlayers: state.aiQueuePlayers,
        queuePairs: state.queuePairs,
        queueMatchups: state.queueMatchups,
        leaderboard: computeDynamicLeaderboard(state.aiQueuePlayers, state.playerStats || [], opponentHistory),
        message: `Updated ${nextName}.`,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: TOGGLE PLAYER STATUS (Active <-> Resting)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'toggle_player_status') {
      const { playerId, status } = body
      if (!playerId) {
        return NextResponse.json({ error: 'Player ID is required.' }, { status: 400 })
      }
      const existing = queuePlayers.find((p) => p.id === playerId)
      if (!existing) {
        return NextResponse.json({ error: 'Player not found.' }, { status: 404 })
      }
      const nextStatus: AIQueuePlayer['status'] =
        status === 'resting' || status === 'waiting'
          ? status
          : existing.status === 'resting'
          ? 'waiting'
          : 'resting'

      state.aiQueuePlayers = queuePlayers.map((p) =>
        p.id === playerId ? { ...p, status: nextStatus } : p
      )
      await savePickleballStateDocument(state)
      return NextResponse.json({
        success: true,
        queuePlayers: state.aiQueuePlayers,
        message: `${existing.name} is now ${nextStatus === 'resting' ? 'Resting' : 'Active'}.`,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: REMOVE PLAYER
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'remove_player') {
      const { playerId } = body
      if (!playerId) {
        return NextResponse.json({ error: 'Player ID is required.' }, { status: 400 })
      }
      const target = queuePlayers.find((p) => p.id === playerId)
      if (!target) {
        return NextResponse.json({ error: 'Player not found.' }, { status: 404 })
      }

      state.aiQueuePlayers = queuePlayers.filter((p) => p.id !== playerId)
      state.queuePairs = queuePairs.filter(
        (pair) => norm(pair.player1) !== norm(target.name) && norm(pair.player2) !== norm(target.name)
      )
      await savePickleballStateDocument(state)

      return NextResponse.json({
        success: true,
        queuePlayers: state.aiQueuePlayers,
        queuePairs: state.queuePairs,
        leaderboard: computeDynamicLeaderboard(state.aiQueuePlayers, state.playerStats || [], opponentHistory),
        message: `Removed ${target.name} from the queue.`,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: SET FIXED PAIR (Manually lock Player A + Player B = Team)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'set_fixed_pair') {
      const { player1Name, player2Name } = body
      const p1Clean = String(player1Name || '').trim()
      const p2Clean = String(player2Name || '').trim()
      if (!p1Clean || !p2Clean || norm(p1Clean) === norm(p2Clean)) {
        return NextResponse.json({ error: 'Please select two distinct players to form a fixed team.' }, { status: 400 })
      }

      // Remove any existing pairs that include either player
      const remainingPairs = queuePairs.filter(
        (pair) =>
          norm(pair.player1) !== norm(p1Clean) &&
          norm(pair.player2) !== norm(p1Clean) &&
          norm(pair.player1) !== norm(p2Clean) &&
          norm(pair.player2) !== norm(p2Clean)
      )

      const maxNum = remainingPairs.reduce((acc, p) => Math.max(acc, p.pairNumber || 0), 0)
      const nextPair: QueuePair = {
        id: `pair-${Date.now()}-${maxNum + 1}`,
        pairNumber: maxNum + 1,
        player1: p1Clean,
        player2: p2Clean,
        status: 'active',
        court: getPickleballCourtName(maxNum % queueSettings.courtCount),
        createdAt: new Date().toISOString(),
      }

      state.queuePairs = [...remainingPairs, nextPair]
      state.aiQueuePlayers = queuePlayers.map((qp) => {
        if (norm(qp.name) === norm(p1Clean)) {
          return { ...qp, fixedPartner: p2Clean, partnerName: p2Clean, pairNumber: nextPair.pairNumber }
        }
        if (norm(qp.name) === norm(p2Clean)) {
          return { ...qp, fixedPartner: p1Clean, partnerName: p1Clean, pairNumber: nextPair.pairNumber }
        }
        return qp
      })

      await savePickleballStateDocument(state)
      return NextResponse.json({
        success: true,
        pairs: state.queuePairs,
        queuePlayers: state.aiQueuePlayers,
        message: `Locked fixed team: ${p1Clean} & ${p2Clean}.`,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: SHUFFLE PAIRS (Works in both Fixed Mode re-pair & Mix Mode)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'shuffle_pairs') {
      const selectedPlayerIds: string[] = body.playerIds || []
      let eligiblePlayers = queuePlayers.filter((p) => p.status !== 'resting' && p.status !== 'playing' && p.status !== 'in-match')

      if (selectedPlayerIds.length > 0) {
        eligiblePlayers = queuePlayers.filter((p) => selectedPlayerIds.includes(p.id) && p.status !== 'resting')
      }

      if (eligiblePlayers.length < 2) {
        return NextResponse.json(
          { error: 'At least 2 active players are required to form pairs.' },
          { status: 400 }
        )
      }

      const { pairs: generatedPairs, waitingPlayer } = generatePairsFromPlayers(
        eligiblePlayers,
        opponentHistory,
        {
          balanceByLevel: queueSettings.balanceByLevel,
          respectFixedPartners: body.respectFixedPartners === true,
          courtCount: queueSettings.courtCount,
        }
      )

      if (body.autoSave !== false) {
        state.queuePairs = generatedPairs
        state.aiQueuePlayers = queuePlayers.map((qp) => {
          const found = generatedPairs.find(
            (p) => norm(p.player1) === norm(qp.name) || norm(p.player2) === norm(qp.name)
          )
          if (found) {
            const partner = norm(found.player1) === norm(qp.name) ? found.player2 : found.player1
            return {
              ...qp,
              pairNumber: found.pairNumber,
              partnerName: partner,
              ...(queueSettings.pairingMode === 'fixed' ? { fixedPartner: partner } : {}),
            }
          }
          return { ...qp, pairNumber: undefined, partnerName: undefined }
        })
        await savePickleballStateDocument(state)
      }

      return NextResponse.json({
        success: true,
        pairs: generatedPairs,
        queuePlayers: state.aiQueuePlayers,
        waitingPlayer: waitingPlayer ? waitingPlayer.name : null,
        message: `Shuffled ${generatedPairs.length} partner teams${waitingPlayer ? ` (${waitingPlayer.name} on standby)` : ''}.`,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: SAVE PAIRS (Requires Auth)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'save_pairs') {
      const pairs: QueuePair[] = body.pairs || []
      const waitingPlayerName: string | undefined = body.waitingPlayer

      if (!Array.isArray(pairs) || pairs.length === 0) {
        return NextResponse.json({ error: 'No pairs provided to save' }, { status: 400 })
      }

      // Validate: no player assigned to multiple pairs
      const assignedNames = new Set<string>()
      for (const p of pairs) {
        if (assignedNames.has(p.player1)) {
          return NextResponse.json(
            { error: `Player "${p.player1}" is assigned to multiple pairs.` },
            { status: 400 }
          )
        }
        assignedNames.add(p.player1)

        if (assignedNames.has(p.player2)) {
          return NextResponse.json(
            { error: `Player "${p.player2}" is assigned to multiple pairs.` },
            { status: 400 }
          )
        }
        assignedNames.add(p.player2)
      }

      state.queuePairs = pairs

      state.aiQueuePlayers = (state.aiQueuePlayers || []).map((qp: AIQueuePlayer) => {
        const foundPair = pairs.find(
          (p) => norm(p.player1) === norm(qp.name) || norm(p.player2) === norm(qp.name)
        )
        if (foundPair) {
          const partner = norm(foundPair.player1) === norm(qp.name) ? foundPair.player2 : foundPair.player1
          return {
            ...qp,
            pairNumber: foundPair.pairNumber,
            partnerName: partner,
            status: qp.status === 'resting' ? 'resting' : ('waiting' as const),
          }
        }
        if (waitingPlayerName && norm(qp.name) === norm(waitingPlayerName)) {
          return {
            ...qp,
            pairNumber: undefined,
            partnerName: undefined,
            status: qp.status === 'resting' ? 'resting' : ('waiting' as const),
          }
        }
        return qp
      })

      await savePickleballStateDocument(state)

      return NextResponse.json({
        success: true,
        pairs,
        message: `Successfully saved ${pairs.length} pairs.`,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: SHUFFLE OPPONENTS (Historical Avoidance Matchmaking - Both Modes)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'shuffle_opponents') {
      const activePairs: QueuePair[] = body.pairs || state.queuePairs || []

      if (activePairs.length < 2) {
        return NextResponse.json(
          { error: 'At least 2 teams are required to shuffle opponents. Shuffle Partners or pair teams first.' },
          { status: 400 }
        )
      }

      // Compute historical encounter avoidance (respecting minEncounterCount & oldestEncounterTime)
      const findBestMatchups = () => {
        const remainingPairs = [...activePairs]
        const matchups: QueueMatchup[] = []
        let matchNumber =
          queueMatchups.reduce((acc, m) => Math.max(acc, m.matchNumber || 0), 0) + 1

        // Check if we can use fairness-aware matchmaking via engine first
        const courts = getPickleballCourtNames(queueSettings.courtCount)
        const today = new Date().toISOString().split('T')[0]

        while (remainingPairs.length >= 2) {
          const pair1 = remainingPairs.shift()!
          let bestOpponentIdx = 0
          let minEncounterCount = Infinity
          let oldestEncounterTime = Infinity

          for (let i = 0; i < remainingPairs.length; i++) {
            const candidate = remainingPairs[i]
            const { count, lastTimestamp } = getHistoricalEncounterScore(pair1, candidate, opponentHistory)
            if (count < minEncounterCount) {
              minEncounterCount = count
              oldestEncounterTime = lastTimestamp
              bestOpponentIdx = i
            } else if (count === minEncounterCount && lastTimestamp < oldestEncounterTime) {
              oldestEncounterTime = lastTimestamp
              bestOpponentIdx = i
            }
          }

          const [pair2] = remainingPairs.splice(bestOpponentIdx, 1)
          matchups.push({
            id: `qm-${Date.now()}-${matchNumber}`,
            matchNumber,
            court: courts[(matchups.length) % courts.length],
            date: today,
            time: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
            pairingMode: queueSettings.pairingMode,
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
        return { matchups, byePair: remainingPairs[0] || null }
      }

      const engineResult = generateMatchupsFromPairs(activePairs, queuePlayers, opponentHistory, {
        courtCount: queueSettings.courtCount,
        pairingMode: queueSettings.pairingMode,
        balanceByLevel: queueSettings.balanceByLevel,
        startMatchNumber: queueMatchups.reduce((acc, m) => Math.max(acc, m.matchNumber || 0), 0) + 1,
      })
      const result = engineResult.matchups.length > 0 ? engineResult : findBestMatchups()

      if (body.autoSave !== false) {
        const preserved = queueMatchups.filter((m) => m.status === 'ongoing' || m.status === 'completed')
        state.queueMatchups = [...preserved, ...result.matchups]
        await savePickleballStateDocument(state)
      }

      return NextResponse.json({
        success: true,
        matchups: result.matchups,
        allMatchups: state.queueMatchups,
        byePair: result.byePair
          ? `Team #${result.byePair.pairNumber} (${result.byePair.player1} & ${result.byePair.player2})`
          : null,
        message: `Shuffled opponents into ${result.matchups.length} Up Next matchup(s).`,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: SHUFFLE ALL (Mix Partners + Opponents into Queue & Courts)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'shuffle_all') {
      const busyNames = new Set<string>()
      queueMatchups
        .filter((m) => m.status === 'ongoing')
        .forEach((m) => {
          busyNames.add(norm(m.pairA.player1))
          busyNames.add(norm(m.pairA.player2))
          busyNames.add(norm(m.pairB.player1))
          busyNames.add(norm(m.pairB.player2))
        })

      const eligible = queuePlayers.filter(
        (p) => p.status !== 'resting' && !busyNames.has(norm(p.name))
      )
      if (eligible.length < 4) {
        return NextResponse.json(
          { error: 'At least 4 available active players are required to shuffle a match.' },
          { status: 400 }
        )
      }

      const nextNum = queueMatchups.reduce((acc, m) => Math.max(acc, m.matchNumber || 0), 0) + 1
      const { pairs, matchups, waitingPlayers } = generateMixRound(eligible, opponentHistory, {
        courtCount: queueSettings.courtCount,
        balanceByLevel: queueSettings.balanceByLevel,
        startMatchNumber: nextNum,
      })

      const preserved = queueMatchups.filter((m) => m.status === 'ongoing' || m.status === 'completed')
      state.queuePairs = pairs
      state.queueMatchups = [...preserved, ...matchups]
      state.aiQueuePlayers = queuePlayers.map((qp) => {
        const found = pairs.find((p) => norm(p.player1) === norm(qp.name) || norm(p.player2) === norm(qp.name))
        if (found) {
          const partner = norm(found.player1) === norm(qp.name) ? found.player2 : found.player1
          return { ...qp, pairNumber: found.pairNumber, partnerName: partner }
        }
        return qp
      })

      await savePickleballStateDocument(state)

      return NextResponse.json({
        success: true,
        pairs,
        matchups: state.queueMatchups,
        queuePlayers: state.aiQueuePlayers,
        waitingCount: waitingPlayers.length,
        message: `Shuffled ${matchups.length} fresh balanced matchup(s) into Up Next!`,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: GENERATE NEXT MATCH (One Big Button: Fills Open Court(s) or Queues Next)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'generate_next_match') {
      const targetCourtInput: string | undefined = body.court
      const customMatch: QueueMatchup | undefined = body.match

      // Find open courts (Before, Patience, Power... that don't have an 'ongoing' match)
      const allCourtNames = getPickleballCourtNames(queueSettings.courtCount)
      const ongoingMatches = queueMatchups.filter((m) => m.status === 'ongoing')
      const isCourtBusy = (courtName: string) => ongoingMatches.some((m) => isSamePickleballCourt(m.court, courtName))
      const openCourts = allCourtNames.filter((c) => !isCourtBusy(c))

      const selectedCourt = targetCourtInput || openCourts[0] || allCourtNames[0]
      const putDirectlyOnCourt = !isCourtBusy(selectedCourt)

      let updatedMatchups = [...queueMatchups]
      let activatedMatch: QueueMatchup | null = null

      if (customMatch) {
        const idx = updatedMatchups.findIndex((m) => m.id === customMatch.id)
        const nextMatch: QueueMatchup = {
          ...customMatch,
          court: selectedCourt,
          status: putDirectlyOnCourt ? 'ongoing' : 'ready',
        }
        if (idx >= 0) {
          updatedMatchups[idx] = nextMatch
        } else {
          updatedMatchups.push(nextMatch)
        }
        activatedMatch = nextMatch
      } else {
        // 1. Check if there is an existing 'ready'/'waiting' match in Up Next whose players aren't busy on court
        const busyPlayers = new Set<string>()
        updatedMatchups
          .filter((m) => m.status === 'ongoing')
          .forEach((m) => {
            busyPlayers.add(norm(m.pairA.player1))
            busyPlayers.add(norm(m.pairA.player2))
            busyPlayers.add(norm(m.pairB.player1))
            busyPlayers.add(norm(m.pairB.player2))
          })

        const readyIdx = updatedMatchups.findIndex((m) => {
          if (m.status !== 'ready' && m.status !== 'waiting') return false
          const pNames = [m.pairA.player1, m.pairA.player2, m.pairB.player1, m.pairB.player2].map(norm)
          const anyoneBusy = pNames.some((n) => busyPlayers.has(n))
          const anyoneResting = pNames.some((n) => {
            const pObj = queuePlayers.find((qp) => norm(qp.name) === n)
            return !pObj || pObj.status === 'resting'
          })
          return !anyoneBusy && !anyoneResting
        })

        if (readyIdx >= 0 && putDirectlyOnCourt) {
          activatedMatch = {
            ...updatedMatchups[readyIdx],
            court: selectedCourt,
            status: 'ongoing',
          }
          updatedMatchups[readyIdx] = activatedMatch
        } else {
          // 2. Auto-generate next fair match using current Pairing Mode & Fairness Priority
          const nextMatch = buildSuggestedNextMatch(
            queuePlayers,
            queuePairs,
            updatedMatchups,
            opponentHistory,
            queueSettings,
            selectedCourt
          )
          if (!nextMatch) {
            return NextResponse.json(
              {
                error:
                  queueSettings.pairingMode === 'fixed'
                    ? 'Need at least 2 available active Fixed Teams (4 active players paired up) to start the next match.'
                    : 'Need at least 4 available active players waiting in the queue to generate the next match.',
              },
              { status: 400 }
            )
          }
          activatedMatch = {
            ...nextMatch,
            court: selectedCourt,
            status: putDirectlyOnCourt ? 'ongoing' : 'ready',
          }
          updatedMatchups.push(activatedMatch)
        }
      }

      // Update player statuses ('playing' for players in ongoing matches, 'waiting' for others unless 'resting')
      const ongoingPlayerNames = new Set<string>()
      updatedMatchups
        .filter((m) => m.status === 'ongoing')
        .forEach((m) => {
          ongoingPlayerNames.add(norm(m.pairA.player1))
          ongoingPlayerNames.add(norm(m.pairA.player2))
          ongoingPlayerNames.add(norm(m.pairB.player1))
          ongoingPlayerNames.add(norm(m.pairB.player2))
        })

      state.queueMatchups = updatedMatchups
      state.aiQueuePlayers = queuePlayers.map((qp) => {
        if (qp.status === 'resting') return qp
        return {
          ...qp,
          status: ongoingPlayerNames.has(norm(qp.name)) ? ('playing' as const) : ('waiting' as const),
        }
      })

      await savePickleballStateDocument(state)

      const suggestedMatch = buildSuggestedNextMatch(
        state.aiQueuePlayers,
        state.queuePairs || [],
        state.queueMatchups,
        opponentHistory,
        queueSettings
      )

      return NextResponse.json({
        success: true,
        match: activatedMatch,
        matchups: state.queueMatchups,
        queuePlayers: state.aiQueuePlayers,
        suggestedMatch,
        message: putDirectlyOnCourt
          ? `Match #${activatedMatch.matchNumber} started on ${selectedCourt}!`
          : `Match #${activatedMatch.matchNumber} queued in Up Next.`,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: SAVE MATCHUPS (Requires Auth)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'save_matchups') {
      const matchups: QueueMatchup[] = body.matchups || []
      if (!Array.isArray(matchups) || matchups.length === 0) {
        return NextResponse.json({ error: 'No matchups provided to save' }, { status: 400 })
      }

      state.queueMatchups = matchups
      await savePickleballStateDocument(state)

      return NextResponse.json({
        success: true,
        matchups,
        message: `Successfully saved ${matchups.length} matchups.`,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: COMPLETE MATCH OR EDIT SCORE LATER (Requires Auth)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'complete_match' || action === 'edit_match_score') {
      const { matchId, scoreA, scoreB, winnerName } = body

      if (!matchId) {
        return NextResponse.json({ error: 'Match ID is required' }, { status: 400 })
      }

      const numScoreA = typeof scoreA === 'number' ? scoreA : parseInt(String(scoreA), 10)
      const numScoreB = typeof scoreB === 'number' ? scoreB : parseInt(String(scoreB), 10)

      const scoreCheck = validateQueueScore(numScoreA, numScoreB, queueSettings)
      if (!scoreCheck.valid) {
        return NextResponse.json({ error: scoreCheck.error || 'Invalid match scores' }, { status: 400 })
      }

      const currentMatchups: QueueMatchup[] = [...queueMatchups]
      let targetIdx = currentMatchups.findIndex((m) => m.id === matchId)

      if (targetIdx === -1 && body.matchNumber) {
        targetIdx = currentMatchups.findIndex((m) => m.matchNumber === body.matchNumber)
      }

      if (targetIdx === -1 && body.match) {
        currentMatchups.push(body.match)
        targetIdx = currentMatchups.length - 1
      }

      if (targetIdx === -1) {
        return NextResponse.json({ error: 'Matchup not found' }, { status: 404 })
      }

      const targetMatch = currentMatchups[targetIdx]
      const wasAlreadyCompleted = targetMatch.status === 'completed'
      const oldScoreA = targetMatch.team1Score || 0
      const oldScoreB = targetMatch.team2Score || 0
      const oldTeamAWon = oldScoreA > oldScoreB

      const teamAPlayers = [targetMatch.pairA.player1, targetMatch.pairA.player2]
      const teamBPlayers = [targetMatch.pairB.player1, targetMatch.pairB.player2]

      const teamAWon = numScoreA > numScoreB
      const officialWinner =
        winnerName ||
        (teamAWon
          ? `${targetMatch.pairA.player1} & ${targetMatch.pairA.player2}`
          : `${targetMatch.pairB.player1} & ${targetMatch.pairB.player2}`)

      const completedMatch: QueueMatchup = {
        ...targetMatch,
        team1Score: numScoreA,
        team2Score: numScoreB,
        winnerName: officialWinner,
        status: 'completed',
        completedAt: targetMatch.completedAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      currentMatchups[targetIdx] = completedMatch
      state.queueMatchups = currentMatchups

      // Update or append Opponent History record cleanly
      const existingHistIdx = opponentHistory.findIndex(
        (h) =>
          h.matchNumber === targetMatch.matchNumber &&
          h.teamAPlayers.map(norm).join('|') === teamAPlayers.map(norm).join('|') &&
          h.teamBPlayers.map(norm).join('|') === teamBPlayers.map(norm).join('|')
      )

      const historyRecord: OpponentHistoryRecord = {
        id: existingHistIdx >= 0 ? opponentHistory[existingHistIdx].id : `hist-${Date.now()}-${targetMatch.matchNumber}`,
        matchNumber: targetMatch.matchNumber,
        court: targetMatch.court,
        date: targetMatch.date,
        time: targetMatch.time,
        pairANumber: targetMatch.pairA.pairNumber,
        pairBNumber: targetMatch.pairB.pairNumber,
        teamAPlayers,
        teamBPlayers,
        scoreA: numScoreA,
        scoreB: numScoreB,
        winner: officialWinner,
        completedAt: existingHistIdx >= 0 ? opponentHistory[existingHistIdx].completedAt : new Date().toISOString(),
      }

      if (existingHistIdx >= 0) {
        const nextHistory = [...opponentHistory]
        nextHistory[existingHistIdx] = historyRecord
        state.opponentHistory = nextHistory
      } else {
        state.opponentHistory = [historyRecord, ...opponentHistory]
      }

      // Track players still playing on OTHER ongoing courts so they remain 'playing'
      const stillPlayingOnOtherCourt = new Set<string>()
      currentMatchups
        .filter((m, idx) => idx !== targetIdx && m.status === 'ongoing')
        .forEach((m) => {
          stillPlayingOnOtherCourt.add(norm(m.pairA.player1))
          stillPlayingOnOtherCourt.add(norm(m.pairA.player2))
          stillPlayingOnOtherCourt.add(norm(m.pairB.player1))
          stillPlayingOnOtherCourt.add(norm(m.pairB.player2))
        })

      // Update wins, losses, pointsFor, pointsAgainst, gamesPlayed, and points (+12W / +4L)
      const winningPlayers = teamAWon ? teamAPlayers : teamBPlayers
      const losingPlayers = teamAWon ? teamBPlayers : teamAPlayers

      state.aiQueuePlayers = (state.aiQueuePlayers || []).map((qp: AIQueuePlayer) => {
        const qNorm = norm(qp.name)
        const inTeamA = teamAPlayers.some((p) => norm(p) === qNorm)
        const inTeamB = teamBPlayers.some((p) => norm(p) === qNorm)

        if (!inTeamA && !inTeamB) return qp

        let nextWins = qp.wins || 0
        let nextLosses = qp.losses || 0
        let nextGames = qp.gamesPlayed || 0
        let nextPF = qp.pointsFor || 0
        let nextPA = qp.pointsAgainst || 0
        let nextPoints = qp.points || 0

        // Rollback old contribution if editing an already-completed match
        if (wasAlreadyCompleted) {
          const oldWon = (inTeamA && oldTeamAWon) || (inTeamB && !oldTeamAWon)
          if (oldWon) {
            nextWins = Math.max(0, nextWins - 1)
            nextPoints = Math.max(0, nextPoints - 12)
          } else {
            nextLosses = Math.max(0, nextLosses - 1)
            nextPoints = Math.max(0, nextPoints - 4)
          }
          nextPF = Math.max(0, nextPF - (inTeamA ? oldScoreA : oldScoreB))
          nextPA = Math.max(0, nextPA - (inTeamA ? oldScoreB : oldScoreA))
        } else {
          nextGames = nextGames + 1
        }

        const nextStatus: AIQueuePlayer['status'] =
          qp.status === 'resting'
            ? 'resting'
            : stillPlayingOnOtherCourt.has(qNorm)
            ? 'playing'
            : 'waiting'

        nextPF += inTeamA ? numScoreA : numScoreB
        nextPA += inTeamA ? numScoreB : numScoreA

        if (winningPlayers.some((w) => norm(w) === qNorm)) {
          return {
            ...qp,
            wins: nextWins + 1,
            losses: nextLosses,
            gamesPlayed: Math.max(nextGames, nextWins + 1 + nextLosses),
            pointsFor: nextPF,
            pointsAgainst: nextPA,
            points: (qp.points || 0) + 12 - (wasAlreadyCompleted ? ((inTeamA && oldTeamAWon) || (inTeamB && !oldTeamAWon) ? 12 : 4) : 0),
            status: nextStatus,
          }
        }
        if (losingPlayers.some((l) => norm(l) === qNorm)) {
          return {
            ...qp,
            wins: nextWins,
            losses: nextLosses + 1,
            gamesPlayed: Math.max(nextGames, nextWins + nextLosses + 1),
            pointsFor: nextPF,
            pointsAgainst: nextPA,
            points: (qp.points || 0) + 4 - (wasAlreadyCompleted ? ((inTeamA && oldTeamAWon) || (inTeamB && !oldTeamAWon) ? 12 : 4) : 0),
            status: nextStatus,
          }
        }
        return qp
      })

      await savePickleballStateDocument(state)

      const updatedLeaderboard = computeDynamicLeaderboard(
        state.aiQueuePlayers,
        state.playerStats || [],
        state.opponentHistory
      )

      const suggestedMatch = buildSuggestedNextMatch(
        state.aiQueuePlayers,
        state.queuePairs || [],
        state.queueMatchups,
        state.opponentHistory,
        queueSettings,
        targetMatch.court
      )

      return NextResponse.json({
        success: true,
        match: completedMatch,
        queuePlayers: state.aiQueuePlayers,
        queueMatchups: state.queueMatchups,
        opponentHistory: state.opponentHistory,
        leaderboard: updatedLeaderboard,
        suggestedMatch,
        message: wasAlreadyCompleted
          ? `Match #${targetMatch.matchNumber} score updated to ${numScoreA} - ${numScoreB}.`
          : `Match #${targetMatch.matchNumber} saved (${numScoreA} - ${numScoreB}).${suggestedMatch ? ` Suggested next match ready for ${targetMatch.court}!` : ''}`,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: UPDATE MATCH STATUS / SCHEDULE (Requires Auth)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'update_match') {
      const { matchId, court, time, date, status } = body
      if (!matchId) {
        return NextResponse.json({ error: 'Match ID is required' }, { status: 400 })
      }

      state.queueMatchups = (state.queueMatchups || []).map((m: QueueMatchup) => {
        if (m.id === matchId) {
          return {
            ...m,
            ...(court ? { court } : {}),
            ...(time ? { time } : {}),
            ...(date ? { date } : {}),
            ...(status ? { status } : {}),
          }
        }
        return m
      })

      const ongoingPlayerNames = new Set<string>()
      state.queueMatchups
        .filter((m: QueueMatchup) => m.status === 'ongoing')
        .forEach((m: QueueMatchup) => {
          ongoingPlayerNames.add(norm(m.pairA.player1))
          ongoingPlayerNames.add(norm(m.pairA.player2))
          ongoingPlayerNames.add(norm(m.pairB.player1))
          ongoingPlayerNames.add(norm(m.pairB.player2))
        })

      state.aiQueuePlayers = queuePlayers.map((qp) => {
        if (qp.status === 'resting') return qp
        return {
          ...qp,
          status: ongoingPlayerNames.has(norm(qp.name)) ? ('playing' as const) : ('waiting' as const),
        }
      })

      await savePickleballStateDocument(state)

      return NextResponse.json({
        success: true,
        queueMatchups: state.queueMatchups,
        queuePlayers: state.aiQueuePlayers,
        message: 'Match schedule/status updated successfully.',
      })
    }

    return NextResponse.json({ error: `Unknown action "${action}"` }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Queue operation failed' }, { status: 500 })
  }
}
