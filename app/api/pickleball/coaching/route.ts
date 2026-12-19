import { NextResponse } from 'next/server'
import {
  getCoaches,
  createCoach,
  updateCoach,
  deleteCoach,
  getCoachingBookings,
  createCoachingBooking,
  updateCoachingBooking,
  deleteCoachingBooking,
} from '@/lib/pickleball/service'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'
import { requireApiAuth } from '@/lib/auth/rbac'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const view = searchParams.get('view')

    if (view === 'coaches') {
      const coaches = await getCoaches()
      return NextResponse.json(coaches)
    }
    if (view === 'bookings') {
      const bookings = await getCoachingBookings()
      return NextResponse.json(bookings)
    }

    const [coaches, coachingBookings] = await Promise.all([
      getCoaches(),
      getCoachingBookings(),
    ])

    return NextResponse.json({ coaches, coachingBookings })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to get coaching data' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const action = body.action || (body.coachId ? 'book_session' : 'add_coach')

    if (action === 'add_coach') {
      const session = await getSession()
      if (!session || !hasPickleballStaffAccess(session)) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
      }

      if (!body.name || !body.title) {
        return NextResponse.json({ error: 'Coach name and title are required' }, { status: 400 })
      }

      const created = await createCoach(body)
      return NextResponse.json(created, { status: 201 })
    }

    if (action === 'book_session') {
      const auth = await requireApiAuth()
      if (!auth.ok) return auth.response

      if (!body.coachId || !body.coachName || !body.playerName || !body.date || !body.time) {
        return NextResponse.json({ error: 'Missing required coaching booking fields' }, { status: 400 })
      }

      const created = await createCoachingBooking(body)
      return NextResponse.json(created, { status: 201 })
    }

    return NextResponse.json({ error: 'Invalid coaching action' }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to process coaching request' }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const body = await request.json()
    const { id, action, ...updates } = body
    if (!id) {
      return NextResponse.json({ error: 'Target ID is required' }, { status: 400 })
    }

    if (action === 'update_coach') {
      const updated = await updateCoach(id, updates)
      if (!updated) {
        return NextResponse.json({ error: 'Coach not found' }, { status: 404 })
      }
      return NextResponse.json(updated)
    }

    // Default to booking status update
    const updated = await updateCoachingBooking(id, updates)
    if (!updated) {
      return NextResponse.json({ error: 'Coaching booking not found' }, { status: 404 })
    }
    return NextResponse.json(updated)
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to update coaching record' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    const type = searchParams.get('type') // 'coach' | 'booking'

    if (!id) {
      return NextResponse.json({ error: 'ID parameter is required' }, { status: 400 })
    }

    if (type === 'coach') {
      const res = await deleteCoach(id)
      return NextResponse.json(res)
    }

    const res = await deleteCoachingBooking(id)
    return NextResponse.json(res)
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to delete coaching item' }, { status: 500 })
  }
}
