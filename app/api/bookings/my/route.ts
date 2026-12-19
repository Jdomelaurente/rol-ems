import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireApiAuth } from '@/lib/auth/rbac'
import { getPickleballStateDocument } from '@/lib/pickleball/service'

export async function GET() {
  const auth = await requireApiAuth()
  if (!auth.ok) return auth.response

  try {
    const userEmail = auth.user?.email || null
    const userId = auth.userId

    const [bookings, reservations, state] = await Promise.all([
      prisma.booking
        .findMany({
          where: {
            archivedAt: null,
            OR: [
              { userId },
              ...(userEmail ? [{ email: userEmail }] : []),
            ],
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        })
        .catch(() => []),
      prisma.pickleballReservation
        .findMany({
          where: {
            OR: [
              { userId },
              ...(userEmail ? [{ customerEmail: userEmail }] : []),
            ],
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        })
        .catch(() => []),
      getPickleballStateDocument().catch(() => ({ shopOrders: [] })),
    ])

    const shopOrders = Array.isArray(state?.shopOrders)
      ? state.shopOrders.filter(
          (o: any) =>
            o?.userId === userId ||
            (userEmail && (o?.customerEmail || '').toLowerCase() === userEmail.toLowerCase())
        )
      : []

    return NextResponse.json({
      ok: true,
      bookings,
      reservations,
      shopOrders,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to load bookings.' }, { status: 500 })
  }
}
