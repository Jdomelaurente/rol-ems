import { NextResponse } from 'next/server'
import { getPickleballStateDocument, savePickleballStateDocument } from '@/lib/pickleball/service'

export async function GET() {
  try {
    const data = await getPickleballStateDocument()
    return NextResponse.json(data)
  } catch (error) {
    console.error('Error in GET /api/pickleball/state:', error)
    return NextResponse.json({ error: 'Failed to fetch state' }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid state payload' }, { status: 400 })
  }

  try {
    const saved = await savePickleballStateDocument(body)
    return NextResponse.json(saved)
  } catch (error) {
    console.error('Error in PUT /api/pickleball/state:', error)
    return NextResponse.json(body)
  }
}

export async function POST(request: Request) {
  return PUT(request)
}
