import { NextResponse } from 'next/server'
import { getCourts, updateCourtStatus } from '@/lib/pickleball/service'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'

export async function GET() {
  try {
    const courts = await getCourts()
    return NextResponse.json(courts)
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to get courts' }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const body = await request.json()
    const { courtId, status } = body
    if (!courtId || !status) {
      return NextResponse.json({ error: 'courtId and status are required' }, { status: 400 })
    }

    await updateCourtStatus(courtId, status)
    return NextResponse.json({ ok: true, courtId, status })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to update court' }, { status: 500 })
  }
}

