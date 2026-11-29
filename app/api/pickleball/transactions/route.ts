import { NextResponse } from 'next/server'
import { getTransactions, logTransaction } from '@/lib/pickleball/service'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'

export async function GET() {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const transactions = await getTransactions()
    return NextResponse.json(transactions)
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to load transactions' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session || !hasPickleballStaffAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const body = await request.json()
    const { reference, type, amount, paymentMethod, paymentStatus, description, customerName } = body

    if (!reference || !type || amount === undefined || !description || !customerName) {
      return NextResponse.json({ error: 'Missing required transaction fields' }, { status: 400 })
    }

    const tx = await logTransaction(body)
    return NextResponse.json(tx, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to record transaction' }, { status: 500 })
  }
}

