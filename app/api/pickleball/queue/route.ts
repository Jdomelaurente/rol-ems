import { NextResponse } from 'next/server'
import { getPickleballStateDocument, savePickleballStateDocument } from '@/lib/pickleball/service'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'
import { QueuePair, QueueMatchup, OpponentHistoryRecord, LeaderboardPlayer, AIQueuePlayer } from '@/lib/data'

/**
 * Computes transparent, dynamic leaderboard rankings according to rules:
 * 1. Total points (descending)
 * 2. Number of wins (descending)
 * 3. Win percentage (descending)
 * 4. Head-to-head tiebreaker from completed opponent history
 */
function computeDynamicLeaderboard(
  queuePlayers: AIQueuePlayer[],
  playerStats: any[],
  history: OpponentHistoryRecord[]
): LeaderboardPlayer[] {
  const map = new Map<string, { id: string; name: string; wins: number; losses: number; points: number; rating: number }>()

  // Ingest queue players
  queuePlayers.forEach((qp) => {
    if (!qp || !qp.name) return
    const key = qp.name.trim().toLowerCase()
    const existing = map.get(key)
    const pts = qp.points !== undefined ? qp.points : (qp.wins * 12 + qp.losses * 4)
    if (!existing) {
      map.set(key, {
        id: qp.id,
        name: qp.name.trim(),
        wins: qp.wins || 0,
        losses: qp.losses || 0,
        points: pts,
        rating: 3.5,
      })
    } else {
      existing.wins = Math.max(existing.wins, qp.wins || 0)
      existing.losses = Math.max(existing.losses, qp.losses || 0)
      existing.points = Math.max(existing.points, pts)
    }
  })

  // Ingest player stats
  playerStats.forEach((ps) => {
    if (!ps || !ps.name) return
    const key = ps.name.trim().toLowerCase()
    const existing = map.get(key)
    const pts = ps.points !== undefined ? ps.points : (ps.wins * 12 + ps.losses * 4)
    if (!existing) {
      map.set(key, {
        id: ps.id || `ply-${key.replace(/[^a-z0-9]/g, '-')}`,
        name: ps.name.trim(),
        wins: ps.wins || 0,
        losses: ps.losses || 0,
        points: pts,
        rating: ps.rating || 3.5,
      })
    } else {
      existing.wins = Math.max(existing.wins, ps.wins || 0)
      existing.losses = Math.max(existing.losses, ps.losses || 0)
      existing.points = Math.max(existing.points, pts)
      existing.rating = ps.rating || existing.rating
    }
  })

  // Head to head resolver helper
  const getHeadToHeadAdvantage = (nameA: string, nameB: string): number => {
    let aWinsOverB = 0
    let bWinsOverA = 0
    for (const h of history) {
      const aInTeamA = h.teamAPlayers.some((p) => p.toLowerCase().trim() === nameA.toLowerCase().trim())
      const aInTeamB = h.teamBPlayers.some((p) => p.toLowerCase().trim() === nameA.toLowerCase().trim())
      const bInTeamA = h.teamAPlayers.some((p) => p.toLowerCase().trim() === nameB.toLowerCase().trim())
      const bInTeamB = h.teamBPlayers.some((p) => p.toLowerCase().trim() === nameB.toLowerCase().trim())

      if ((aInTeamA && bInTeamB) || (aInTeamB && bInTeamA)) {
        const aWon = (aInTeamA && h.winner === 'teamA') || (aInTeamB && h.winner === 'teamB') || (h.winner && h.winner.includes(nameA))
        const bWon = (bInTeamA && h.winner === 'teamA') || (bInTeamB && h.winner === 'teamB') || (h.winner && h.winner.includes(nameB))
        if (aWon) aWinsOverB++
        else if (bWon) bWinsOverA++
      }
    }
    return aWinsOverB - bWinsOverA
  }

  const rawList: LeaderboardPlayer[] = Array.from(map.values()).map((p) => {
    const totalMatches = p.wins + p.losses
    const winRate = totalMatches > 0 ? Number(((p.wins / totalMatches) * 100).toFixed(1)) : 0
    return {
      rank: 0,
      id: p.id,
      name: p.name,
      matches: totalMatches,
      wins: p.wins,
      losses: p.losses,
      points: p.points,
      winRate,
      rating: p.rating,
    }
  })

  rawList.sort((a, b) => {
    // 1. Total points (descending)
    if (b.points !== a.points) return b.points - a.points
    // 2. Wins (descending)
    if (b.wins !== a.wins) return b.wins - a.wins
    // 3. Win percentage (descending)
    if (b.winRate !== a.winRate) return b.winRate - a.winRate
    // 4. Head-to-head tiebreaker
    const h2h = getHeadToHeadAdvantage(a.name, b.name)
    if (h2h !== 0) return -h2h // higher positive means A won more, so A comes first
    // Default alphabetical
    return a.name.localeCompare(b.name)
  })

  // Assign ranks from 1 to Top min(N, 100)
  return rawList.slice(0, 100).map((player, idx) => ({
    ...player,
    rank: idx + 1,
  }))
}

