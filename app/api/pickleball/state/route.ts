import { NextResponse } from 'next/server'
import { getPickleballStateDocument, savePickleballStateDocument } from '@/lib/pickleball/service'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const data = await getPickleballStateDocument()
    const versionOnly = searchParams.get('versionOnly') === '1'

    if (versionOnly) {
      return NextResponse.json({ updatedAt: data.updatedAt || 'init' })
    }

    const session = await getSession()
    const isAdmin = Boolean(session && hasPickleballStaffAccess(session))
    if (isAdmin) {
      return NextResponse.json(data)
    }

    // Strip customer PII (names, phone numbers, emails, notes) from rentals & shop orders for public state readers
    const sanitizedRentals = Array.isArray(data.paddleRentals)
      ? data.paddleRentals.map((r: any) => ({
          id: r.id,
          paddleId: r.paddleId,
          paddleName: r.paddleName,
          attachedToType: r.attachedToType,
          date: r.date,
          time: r.time,
          startTime: r.startTime,
          endTime: r.endTime,
          duration: r.duration,
          quantity: r.quantity || 1,
          status: r.status,
        }))
      : []

    const publicShopItems = Array.isArray(data.shopItems)
      ? data.shopItems.filter((item: any) => (item?.status || 'Active') === 'Active')
      : []

    return NextResponse.json({
      ...data,
      shopItems: publicShopItems,
      paddleRentals: sanitizedRentals,
      shopOrders: [],
    })
  } catch (error) {
    console.error('Error in GET /api/pickleball/state:', error)
    return NextResponse.json({ error: 'Failed to fetch state' }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json(
      { error: 'Unauthorized. Admin authentication required to update global state.' },
      { status: 403 }
    )
  }

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid state payload' }, { status: 400 })
  }

  try {
    const existing = await getPickleballStateDocument()
    const merged = {
      ...existing,
      ...body,
    }
    const saved = await savePickleballStateDocument(merged)
    return NextResponse.json(saved)
  } catch (error) {
    console.error('Error in PUT /api/pickleball/state:', error)
    return NextResponse.json({ error: 'Failed to save state' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  return PUT(request)
}
