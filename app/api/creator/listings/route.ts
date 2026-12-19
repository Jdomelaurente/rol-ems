import { NextResponse } from 'next/server'
import { requireApiAuth } from '@/lib/auth/rbac'
import { isValidOrigin } from '@/lib/auth/auth-service'
import {
  createCreatorListing,
  deleteCreatorListing,
  listCreatorListings,
  updateCreatorListing,
} from '@/lib/auth/db-creator'

const ALLOWED_CATEGORIES = new Set([
  'Clinic / Coaching',
  'Open Play Session',
  'Tournament',
  'Resort Package',
])

export async function GET() {
  const auth = await requireApiAuth(['admin', 'creator'])
  if (!auth.ok) return auth.response

  const listings = listCreatorListings(auth.role === 'admin' ? undefined : auth.userId)
  return NextResponse.json({ ok: true, listings })
}

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const auth = await requireApiAuth(['admin', 'creator'])
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  const category = ALLOWED_CATEGORIES.has(body?.category) ? body.category : 'Clinic / Coaching'
  const scheduleDate = typeof body?.scheduleDate === 'string' ? body.scheduleDate.trim() : ''
  const pricePhp = Number(body?.pricePhp ?? 0)
  const capacity = Number(body?.capacity ?? 8)
  const status = body?.status === 'Draft' ? 'Draft' : 'Published'
  const description = typeof body?.description === 'string' ? body.description : ''

  if (!title || !scheduleDate) {
    return NextResponse.json({ error: 'Listing title and schedule date are required.' }, { status: 400 })
  }

  const listing = createCreatorListing({
    ownerId: auth.userId,
    ownerName: auth.user?.profile?.displayName || auth.user?.email || 'Creator',
    title,
    category,
    scheduleDate,
    pricePhp,
    capacity,
    status,
    description,
  })

  return NextResponse.json({ ok: true, listing }, { status: 201 })
}

export async function PATCH(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const auth = await requireApiAuth(['admin', 'creator'])
  if (!auth.ok) return auth.response

  const body = await request.json().catch(() => null)
  const id = typeof body?.id === 'string' ? body.id : ''
  if (!id) {
    return NextResponse.json({ error: 'Listing id is required.' }, { status: 400 })
  }

  const res = updateCreatorListing({
    listingId: id,
    actorId: auth.userId,
    isAdmin: auth.role === 'admin',
    updates: {
      ...(typeof body.title === 'string' ? { title: body.title } : {}),
      ...(ALLOWED_CATEGORIES.has(body.category) ? { category: body.category } : {}),
      ...(typeof body.scheduleDate === 'string' ? { scheduleDate: body.scheduleDate } : {}),
      ...(body.pricePhp !== undefined ? { pricePhp: Number(body.pricePhp) } : {}),
      ...(body.capacity !== undefined ? { capacity: Number(body.capacity) } : {}),
      ...(body.status === 'Draft' || body.status === 'Published' ? { status: body.status } : {}),
      ...(typeof body.description === 'string' ? { description: body.description } : {}),
    },
  })

  if (!res.ok) {
    return NextResponse.json(
      { error: res.error || 'Could not update listing.' },
      { status: res.error?.includes('Forbidden') ? 403 : 404 }
    )
  }

  return NextResponse.json({ ok: true, listing: res.listing })
}

export async function DELETE(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const auth = await requireApiAuth(['admin', 'creator'])
  if (!auth.ok) return auth.response

  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id') || ''
  if (!id) {
    return NextResponse.json({ error: 'Listing id is required.' }, { status: 400 })
  }

  const res = deleteCreatorListing({
    listingId: id,
    actorId: auth.userId,
    isAdmin: auth.role === 'admin',
  })

  if (!res.ok) {
    return NextResponse.json(
      { error: res.error || 'Could not delete listing.' },
      { status: res.error?.includes('Forbidden') ? 403 : 404 }
    )
  }

  return NextResponse.json({ ok: true })
}