export async function GET() {
  try {
    const state = await getPickleballStateDocument()
    const queuePlayers: AIQueuePlayer[] = state.aiQueuePlayers || []
    const queuePairs: QueuePair[] = state.queuePairs || []
    const queueMatchups: QueueMatchup[] = state.queueMatchups || []
    const opponentHistory: OpponentHistoryRecord[] = state.opponentHistory || []
    const playerStats = state.playerStats || []

    const leaderboard = computeDynamicLeaderboard(queuePlayers, playerStats, opponentHistory)

    return NextResponse.json({
      queuePlayers,
      queuePairs,
      queueMatchups,
      opponentHistory,
      leaderboard,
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
    const opponentHistory: OpponentHistoryRecord[] = state.opponentHistory || []

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: RESET QUEUE (Owner / Admin)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'reset_queue') {
      state.aiQueuePlayers = []
      state.queuePairs = []
      await savePickleballStateDocument(state)
      return NextResponse.json({
        success: true,
        message: 'Active queue roster and pairs reset successfully.',
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: SHUFFLE PAIRS
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'shuffle_pairs') {
      const selectedPlayerIds: string[] = body.playerIds || []
      let eligiblePlayers = queuePlayers.filter((p) => p.status !== 'completed')

      if (selectedPlayerIds.length > 0) {
        eligiblePlayers = queuePlayers.filter((p) => selectedPlayerIds.includes(p.id))
      }

      if (eligiblePlayers.length < 2) {
        return NextResponse.json(
          { error: 'At least 2 players are required to generate pairs.' },
          { status: 400 }
        )
      }

      // Fisher-Yates random shuffle
      const shuffled = [...eligiblePlayers]
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
      }

      const generatedPairs: QueuePair[] = []
      let pairNum = 1
      let waitingPlayer: AIQueuePlayer | null = null

      for (let i = 0; i < shuffled.length; i += 2) {
        if (i + 1 < shuffled.length) {
          generatedPairs.push({
            id: `pair-${Date.now()}-${pairNum}`,
            pairNumber: pairNum,
            player1: shuffled[i].name,
            player2: shuffled[i + 1].name,
            status: 'active',
            court: `Court ${(pairNum % 3) + 1}`,
            createdAt: new Date().toISOString(),
          })
          pairNum++
        } else {
          // Odd player placed on waiting list
          waitingPlayer = shuffled[i]
        }
      }

      return NextResponse.json({
        success: true,
        pairs: generatedPairs,
        waitingPlayer: waitingPlayer ? waitingPlayer.name : null,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: SAVE PAIRS (Requires Auth)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'save_pairs') {
      const session = await getSession()
      if (!session || !hasPickleballStaffAccess(session)) {
        return NextResponse.json({ error: 'Unauthorized to save pairs' }, { status: 403 })
      }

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

      // Update aiQueuePlayers with pair assignments
      state.aiQueuePlayers = (state.aiQueuePlayers || []).map((qp: AIQueuePlayer) => {
        const foundPair = pairs.find(
          (p) => p.player1.toLowerCase().trim() === qp.name.toLowerCase().trim() ||
                 p.player2.toLowerCase().trim() === qp.name.toLowerCase().trim()
        )
        if (foundPair) {
          const partner = foundPair.player1.toLowerCase().trim() === qp.name.toLowerCase().trim()
            ? foundPair.player2
            : foundPair.player1
          return {
            ...qp,
            pairNumber: foundPair.pairNumber,
            partnerName: partner,
            status: 'waiting' as const,
          }
        }
        if (waitingPlayerName && qp.name.toLowerCase().trim() === waitingPlayerName.toLowerCase().trim()) {
          return {
            ...qp,
            pairNumber: undefined,
            partnerName: undefined,
            status: 'waiting' as const,
          }
        }
        return qp
      })

      await savePickleballStateDocument(state)

      return NextResponse.json({
        success: true,
        pairs,
        message: `Successfully saved ${pairs.length} pairs to Supabase.`,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: SHUFFLE OPPONENTS (Historical Avoidance Matchmaking)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'shuffle_opponents') {
      const activePairs: QueuePair[] = body.pairs || state.queuePairs || []

      if (activePairs.length < 2) {
        return NextResponse.json(
          { error: 'At least 2 pairs are required to generate matchups.' },
          { status: 400 }
        )
      }

      // Check historical encounters between pairs
      const getHistoricalEncounterScore = (pairA: QueuePair, pairB: QueuePair) => {
        let count = 0
        let lastTimestamp = 0

        const playersA = [pairA.player1.toLowerCase().trim(), pairA.player2.toLowerCase().trim()]
        const playersB = [pairB.player1.toLowerCase().trim(), pairB.player2.toLowerCase().trim()]

        for (const record of opponentHistory) {
          const teamAPlayers = record.teamAPlayers.map((p) => p.toLowerCase().trim())
          const teamBPlayers = record.teamBPlayers.map((p) => p.toLowerCase().trim())

          const aInTeamA = playersA.some((p) => teamAPlayers.includes(p))
          const aInTeamB = playersA.some((p) => teamBPlayers.includes(p))
          const bInTeamA = playersB.some((p) => teamAPlayers.includes(p))
          const bInTeamB = playersB.some((p) => teamBPlayers.includes(p))

          if ((aInTeamA && bInTeamB) || (aInTeamB && bInTeamA)) {
            count++
            const t = new Date(record.completedAt || record.date).getTime()
            if (t > lastTimestamp) lastTimestamp = t
          }
        }

        return { count, lastTimestamp }
      }

      // Greedy matchmaking minimizing encounter count and recency
      const remainingPairs = [...activePairs]
      // Shuffle first to ensure variation when all encounter scores are zero
      for (let i = remainingPairs.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[remainingPairs[i], remainingPairs[j]] = [remainingPairs[j], remainingPairs[i]]
      }

      const matchups: QueueMatchup[] = []
      let matchNumber = 1
      const courts = ['Court 1', 'Court 2', 'Court 3']
      const today = new Date().toISOString().split('T')[0]

      while (remainingPairs.length >= 2) {
        const pair1 = remainingPairs.shift()!

        // Find the best opponent for pair1 that minimizes repeat encounters
        let bestOpponentIdx = 0
        let minEncounterCount = Infinity
        let oldestEncounterTime = Infinity

        for (let i = 0; i < remainingPairs.length; i++) {
          const candidate = remainingPairs[i]
          const { count, lastTimestamp } = getHistoricalEncounterScore(pair1, candidate)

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
        const court = courts[(matchNumber - 1) % courts.length]
        const hour = 8 + Math.floor((matchNumber - 1) / courts.length)
        const timeStr = `${hour > 12 ? hour - 12 : hour}:00 ${hour >= 12 ? 'PM' : 'AM'}`

        matchups.push({
          id: `qm-${Date.now()}-${matchNumber}`,
          matchNumber,
          court,
          date: today,
          time: timeStr,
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

      const byePair = remainingPairs.length > 0 ? remainingPairs[0] : null

      return NextResponse.json({
        success: true,
        matchups,
        byePair: byePair ? `Pair #${byePair.pairNumber} (${byePair.player1} & ${byePair.player2})` : null,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: SAVE MATCHUPS (Requires Auth)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'save_matchups') {
      const session = await getSession()
      if (!session || !hasPickleballStaffAccess(session)) {
        return NextResponse.json({ error: 'Unauthorized to save matchups' }, { status: 403 })
      }

      const matchups: QueueMatchup[] = body.matchups || []
      if (!Array.isArray(matchups) || matchups.length === 0) {
        return NextResponse.json({ error: 'No matchups provided to save' }, { status: 400 })
      }

      state.queueMatchups = matchups
      await savePickleballStateDocument(state)

      return NextResponse.json({
        success: true,
        matchups,
        message: `Successfully saved ${matchups.length} matchups to database.`,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: COMPLETE MATCH & RECORD SCORES (Requires Auth)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'complete_match') {
      const session = await getSession()
      if (!session || !hasPickleballStaffAccess(session)) {
        return NextResponse.json({ error: 'Unauthorized to complete match' }, { status: 403 })
      }

      const { matchId, scoreA, scoreB, winnerName } = body

      if (!matchId) {
        return NextResponse.json({ error: 'Match ID is required' }, { status: 400 })
      }

      const numScoreA = typeof scoreA === 'number' ? scoreA : parseInt(String(scoreA), 10)
      const numScoreB = typeof scoreB === 'number' ? scoreB : parseInt(String(scoreB), 10)

      if (isNaN(numScoreA) || isNaN(numScoreB) || numScoreA === numScoreB || numScoreA < 0 || numScoreB < 0) {
        return NextResponse.json({ error: 'Scores must be distinct valid non-negative numbers' }, { status: 400 })
      }

      const currentMatchups: QueueMatchup[] = state.queueMatchups || []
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
      const teamAPlayers = [targetMatch.pairA.player1, targetMatch.pairA.player2]
      const teamBPlayers = [targetMatch.pairB.player1, targetMatch.pairB.player2]

      const teamAWon = numScoreA > numScoreB
      const officialWinner = winnerName || (teamAWon ? `Pair #${targetMatch.pairA.pairNumber}` : `Pair #${targetMatch.pairB.pairNumber}`)

      // Update match
      const completedMatch: QueueMatchup = {
        ...targetMatch,
        team1Score: numScoreA,
        team2Score: numScoreB,
        winnerName: officialWinner,
        status: 'completed',
        completedAt: new Date().toISOString(),
      }
      currentMatchups[targetIdx] = completedMatch
      state.queueMatchups = currentMatchups

      // Record to Opponent History
      const historyRecord: OpponentHistoryRecord = {
        id: `hist-${Date.now()}-${targetMatch.matchNumber}`,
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
        completedAt: new Date().toISOString(),
      }
      state.opponentHistory = [historyRecord, ...(state.opponentHistory || [])]

      // Update player wins, losses, points (+12 to winners, +4 to losers)
      const winningPlayers = teamAWon ? teamAPlayers : teamBPlayers
      const losingPlayers = teamAWon ? teamBPlayers : teamAPlayers

      state.aiQueuePlayers = (state.aiQueuePlayers || []).map((qp: AIQueuePlayer) => {
        if (winningPlayers.some((w) => w.toLowerCase().trim() === qp.name.toLowerCase().trim())) {
          return {
            ...qp,
            wins: qp.wins + 1,
            gamesPlayed: qp.gamesPlayed + 1,
            points: (qp.points || 0) + 12,
            status: 'completed' as const,
          }
        }
        if (losingPlayers.some((l) => l.toLowerCase().trim() === qp.name.toLowerCase().trim())) {
          return {
            ...qp,
            losses: qp.losses + 1,
            gamesPlayed: qp.gamesPlayed + 1,
            points: (qp.points || 0) + 4,
            status: 'completed' as const,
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

      return NextResponse.json({
        success: true,
        match: completedMatch,
        leaderboard: updatedLeaderboard,
        message: `Match #${targetMatch.matchNumber} completed and saved to history.`,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ACTION: UPDATE MATCH STATUS / SCHEDULE (Requires Auth)
    // ─────────────────────────────────────────────────────────────────────────
    if (action === 'update_match') {
      const session = await getSession()
      if (!session || !hasPickleballStaffAccess(session)) {
        return NextResponse.json({ error: 'Unauthorized to update match' }, { status: 403 })
      }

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

      await savePickleballStateDocument(state)

      return NextResponse.json({
        success: true,
        message: 'Match schedule/status updated successfully.',
      })
    }

    return NextResponse.json({ error: `Unknown action "${action}"` }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Queue operation failed' }, { status: 500 })
  }
}
