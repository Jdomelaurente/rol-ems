import { NextResponse } from 'next/server'
import { getPickleballStateDocument, savePickleballStateDocument } from '@/lib/pickleball/service'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const tournamentId = searchParams.get('tournamentId')
    const state = await getPickleballStateDocument()

    const miniMatches = state.miniMatches || []
    const bracketMatches = state.bracketMatches || []

    if (tournamentId) {
      const filtered = bracketMatches.filter((m: any) => m.tournamentId === tournamentId)
      return NextResponse.json(filtered)
    }

    return NextResponse.json({
      miniMatches,
      bracketMatches,
      liveMatches: state.liveMatches || [],
      matches: [...(miniMatches || []), ...(bracketMatches || [])],
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to get matches' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const body = await request.json()
    const { matchType = 'mini-match', court, team1, team2, time, date } = body

    if (!court || !team1 || !team2) {
      return NextResponse.json({ error: 'Court and both teams are required' }, { status: 400 })
    }

    const state = await getPickleballStateDocument()
    const newMatch = {
      id: `match-${Date.now().toString().slice(-4)}`,
      court,
      team1,
      team2,
      score1: 0,
      score2: 0,
      team1Score: 0,
      team2Score: 0,
      status: 'scheduled',
      date: date || new Date().toISOString().split('T')[0],
      time: time || '8:00 AM',
      winner: null,
      winnerName: null,
      matchType,
    }

    state.miniMatches = [newMatch, ...(state.miniMatches || [])]
    await savePickleballStateDocument(state)

    return NextResponse.json(newMatch, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to create match' }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const body = await request.json()
    const matchId = body.matchId || body.id
    const score1 = body.score1 !== undefined ? body.score1 : body.team1Score
    const score2 = body.score2 !== undefined ? body.score2 : body.team2Score
    const status = body.status
    const winnerName = body.winnerName || body.winner

    if (!matchId) {
      return NextResponse.json({ error: 'Match ID is required' }, { status: 400 })
    }

    const state = await getPickleballStateDocument()
    let found = false

    // Search mini matches
    state.miniMatches = (state.miniMatches || []).map((m: any) => {
      if (m.id === matchId) {
        found = true
        return {
          ...m,
          ...(score1 !== undefined ? { score1, team1Score: score1 } : {}),
          ...(score2 !== undefined ? { score2, team2Score: score2 } : {}),
          ...(status ? { status } : {}),
          ...(winnerName ? { winner: winnerName, winnerName } : {}),
        }
      }
      return m
    })

    // Search bracket matches & advance winner if applicable
    let targetBracketMatch: any = null
    state.bracketMatches = (state.bracketMatches || []).map((m: any) => {
      if (m.id === matchId) {
        found = true
        targetBracketMatch = {
          ...m,
          ...(score1 !== undefined ? { score1, team1Score: score1 } : {}),
          ...(score2 !== undefined ? { score2, team2Score: score2 } : {}),
          ...(status ? { status } : {}),
          ...(winnerName ? { winner: winnerName, winnerName } : {}),
        }
        return targetBracketMatch
      }
      return m
    })

    // If a bracket match was completed with a winner, advance to next match
    if (targetBracketMatch && winnerName && targetBracketMatch.nextMatchId) {
      const slot = targetBracketMatch.nextMatchSlot || (targetBracketMatch.matchNumber % 2 === 1 ? 1 : 2)
      const winningPlayers =
        winnerName === targetBracketMatch.team1
          ? targetBracketMatch.team1Players || []
          : targetBracketMatch.team2Players || []

      state.bracketMatches = (state.bracketMatches || []).map((m: any) => {
        if (m.id === targetBracketMatch.nextMatchId) {
          return {
            ...m,
            team1: slot === 1 ? winnerName : m.team1,
            team1Players: slot === 1 ? winningPlayers : m.team1Players,
            team2: slot === 2 ? winnerName : m.team2,
            team2Players: slot === 2 ? winningPlayers : m.team2Players,
          }
        }
        return m
      })
    }

    await savePickleballStateDocument(state)
    return NextResponse.json({ ok: true, matchId, found })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to update score' }, { status: 500 })
  }
}

