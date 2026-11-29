import { NextResponse } from 'next/server'
import { getPlayers, createOrUpdatePlayer, deletePlayer } from '@/lib/pickleball/service'
import { getSession, hasPickleballStaffAccess, hasPickleballAdminAccess } from '@/lib/auth/session'

export async function GET() {
  try {
    const players = await getPlayers()
    return NextResponse.json(players)
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to get players' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const body = await request.json()
    if (!body.name) {
      return NextResponse.json({ error: 'Player name is required' }, { status: 400 })
    }

    const player = await createOrUpdatePlayer(body)
    return NextResponse.json(player, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to save player' }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const body = await request.json()
    if (!body.name && !body.id) {
      return NextResponse.json({ error: 'Player identifier is required' }, { status: 400 })
    }

    const player = await createOrUpdatePlayer(body)
    return NextResponse.json(player)
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to update player' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballAdminAccess(session)) {
    return NextResponse.json({ error: 'Only Pickleball Admin can delete players' }, { status: 403 })
  }

  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    if (!id) {
      return NextResponse.json({ error: 'Player ID is required' }, { status: 400 })
    }

    await deletePlayer(id)
    return NextResponse.json({ ok: true, message: 'Player removed' })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to delete player' }, { status: 500 })
  }
}

