import { NextResponse } from 'next/server'
import {
  getReservations,
  createReservation,
  updateReservation,
  cancelReservation,
} from '@/lib/pickleball/service'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'
import { requireApiAuth } from '@/lib/auth/rbac'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const court = searchParams.get('court')
    const date = searchParams.get('date')

    let list = await getReservations()

    if (court) {
      list = list.filter((r) => r.court.toLowerCase().includes(court.toLowerCase()))
    }
    if (date) {
      list = list.filter((r) => r.date === date)
    }

    return NextResponse.json(list)
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to get reservations' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const auth = await requireApiAuth()
  if (!auth.ok) return auth.response

  try {
    const body = await request.json()
    if (!body.court || !body.customerName || !body.date || !body.time) {
      return NextResponse.json({ error: 'Missing required reservation fields' }, { status: 400 })
    }

    // Strict Payment Receipt requirement
    const receipt = body.paymentReceiptUrl || body.validIdUrl
    if (!receipt || typeof receipt !== 'string' || !receipt.trim()) {
      return NextResponse.json(
        { error: 'A mandatory payment receipt image upload is required to reserve a court.' },
        { status: 400 }
      )
    }

    body.paymentReceiptUrl = receipt
    body.userId = auth.userId

    const created = await createReservation(body)
    return NextResponse.json(created, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to create reservation' }, { status: 500 })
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
      return NextResponse.json({ error: 'Reservation ID is required' }, { status: 400 })
    }

    const updated = await updateReservation(id, updates)
    return NextResponse.json(updated || { ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to update reservation' }, { status: 500 })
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
      return NextResponse.json({ error: 'Reservation ID is required' }, { status: 400 })
    }

    await cancelReservation(id)
    return NextResponse.json({ ok: true, message: 'Reservation cancelled' })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to cancel reservation' }, { status: 500 })
  }
}

