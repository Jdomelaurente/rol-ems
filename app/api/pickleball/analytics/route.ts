import { NextResponse } from 'next/server'
import { getAnalyticsSummary } from '@/lib/pickleball/service'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'

export async function GET() {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const analytics = await getAnalyticsSummary()
    return NextResponse.json(analytics)
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to load analytics' }, { status: 500 })
  }
}

