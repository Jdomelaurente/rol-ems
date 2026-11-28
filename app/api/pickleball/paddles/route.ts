import { NextResponse } from 'next/server'
import {
  getPaddles,
  createPaddle,
  updatePaddle,
  deletePaddle,
  getPaddleRentals,
  returnPaddleRental,
  updatePaddleRentalStatus,
} from '@/lib/pickleball/service'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const view = searchParams.get('view')

    if (view === 'rentals') {
      const rentals = await getPaddleRentals()
      return NextResponse.json(rentals)
    }

    const paddles = await getPaddles()
    return NextResponse.json(paddles)
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to get paddles' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const body = await request.json()

    if (body.action === 'return_rental' || (body.rentalId && body.status === 'Returned')) {
      const rentalId = body.rentalId || body.id
      if (!rentalId) {
        return NextResponse.json({ error: 'Rental ID is required' }, { status: 400 })
      }
      const result = await returnPaddleRental(rentalId)
      return NextResponse.json(result)
    }

    if (!body.name || !body.brand) {
      return NextResponse.json({ error: 'Paddle name and brand are required' }, { status: 400 })
    }

    const paddle = await createPaddle(body)
    return NextResponse.json(paddle, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to create paddle' }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const body = await request.json()

    // Handle paddle rental return
    if (body.action === 'return_rental' || (body.rentalId && body.status === 'Returned')) {
      const rentalId = body.rentalId || body.id
      if (!rentalId) {
        return NextResponse.json({ error: 'Rental ID is required' }, { status: 400 })
      }
      const result = await returnPaddleRental(rentalId)
      return NextResponse.json(result)
    }

    // Handle rental status update
    if (body.action === 'update_rental_status' && body.rentalId) {
      await updatePaddleRentalStatus(body.rentalId, body.status)
      return NextResponse.json({ ok: true })
    }

    const { id, ...updates } = body
    if (!id) {
      return NextResponse.json({ error: 'Paddle ID is required' }, { status: 400 })
    }

    const updated = await updatePaddle(id, updates)
    return NextResponse.json(updated || { ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to update paddle' }, { status: 500 })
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
    if (!id) {
      return NextResponse.json({ error: 'Paddle ID is required' }, { status: 400 })
    }

    await deletePaddle(id)
    return NextResponse.json({ ok: true, message: 'Paddle deleted' })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to delete paddle' }, { status: 500 })
  }
}

