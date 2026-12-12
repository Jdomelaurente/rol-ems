import { NextResponse } from 'next/server'
import { emptyPickleballData } from '@/lib/pickleball/service'
import { getSession, hasPickleballAdminAccess } from '@/lib/auth/session'

export async function POST() {
  const session = await getSession()
  if (!session || !hasPickleballAdminAccess(session)) {
    return NextResponse.json(
      { error: 'Unauthorized. Owner or Admin access required to reset database.' },
      { status: 403 }
    )
  }

  try {
    const result = await emptyPickleballData()
    return NextResponse.json(result)
  } catch (error: any) {
    console.error('Error in POST /api/pickleball/reset:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to empty database' },
      { status: 500 }
    )
  }
}
