import { NextResponse } from 'next/server'
import {
  getTournaments,
  createTournament,
  updateTournament,
  deleteTournament,
} from '@/lib/pickleball/service'
import { getSession, hasPickleballStaffAccess, hasPickleballAdminAccess } from '@/lib/auth/session'

export async function GET() {
  try {
    const tournaments = await getTournaments()
    return NextResponse.json(tournaments)
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to get tournaments' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const body = await request.json()
    if (!body.name || !body.date) {
      return NextResponse.json({ error: 'Tournament name and date are required' }, { status: 400 })
    }

    const tournament = await createTournament(body)
    return NextResponse.json(tournament, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to create tournament' }, { status: 500 })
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

