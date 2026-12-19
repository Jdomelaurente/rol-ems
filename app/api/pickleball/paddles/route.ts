import { NextResponse } from 'next/server'
import {
  getPaddles,
  createPaddle,
  updatePaddle,
  deletePaddle,
  getPaddleRentals,
  rentPaddleAtomic,
  returnPaddleRental,
  updatePaddleRentalStatus,
} from '@/lib/pickleball/service'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'
import { requireApiAuth } from '@/lib/auth/rbac'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const view = searchParams.get('view')

    if (view === 'rentals') {
      const session = await getSession()
      if (!session || !hasPickleballStaffAccess(session)) {
        return NextResponse.json({ error: 'Unauthorized to view rental customer records.' }, { status: 403 })
      }
      const rentals = await getPaddleRentals()
      return NextResponse.json(rentals)
    }

    if (view === 'availability') {
      const paddleId = searchParams.get('paddleId')
      const date = searchParams.get('date') || new Date().toISOString().split('T')[0]
      const rentals = await getPaddleRentals()
      const slots = rentals
        .filter(
          (r) =>
            (!paddleId || r.paddleId === paddleId) &&
            r.date === date &&
            r.status !== 'Returned' &&
            r.status !== 'Cancelled'
        )
        .map((r) => ({
          paddleId: r.paddleId,
          date: r.date,
          startTime: r.startTime || r.time,
          endTime: r.endTime || r.duration,
          quantity: r.quantity || 1,
          status: r.status,
        }))
      return NextResponse.json({ date, slots })
    }

    const paddles = await getPaddles()
    return NextResponse.json(paddles)
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to get paddles' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json()

    // Customer paddle checkout requires logged-in account
    if (body.action === 'rent_paddle') {
      const auth = await requireApiAuth()
      if (!auth.ok) return auth.response

      if (!body.paddleId || !body.renterName || !String(body.renterName).trim()) {
        return NextResponse.json(
          { error: 'Paddle selection and renter name are required.' },
          { status: 400 }
        )
      }
      const result = await rentPaddleAtomic(body)
      if (!result.success) {
        return NextResponse.json({ error: result.error || 'Rental failed' }, { status: 409 })
      }
      return NextResponse.json(result, { status: 201 })
    }

    const session = await getSession()
    if (!session || !hasPickleballStaffAccess(session)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
    }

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

    // Handle rental status / fees / damage notes update
    if (body.action === 'update_rental_status' && body.rentalId) {
      const result = await updatePaddleRentalStatus(body.rentalId, body.status, {
        lateFee: body.lateFee,
        damageNotes: body.damageNotes,
        depositAmount: body.depositAmount,
        paymentStatus: body.paymentStatus,
      })
      return NextResponse.json(result)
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

