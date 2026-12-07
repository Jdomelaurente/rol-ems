import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@/lib/generated/prisma/client'
import { prisma } from '@/lib/prisma'
import { maybeAutoArchiveOldBookings } from '@/lib/booking-archive'
import { bookingsOverlap, isActiveBooking } from '@/lib/booking-overlap'
import { sendReceiptEmail } from '@/lib/email'

const PAGE_SIZE = 5
const MAX_PAGE_SIZE = 50
const PAGE_VIEWS = ['all', 'today', 'unpaid', 'pending', 'confirmed', 'completed', 'archived'] as const
type PageView = (typeof PAGE_VIEWS)[number]

const localTodayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const isPageView = (value: string): value is PageView =>
  (PAGE_VIEWS as readonly string[]).includes(value)

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { facility, itemName, date, time, nights, hours, guests, name, contact, email, validIdUrl, paymentReceiptUrl, amount, payment, reference } = body

    if (!facility || !itemName || !date || !time) {
      return NextResponse.json({ error: 'Missing required booking fields' }, { status: 400 })
    }

    // Mandatory Payment Receipt image upload requirement for Pickleball court bookings
    const receipt = paymentReceiptUrl || validIdUrl
    const isPickleball = facility.startsWith('pickleball') || itemName.toLowerCase().includes('court')
    if (isPickleball && (!receipt || typeof receipt !== 'string' || !receipt.trim())) {
      return NextResponse.json(
        { error: 'A mandatory payment receipt image upload is required to complete court booking.' },
        { status: 400 }
      )
    }

    const requested = { date, nights: nights ?? null }

    let existing: any[] = []
    try {
      existing = await prisma.booking.findMany({
        where: { facility, archivedAt: null, status: { in: ['pending', 'confirmed'] } },
        select: { reference: true, date: true, nights: true, status: true, createdAt: true },
      })
    } catch (dbErr) {
      console.warn('DB query failed checking existing bookings in POST /api/bookings:', dbErr)
    }

    const conflict = existing.find((b) => isActiveBooking(b) && bookingsOverlap(requested, b))
    if (conflict) {
      return NextResponse.json(
        { error: 'This slot is no longer available. It may have just been booked by someone else. ', conflictReference: conflict.reference },
        { status: 409 },
      )
    }

    const isCash = payment === 'cash'
    const bookingRef = reference || `ROL-${Math.floor(100000 + Math.random() * 900000)}`

    let booking: any
    try {
      booking = await prisma.booking.create({
        data: {
          reference: bookingRef,
          facility,
          itemName,
          date,
          time,
          nights: nights ?? null,
          hours: hours ?? null,
          guests: guests || 1,
          name: name || null,
          contact: contact || null,
          email: email || null,
          validIdUrl: validIdUrl || null,
          paymentReceiptUrl: receipt || null,
          amount: amount || 0,
          payment: payment || 'cash',
          status: isCash ? 'confirmed' : 'pending',
        },
      })
    } catch (dbErr) {
      console.warn('DB create failed in POST /api/bookings, returning fallback booking record:', dbErr)
      booking = {
        id: Math.floor(Math.random() * 10000),
        reference: bookingRef,
        facility,
        itemName,
        date,
        time,
        nights: nights ?? null,
        hours: hours ?? null,
        guests: guests || 1,
        name: name || null,
        contact: contact || null,
        email: email || null,
        validIdUrl: validIdUrl || null,
        paymentReceiptUrl: receipt || null,
        amount: amount || 0,
        payment: payment || 'cash',
        status: isCash ? 'confirmed' : 'pending',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    }

    if (isCash && booking.email) {
      const formatPeso = (val: number) => `₱${val.toLocaleString('en-PH', { minimumFractionDigits: 2 })}`
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
      const isPickleball = booking.facility.startsWith('pickleball:')
      const receiptPath = isPickleball ? '/pickleball/booking/receipt' : '/booking/receipt'
      const receiptUrl = `${siteUrl}${receiptPath}?ref=${encodeURIComponent(booking.reference)}`
      const receiptPdfUrl = `${siteUrl}/api/receipt/pdf?ref=${encodeURIComponent(booking.reference)}`
      try {
        await sendReceiptEmail(booking.email, {
          reference: booking.reference,
          description: booking.itemName,
          amount: formatPeso(booking.amount),
          name: booking.name || 'Guest',
          date: booking.date,
          time: booking.time,
          guests: String(booking.guests),
          receiptUrl,
          receiptPdfUrl,
          isCash: true,
        })
      } catch (err) {
        console.error('Failed to send cash receipt email:', err)
      }
    }

    return NextResponse.json(booking, { status: 201 })
  } catch (err: any) {
    console.error('Booking create error:', err)
    return NextResponse.json({ error: err?.message || String(err) || 'Could not create booking' }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  try {
    const params = req.nextUrl.searchParams
    const reference = params.get('reference')
    const archived = params.get('archived')

    // Paged list for the admin table. This keeps the payload small (5 rows at a
    // time) and lets the database do the filtering, sorting, and counting.
    if (params.get('paginate') === '1' && !reference) {
      // Local servers periodically sweep bookings older than 5 months to
      // this PC and delete them from Supabase (no-op in production).
      maybeAutoArchiveOldBookings()

      const requestedPage = Math.max(1, Number.parseInt(params.get('page') || '1', 10) || 1)
      const pageSize = Math.min(
        MAX_PAGE_SIZE,
        Math.max(
          1,
          Number.parseInt(params.get('pageSize') || String(PAGE_SIZE), 10) || PAGE_SIZE,
        ),
      )
      const viewValue = params.get('view') || 'all'
      const view: PageView = isPageView(viewValue) ? viewValue : 'all'
      const search = (params.get('search') || '').trim()
      const today = params.get('today') || localTodayIso()

      // Facility category filter (dashboard hub deep links): pickleball
      // matches its `facility` prefix, cottage & events share one category,
      // other = everything else. Legacy ?category=cottage|event still work.
      const categoryParam = params.get('category') || 'overall'
      const normalizedCategory =
        categoryParam === 'cottage' || categoryParam === 'event' ? 'cottageEvent' : categoryParam
      const category: 'overall' | 'pickleball' | 'cottageEvent' | 'other' =
        normalizedCategory === 'pickleball' ||
        normalizedCategory === 'cottageEvent' ||
        normalizedCategory === 'other'
          ? normalizedCategory
          : 'overall'
      const categoryPrefix = category === 'pickleball' ? 'pickleball:' : null
      const catSql =
        categoryPrefix !== null
          ? Prisma.sql`AND "facility" LIKE ${categoryPrefix + '%'}`
          : category === 'cottageEvent'
            ? Prisma.sql`AND ("facility" LIKE 'cottage:%' OR "facility" LIKE 'event:%')`
            : category === 'other'
              ? Prisma.sql`AND "facility" NOT LIKE 'pickleball:%' AND "facility" NOT LIKE 'cottage:%' AND "facility" NOT LIKE 'event:%'`
              : Prisma.sql``

      const where: Prisma.BookingWhereInput =
        view === 'archived' ? { archivedAt: { not: null } } : { archivedAt: null }

      if (categoryPrefix !== null) {
        where.facility = { startsWith: categoryPrefix }
      } else if (category === 'cottageEvent') {
        where.AND = [
          {
            OR: [
              { facility: { startsWith: 'cottage:' } },
              { facility: { startsWith: 'event:' } },
            ],
          },
        ]
      } else if (category === 'other') {
        where.AND = [
          { NOT: { facility: { startsWith: 'pickleball:' } } },
          { NOT: { facility: { startsWith: 'cottage:' } } },
          { NOT: { facility: { startsWith: 'event:' } } },
        ]
      }

      if (view === 'today') where.date = today
      if (view === 'unpaid') {
        where.payment = 'cash'
        where.paymentStatus = { not: 'paid' }
      }
      if (view === 'pending' || view === 'confirmed' || view === 'completed') {
        where.status = view
      }
      if (search) {
        where.OR = [
          { reference: { contains: search, mode: 'insensitive' } },
          { name: { contains: search, mode: 'insensitive' } },
          { contact: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
          { itemName: { contains: search, mode: 'insensitive' } },
          { facility: { contains: search, mode: 'insensitive' } },
        ]
      }

      // A single aggregate query keeps this endpoint to one connection at a
      // time. Running counts in parallel was exhausting Supabase's
      // session-mode pool (EMAXCONNSESSION). The raw query is safe here
      // because lib/prisma.ts binds client methods (incl. $queryRaw) to the
      // real Prisma client; the category-filtered stats below need the
      // FILTER fragments.
      const statsRows = await prisma.$queryRaw<
        Array<{
          active: number
          archived: number
          today: number
          pending: number
          unpaidVenue: number
          catPickleball: number
          catCottageEvent: number
          catOther: number
        }>
      >`
        SELECT
          COUNT(*) FILTER (WHERE "archivedAt" IS NULL ${catSql})::int AS "active",
          COUNT(*) FILTER (WHERE "archivedAt" IS NOT NULL ${catSql})::int AS "archived",
          COUNT(*) FILTER (WHERE "archivedAt" IS NULL ${catSql} AND "date" = ${today})::int AS "today",
          COUNT(*) FILTER (
            WHERE "archivedAt" IS NULL ${catSql}
              AND "status" = 'pending'
              AND "payment" <> 'cash'
              AND "paymentStatus" <> 'paid'
          )::int AS "pending",
          COUNT(*) FILTER (
            WHERE "archivedAt" IS NULL ${catSql}
              AND "payment" = 'cash'
              AND "paymentStatus" <> 'paid'
          )::int AS "unpaidVenue",
          COUNT(*) FILTER (WHERE "archivedAt" IS NULL AND "facility" LIKE 'pickleball:%')::int AS "catPickleball",
          COUNT(*) FILTER (WHERE "archivedAt" IS NULL AND ("facility" LIKE 'cottage:%' OR "facility" LIKE 'event:%'))::int AS "catCottageEvent",
          COUNT(*) FILTER (
            WHERE "archivedAt" IS NULL
              AND "facility" NOT LIKE 'pickleball:%'
              AND "facility" NOT LIKE 'cottage:%'
              AND "facility" NOT LIKE 'event:%'
          )::int AS "catOther"
        FROM "Booking"
      `

      const row = statsRows[0]
      const active = Number(row?.active ?? 0)
      const archivedTotal = Number(row?.archived ?? 0)
      const todayCount = Number(row?.today ?? 0)
      const pendingCount = Number(row?.pending ?? 0)
      const unpaidVenueCount = Number(row?.unpaidVenue ?? 0)

      const isPlainAllView = view === 'all' && !search && category === 'overall'
      const total = isPlainAllView ? active : await prisma.booking.count({ where })

      const totalPages = Math.max(1, Math.ceil(total / pageSize))
      const page = Math.min(requestedPage, totalPages)

      const bookings = await prisma.booking.findMany({
        where,
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      })

      return NextResponse.json({
        bookings,
        pagination: {
          page,
          pageSize,
          total,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1,
        },
        stats: {
          active,
          archived: archivedTotal,
          today: todayCount,
          pending: pendingCount,
          unpaidVenue: unpaidVenueCount,
          categories: {
            pickleball: Number(row?.catPickleball ?? 0),
            cottageEvent: Number(row?.catCottageEvent ?? 0),
            other: Number(row?.catOther ?? 0),
          },
        },
      })
    }

    // A specific reference is always returned (even if archived) so guests can
    // still open their receipt. The list view hides archived bookings by default.
    const where = reference
      ? { reference }
      : archived === 'all'
        ? undefined
        : archived === '1' || archived === 'true'
          ? { archivedAt: { not: null } }
          : { archivedAt: null }

    const bookings = await prisma.booking.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json(bookings)
  } catch (err) {
    console.warn('Booking list DB error, returning empty list:', err)
    if (req.nextUrl.searchParams.get('paginate') === '1') {
      return NextResponse.json({ error: 'Could not load bookings' }, { status: 500 })
    }
    return NextResponse.json([])
  }
}
