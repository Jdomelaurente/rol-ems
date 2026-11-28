import { NextResponse } from 'next/server'
import { emptyPickleballData } from '@/lib/pickleball/service'

export async function POST() {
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
