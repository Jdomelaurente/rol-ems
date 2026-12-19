import { NextResponse } from 'next/server'
import { getPickleballStateDocument, savePickleballStateDocument } from '@/lib/pickleball/service'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'
import { requireApiAuth } from '@/lib/auth/rbac'
import { isValidOrigin } from '@/lib/auth/auth-service'

export async function GET() {
  try {
    const state = await getPickleballStateDocument()
    return NextResponse.json({
      sessions: state.openPlaySessions || [],
      queue: state.aiQueuePlayers || [],
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to get open play data' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }
  try {
    const body = await request.json()
    const { action, sessionData, playerData, sessionId } = body

    // 1. Create Session - Requires Staff/Admin Access
    if (action === 'create_session') {
      const session = await getSession()
      if (!session || !hasPickleballStaffAccess(session)) {
        return NextResponse.json({ error: 'Unauthorized to create open play sessions' }, { status: 403 })
      }

      const state = await getPickleballStateDocument()
      const newSession = {
        id: `ops-${Date.now().toString().slice(-4)}`,
        court: sessionData?.court || 'Before',
        date: sessionData?.date || new Date().toISOString().split('T')[0],
        dayOfWeek: sessionData?.dayOfWeek || 'Monday',
        startTime: sessionData?.startTime || '5:00 PM',
        endTime: sessionData?.endTime || '8:00 PM',
        players: [],
        playerIds: {},
        maxPlayers: 16,
        queue: [],
        status: 'open',
        isRegistrationOpen: true,
        isQueueOpen: true,
      }
      state.openPlaySessions = [newSession, ...(state.openPlaySessions || [])]
      await savePickleballStateDocument(state)
      return NextResponse.json(newSession, { status: 201 })
    }

    // 2. Add directly to Rotation Queue (Admin / Staff Only)
    if (action === 'add_to_queue') {
      const session = await getSession()
      if (!session || !hasPickleballStaffAccess(session)) {
        return NextResponse.json(
          { error: 'Unauthorized. Only Admin can add players directly to rotation queue.' },
          { status: 403 }
        )
      }
      if (!playerData || !playerData.name || !playerData.name.trim()) {
        return NextResponse.json({ error: 'Player name is required' }, { status: 400 })
      }
      // Mandatory Valid ID verification
      const idUrl = playerData.validIdUrl || playerData.photo
      if (!idUrl) {
        return NextResponse.json(
          { error: 'A mandatory government-issued valid ID upload is required to join the rotation queue.' },
          { status: 400 }
        )
      }

      const state = await getPickleballStateDocument()
      const cleanName = playerData.name.trim()

      // Prevent duplicate active queue entry
      const existing = (state.aiQueuePlayers || []).find(
        (p: any) => p.name.trim().toLowerCase() === cleanName.toLowerCase() && p.status !== 'completed'
      )
      if (existing) {
        return NextResponse.json(
          { error: `Player "${cleanName}" is already active in the rotation queue.` },
          { status: 400 }
        )
      }

      const newPlayer = {
        id: `aiq-${Date.now().toString().slice(-4)}`,
        name: cleanName,
        sport: playerData.sport || 'Pickleball',
        wins: playerData.wins || 0,
        losses: playerData.losses || 0,
        points: playerData.points || 50,
        fixedPartner: playerData.fixedPartner || undefined,
        photo: idUrl,
        validIdUrl: idUrl,
        paymentMethod: playerData.paymentMethod || 'Pay at Counter',
        status: 'waiting',
      }
      state.aiQueuePlayers = [...(state.aiQueuePlayers || []), newPlayer]
      await savePickleballStateDocument(state)
      return NextResponse.json(newPlayer, { status: 201 })
    }

    // 3. User Register / Join Open Play Session (requires login)
    if (action === 'register_player' || action === 'join_session') {
      const auth = await requireApiAuth()
      if (!auth.ok) return auth.response

      if (!playerData || !playerData.name || !playerData.name.trim()) {
        return NextResponse.json({ error: 'Player name is required' }, { status: 400 })
      }
      const pName = playerData.name.trim()
      const validId = playerData.validIdUrl || playerData.photo
      if (!validId) {
        return NextResponse.json(
          { error: 'An ID upload is mandatory to register for Open Play and enter the rotation queue.' },
          { status: 400 }
        )
      }

      const targetSessionId = sessionId || body.sessionId
      if (!targetSessionId) {
        return NextResponse.json({ error: 'Session ID is required' }, { status: 400 })
      }

      const state = await getPickleballStateDocument()
      const sessionObj = (state.openPlaySessions || []).find((s: any) => s.id === targetSessionId)
      if (!sessionObj) {
        return NextResponse.json({ error: 'Open Play session not found' }, { status: 404 })
      }

      if (!sessionObj.isRegistrationOpen) {
        return NextResponse.json({ error: 'Registration is closed for this session.' }, { status: 400 })
      }

      // Check duplicates in session
      const cleanLower = pName.toLowerCase()
      if ((sessionObj.players || []).some((p: string) => p.trim().toLowerCase() === cleanLower)) {
        return NextResponse.json(
          { error: `You are already registered for this session.` },
          { status: 400 }
        )
      }
      if ((sessionObj.queue || []).some((p: string) => p.trim().toLowerCase() === cleanLower)) {
        const pos = sessionObj.queue.findIndex((p: string) => p.trim().toLowerCase() === cleanLower) + 1
        return NextResponse.json(
          { error: `You are already in queue for this session (Position #${pos}).` },
          { status: 400 }
        )
      }

      const maxSlots = sessionObj.maxPlayers || 12
      let isQueue = false
      let queuePos = 0

      const nextPlayerIds = {
        ...(sessionObj.playerIds || {}),
        [pName]: {
          userId: auth.userId,
          validIdUrl: validId,
          paymentMethod: playerData.paymentMethod || 'Pay at Counter',
          registeredAt: new Date().toISOString(),
        },
      }

      if ((sessionObj.players || []).length < maxSlots) {
        sessionObj.players = [...(sessionObj.players || []), pName]
        sessionObj.playerIds = nextPlayerIds
        sessionObj.status = sessionObj.players.length >= maxSlots ? 'full' : 'open'
      } else {
        if (!sessionObj.isQueueOpen) {
          return NextResponse.json(
            { error: 'Session is full (12/12) and player queue is currently closed.' },
            { status: 400 }
          )
        }
        sessionObj.queue = [...(sessionObj.queue || []), pName]
        sessionObj.playerIds = nextPlayerIds
        sessionObj.status = 'full'
        isQueue = true
        queuePos = sessionObj.queue.length
      }

      // Also ensure player is immediately in aiQueuePlayers so Admin Queue shows them right away!
      const existingQIdx = (state.aiQueuePlayers || []).findIndex(
        (p: any) => p.name.trim().toLowerCase() === cleanLower
      )
      const queuePlayerRecord = {
        id: existingQIdx >= 0 ? state.aiQueuePlayers[existingQIdx].id : `aiq-${Date.now().toString().slice(-4)}`,
        userId: auth.userId,
        name: pName,
        sport: 'Pickleball',
        wins: existingQIdx >= 0 ? state.aiQueuePlayers[existingQIdx].wins : 0,
        losses: existingQIdx >= 0 ? state.aiQueuePlayers[existingQIdx].losses : 0,
        points: existingQIdx >= 0 ? state.aiQueuePlayers[existingQIdx].points : 50,
        photo: validId,
        validIdUrl: validId,
        paymentMethod: playerData.paymentMethod || 'Pay at Counter',
        status: isQueue ? 'waiting' : 'waiting',
      }

      if (existingQIdx >= 0) {
        state.aiQueuePlayers[existingQIdx] = {
          ...state.aiQueuePlayers[existingQIdx],
          ...queuePlayerRecord,
        }
      } else {
        state.aiQueuePlayers = [...(state.aiQueuePlayers || []), queuePlayerRecord]
      }

      // Save to Supabase and database
      await savePickleballStateDocument(state)

      return NextResponse.json({
        success: true,
        joined: !isQueue,
        inQueue: isQueue,
        queuePosition: isQueue ? queuePos : undefined,
        message: isQueue
          ? `Session FULL (12/12). You automatically entered the queue at Position #${queuePos}.`
          : 'Successfully joined Open Play!',
        session: sessionObj,
        queuePlayer: queuePlayerRecord,
      }, { status: 200 })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to process request' }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const body = await request.json()
    const { sessionId, updates } = body
    const state = await getPickleballStateDocument()

    state.openPlaySessions = (state.openPlaySessions || []).map((s: any) =>
      s.id === sessionId ? { ...s, ...updates } : s
    )

    await savePickleballStateDocument(state)
    return NextResponse.json({ ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to update session' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const { searchParams } = new URL(request.url)
    let targetId = searchParams.get('id') || searchParams.get('sessionId')

    if (!targetId) {
      const body = await request.json().catch(() => ({}))
      targetId = body?.id || body?.sessionId || null
    }

    if (!targetId) {
      return NextResponse.json({ error: 'Session ID is required' }, { status: 400 })
    }

    const state = await getPickleballStateDocument()
    state.openPlaySessions = (state.openPlaySessions || []).filter(
      (s: any) => s && s.id !== targetId
    )

    const saved = await savePickleballStateDocument(state)
    return NextResponse.json({
      ok: true,
      deletedId: targetId,
      updatedAt: (saved as any)?.updatedAt || new Date().toISOString(),
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to delete session' }, { status: 500 })
  }
}
