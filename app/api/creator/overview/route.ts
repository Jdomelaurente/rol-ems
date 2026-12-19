import { NextResponse } from 'next/server'
import { requireApiAuth } from '@/lib/auth/rbac'
import { prisma } from '@/lib/prisma'
import { listCreatorListings } from '@/lib/auth/db-creator'

export async function GET() {
  const auth = await requireApiAuth(['admin', 'creator'])
  if (!auth.ok) return auth.response

  try {
    const bookings = await prisma.booking
      .findMany({
        where: {
          archivedAt: null,
          ...(auth.role === 'creator' ? { creatorId: auth.userId } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      })
      .catch(() => [])

    const listings = listCreatorListings(auth.role === 'admin' ? undefined : auth.userId)
    const publishedListings = listings.filter((l) => l.status === 'Published').length

    const totalRevenue = bookings
      .filter((b: any) => b.paymentStatus === 'paid' || b.status === 'confirmed')
      .reduce((sum: number, b: any) => sum + (Number(b.amount) || 0), 0)

    return NextResponse.json({
      ok: true,
      role: auth.role,
      stats: {
        totalListings: listings.length,
        publishedListings,
        totalBookings: bookings.length,
        totalRevenue,
      },
      listings,
      bookings,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to load creator overview.' }, { status: 500 })
  }
}
