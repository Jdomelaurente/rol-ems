import { NextResponse } from 'next/server'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'
import {
  listEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
} from '@/lib/events/service'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const view = searchParams.get('view')
    const id = searchParams.get('id')

    if (view === 'admin') {
      const session = await getSession()
      if (!session || !hasPickleballStaffAccess(session)) {
        return NextResponse.json(
          { error: 'Unauthorized: Admin access required.' },
          { status: 403 }
        )
      }
      const events = await listEvents({ includeDrafts: true })
      return NextResponse.json({ events })
    }

    if (id) {
      const event = await getEventById(id, { includeDrafts: false })
      if (!event) {
        return NextResponse.json({ error: 'Event not found.' }, { status: 404 })
      }
      return NextResponse.json({ event })
    }

    const events = await listEvents({ includeDrafts: false })
    return NextResponse.json({ events })
  } catch (error) {
    console.error('Error in GET /api/events:', error)
    return NextResponse.json({ error: 'Failed to load events.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession()
    if (!session || !hasPickleballStaffAccess(session)) {
      return NextResponse.json(
        { error: 'Unauthorized: Admin access required.' },
        { status: 403 }
      )
    }

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
    }

    const result = await createEvent(body)
    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Failed to create event.' }, { status: 400 })
    }

    return NextResponse.json(result)
  } catch (error) {
    console.error('Error in POST /api/events:', error)
    return NextResponse.json({ error: 'Failed to create event.' }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getSession()
    if (!session || !hasPickleballStaffAccess(session)) {
      return NextResponse.json(
        { error: 'Unauthorized: Admin access required.' },
        { status: 403 }
      )
    }

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
    }

    const id = body.id || body.eventId
    if (!id) {
      return NextResponse.json({ error: 'Event ID is required.' }, { status: 400 })
    }

    const result = await updateEvent(String(id), body.updates && typeof body.updates === 'object' ? body.updates : body)
    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Failed to update event.' }, { status: 400 })
    }

    return NextResponse.json(result)
  } catch (error) {
    console.error('Error in PATCH /api/events:', error)
    return NextResponse.json({ error: 'Failed to update event.' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getSession()
    if (!session || !hasPickleballStaffAccess(session)) {
      return NextResponse.json(
        { error: 'Unauthorized: Admin access required.' },
        { status: 403 }
      )
    }

    const { searchParams } = new URL(request.url)
    let id = searchParams.get('id')
    if (!id) {
      const body = await request.json().catch(() => null)
      if (body?.id) id = String(body.id)
    }

    if (!id) {
      return NextResponse.json({ error: 'Event ID is required.' }, { status: 400 })
    }

    const result = await deleteEvent(id)
    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Failed to delete event.' }, { status: 400 })
    }

    return NextResponse.json(result)
  } catch (error) {
    console.error('Error in DELETE /api/events:', error)
    return NextResponse.json({ error: 'Failed to delete event.' }, { status: 500 })
  }
}
