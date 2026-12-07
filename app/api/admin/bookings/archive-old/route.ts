import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth/session'
import { archiveOldBookings } from '@/lib/booking-archive'

export const dynamic = 'force-dynamic'

/**
 * Moves bookings whose booking date is more than 5 months in the past to
 * this PC (Excel file + receipt photos) and deletes them from Supabase.
 * Admin-only. Pass { "dryRun": true } to preview how many are eligible
 * without saving or deleting anything.
 */
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => ({}))
  const dryRun = body?.dryRun === true

  try {
    const result = await archiveOldBookings({ dryRun })
    return NextResponse.json(result)
  } catch (err: any) {
    console.error('Booking storage sweep failed:', err)
    return NextResponse.json(
      { error: err?.message || 'Could not move old bookings to this PC' },
      { status: 500 },
    )
  }
}
