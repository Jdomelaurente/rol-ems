/**
 * Centralized Pickleball Service Layer
 * 
 * Manages all backend business logic, database queries, and synchronization
 * between Supabase relational tables and the Pickleball state cache.
 */

import { prisma } from '@/lib/prisma'
import {
  courts as defaultCourts,
  initialPaddles,
  initialPaddleRentals,
  openPlaySessions as defaultOpenPlaySessions,
  tournaments as defaultTournaments,
  bracketMatches as defaultBracketMatches,
  reservations as defaultReservations,
  initialAIQueuePlayers,
  initialMiniMatches,
  initialPlayerStats,
  initialCoaches,
  initialCoachingBookings,
  type Court,
  type Reservation,
  type OpenPlaySession,
  type Paddle,
  type PaddleRental,
  type Tournament,
  type BracketMatch,
  type MiniMatch,
  type AIQueuePlayer,
  type PlayerStat,
  type Coach,
  type CoachingBooking,
} from '@/lib/data'

const STATE_KEY = 'main'

// ─── STATE LOAD & SYNC ────────────────────────────────────────────────────────

export async function getPickleballStateDocument(): Promise<any> {
  try {
    const row = await prisma.pickleballState.findUnique({ where: { key: STATE_KEY } })
    if (row && row.data && typeof row.data === 'object') {
      const data = row.data as any
      if (!Array.isArray(data.paddles) || data.paddles.length === 0) {
        data.paddles = initialPaddles
      }
      if (!Array.isArray(data.paddleRentals)) {
        data.paddleRentals = initialPaddleRentals
      }
      return data
    }
  } catch (error) {
    console.warn('Prisma query failed in getPickleballStateDocument, using empty default:', error)
  }

  return {
    paddles: initialPaddles,
    paddleRentals: initialPaddleRentals,
    openPlaySessions: [],
    tournaments: [],
    bracketMatches: [],
    reservations: [],
    aiQueuePlayers: [],
    miniMatches: [],
    playerStats: [],
    rouletteResults: [],
    liveMatches: [],
    clubTeams: [],
    courtOverrides: {},
    coaches: initialCoaches,
    coachingBookings: [],
    queuePairs: [],
    queueMatchups: [],
    opponentHistory: [],
  }
}

/**
 * Completely empties all Pickleball database tables and state collections.
 * Preserves AdminUser and AdminSession credentials so Super Admin remains active.
 */
export async function emptyPickleballData(): Promise<{ success: boolean; message: string }> {
  const emptyState = {
    paddles: [],
    paddleRentals: [],
    openPlaySessions: [],
    tournaments: [],
    bracketMatches: [],
    reservations: [],
    aiQueuePlayers: [],
    miniMatches: [],
    playerStats: [],
    rouletteResults: [],
    liveMatches: [],
    clubTeams: [],
    courtOverrides: {},
    coaches: [],
    coachingBookings: [],
    queuePairs: [],
    queueMatchups: [],
    opponentHistory: [],
  }

  try {
    // 1. Delete all relational pickleball records
    await prisma.pickleballCoachingBooking.deleteMany({}).catch(() => {})
    await prisma.pickleballCoach.deleteMany({}).catch(() => {})
    await prisma.pickleballReservation.deleteMany({}).catch(() => {})
    await prisma.pickleballPaddleRental.deleteMany({}).catch(() => {})
    await prisma.pickleballMatch.deleteMany({}).catch(() => {})
    await prisma.pickleballTournament.deleteMany({}).catch(() => {})
    await prisma.pickleballPlayer.deleteMany({}).catch(() => {})
    await prisma.pickleballPaddle.deleteMany({}).catch(() => {})
    await prisma.pickleballOpenPlaySession.deleteMany({}).catch(() => {})
    await prisma.pickleballTransaction.deleteMany({}).catch(() => {})

    // 2. Remove pickleball bookings from Booking table
    await prisma.booking.deleteMany({
      where: {
        OR: [
          { facility: { contains: 'pickleball', mode: 'insensitive' } },
          { itemName: { contains: 'court', mode: 'insensitive' } },
        ],
      },
    }).catch(() => {})

    // 3. Reset Courts status back to available
    await prisma.pickleballCourt.updateMany({
      data: { status: 'available' },
    }).catch(() => {})

    // 4. Reset PickleballState document to clean empty collections
    await prisma.pickleballState.upsert({
      where: { key: STATE_KEY },
      update: { data: emptyState },
      create: { key: STATE_KEY, data: emptyState },
    })

    return {
      success: true,
      message: 'All Pickleball database records, tables, and state have been emptied successfully.',
    }
  } catch (error: any) {
    console.error('Error emptying pickleball data:', error)
    return {
      success: false,
      message: error?.message || 'Failed to empty database records.',
    }
  }
}

export async function savePickleballStateDocument(data: any): Promise<any> {
  try {
    const row = await prisma.pickleballState.upsert({
      where: { key: STATE_KEY },
      update: { data },
      create: { key: STATE_KEY, data },
    })

    // Non-blocking background relational synchronization
    syncRelationalTables(data).catch((err) =>
      console.warn('Background syncRelationalTables error:', err?.message)
    )

    return row.data
  } catch (error) {
    console.warn('Prisma query failed in savePickleballStateDocument:', error)
    return data
  }
}

/**
 * Synchronizes unified Pickleball state into individual Supabase PostgreSQL relational tables.
 * Ensures all actions from the public website or admin suite are stored in relational records.
 */
export async function syncRelationalTables(data: any): Promise<void> {
  if (!data || typeof data !== 'object') return

  try {
    // 1. Synchronize Courts
    if (data.courtOverrides && typeof data.courtOverrides === 'object') {
      for (const [courtId, status] of Object.entries(data.courtOverrides)) {
        if (typeof status === 'string') {
          await prisma.pickleballCourt.upsert({
            where: { id: courtId },
            update: { status },
            create: {
              id: courtId,
              name: courtId.replace('-', ' ').toUpperCase(),
              courtNumber: parseInt(courtId.replace(/\D/g, ''), 10) || 1,
              status,
            },
          }).catch((err) => console.warn(`Court sync warning (${courtId}):`, err?.message))
        }
      }
    }

    // 2. Synchronize Reservations & Booking Table
    if (Array.isArray(data.reservations)) {
      for (const r of data.reservations) {
        if (r && (r.id || r.bookingId)) {
          const resId = r.id || `res-${r.bookingId}`
          const bookingRef = r.bookingId || resId
          await prisma.pickleballReservation.upsert({
            where: { id: resId },
            update: {
              court: r.court || 'Court 1',
              customerName: r.customerName || 'Guest',
              customerPhone: r.customerPhone || null,
              customerEmail: r.customerEmail || null,
              validIdUrl: r.validIdUrl || null,
              paymentReceiptUrl: r.paymentReceiptUrl || r.validIdUrl || null,
              date: r.date || new Date().toISOString().split('T')[0],
              time: r.time || '8:00 AM',
              duration: typeof r.duration === 'number' ? r.duration : 1,
              players: typeof r.players === 'number' ? r.players : 2,
              paddleRentalId: r.paddleRentalId || null,
              paddleRentalName: r.paddleRentalName || null,
              paymentMethod: r.paymentMethod || 'Pay at Venue',
              paymentStatus: r.paymentStatus || 'pending',
              bookingStatus: r.bookingStatus || 'confirmed',
              total: typeof r.total === 'number' ? r.total : 0,
            },
            create: {
              id: resId,
              bookingReference: bookingRef,
              court: r.court || 'Court 1',
              customerName: r.customerName || 'Guest',
              customerPhone: r.customerPhone || null,
              customerEmail: r.customerEmail || null,
              validIdUrl: r.validIdUrl || null,
              paymentReceiptUrl: r.paymentReceiptUrl || r.validIdUrl || null,
              date: r.date || new Date().toISOString().split('T')[0],
              time: r.time || '8:00 AM',
              duration: typeof r.duration === 'number' ? r.duration : 1,
              players: typeof r.players === 'number' ? r.players : 2,
              paddleRentalId: r.paddleRentalId || null,
              paddleRentalName: r.paddleRentalName || null,
              paymentMethod: r.paymentMethod || 'Pay at Venue',
              paymentStatus: r.paymentStatus || 'pending',
              bookingStatus: r.bookingStatus || 'confirmed',
              total: typeof r.total === 'number' ? r.total : 0,
            },
          }).catch((err) => console.warn(`Reservation sync warning (${resId}):`, err?.message))

          // Transaction audit record
          if (r.total > 0) {
            await prisma.pickleballTransaction.upsert({
              where: { reference: bookingRef },
              update: {
                paymentStatus: r.paymentStatus === 'paid' ? 'completed' : 'pending',
                amount: r.total,
              },
              create: {
                id: `tx-${bookingRef}`,
                reference: bookingRef,
                type: 'court_booking',
                amount: r.total,
                paymentMethod: (r.paymentMethod || 'cash').toLowerCase(),
                paymentStatus: r.paymentStatus === 'paid' ? 'completed' : 'pending',
                description: `Court Booking: ${r.court} (${r.date} ${r.time})`,
                customerName: r.customerName || 'Guest',
                customerEmail: r.customerEmail || null,
              },
            }).catch((err) => console.warn(`Transaction sync warning (${bookingRef}):`, err?.message))
          }
        }
      }
    }

    // 3. Synchronize Paddles Inventory
    if (Array.isArray(data.paddles)) {
      const activeIds = data.paddles.map((p: any) => p.id).filter(Boolean)
      if (activeIds.length > 0) {
        await prisma.pickleballPaddle.deleteMany({
          where: { id: { notIn: activeIds } },
        }).catch(() => {})
      }

      for (const pad of data.paddles) {
        if (pad && pad.id && pad.name) {
          await prisma.pickleballPaddle.upsert({
            where: { id: pad.id },
            update: {
              name: pad.name,
              brand: pad.brand || 'Pro Series',
              model: pad.model || '',
              type: pad.type || 'Control',
              price: pad.price || 150,
              condition: pad.condition || 'Excellent',
              availability: pad.availability || 'Available',
              totalQuantity: pad.totalQuantity || 1,
              quantityAvailable: pad.quantityAvailable !== undefined ? pad.quantityAvailable : 1,
              rentalDuration: pad.rentalDuration || '2 Hours / Session',
              notes: pad.notes || '',
            },
            create: {
              id: pad.id,
              name: pad.name,
              brand: pad.brand || 'Pro Series',
              model: pad.model || '',
              type: pad.type || 'Control',
              price: pad.price || 150,
              condition: pad.condition || 'Excellent',
              availability: pad.availability || 'Available',
              totalQuantity: pad.totalQuantity || 1,
              quantityAvailable: pad.quantityAvailable !== undefined ? pad.quantityAvailable : 1,
              rentalDuration: pad.rentalDuration || '2 Hours / Session',
              notes: pad.notes || '',
            },
          }).catch((err) => console.warn(`Paddle sync warning (${pad.id}):`, err?.message))
        }
      }
    }

    // 4. Synchronize Paddle Rentals
    if (Array.isArray(data.paddleRentals)) {
      for (const pr of data.paddleRentals) {
        if (pr && pr.id) {
          const paddleId = pr.paddleId || (data.paddles && data.paddles[0]?.id) || 'pad-01'
          // Ensure parent paddle exists
          await prisma.pickleballPaddle.upsert({
            where: { id: paddleId },
            update: {},
            create: {
              id: paddleId,
              name: pr.paddleName || 'Standard Carbon Paddle',
              brand: 'Pro Series',
              type: 'Control',
              price: pr.totalPrice || pr.totalFee || 150,
              totalQuantity: 5,
              quantityAvailable: 4,
            },
          }).catch(() => {})

          await prisma.pickleballPaddleRental.upsert({
            where: { id: pr.id },
            update: {
              paddleId,
              paddleName: pr.paddleName || 'Paddle',
              customerName: pr.renterName || pr.customerName || 'Customer',
              customerContact: pr.renterContact || pr.customerContact || null,
              quantity: pr.quantity || 1,
              courtAssigned: pr.courtAssigned || pr.courtOrSession || null,
              rentedAt: pr.rentedAt || new Date().toISOString(),
              returnDue: pr.returnDue || pr.duration || '2 Hours',
              returnedAt: pr.returnedAt || (pr.status === 'Returned' ? new Date().toISOString() : null),
              status: pr.status || 'Active',
              totalFee: pr.totalPrice || pr.totalFee || 150,
              paymentStatus: pr.paymentStatus || 'pending',
            },
            create: {
              id: pr.id,
              paddleId,
              paddleName: pr.paddleName || 'Paddle',
              customerName: pr.renterName || pr.customerName || 'Customer',
              customerContact: pr.renterContact || pr.customerContact || null,
              quantity: pr.quantity || 1,
              courtAssigned: pr.courtAssigned || pr.courtOrSession || null,
              rentedAt: pr.rentedAt || new Date().toISOString(),
              returnDue: pr.returnDue || pr.duration || '2 Hours',
              status: pr.status || 'Active',
              totalFee: pr.totalPrice || pr.totalFee || 150,
              paymentStatus: pr.paymentStatus || 'pending',
            },
          }).catch((err) => console.warn(`PaddleRental sync warning (${pr.id}):`, err?.message))
        }
      }
    }

    // 5. Synchronize Players & Leaderboard
    const allPlayersMap = new Map<string, any>()
    if (Array.isArray(data.playerStats)) {
      data.playerStats.forEach((p: any) => {
        if (p && p.name) allPlayersMap.set(p.name.toLowerCase().trim(), p)
      })
    }
    if (Array.isArray(data.aiQueuePlayers)) {
      data.aiQueuePlayers.forEach((qp: any) => {
        if (qp && qp.name) {
          const key = qp.name.toLowerCase().trim()
          if (!allPlayersMap.has(key)) {
            allPlayersMap.set(key, {
              id: qp.id,
              name: qp.name,
              wins: qp.wins || 0,
              losses: qp.losses || 0,
              points: qp.points || 0,
              rating: 3.5,
            })
          }
        }
      })
    }

    for (const [, player] of allPlayersMap) {
      const pId = player.id || `ply-${player.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`
      await prisma.pickleballPlayer.upsert({
        where: { id: pId },
        update: {
          name: player.name,
          wins: player.wins || 0,
          losses: player.losses || 0,
          points: player.points || 0,
          rating: player.rating || 3.5,
        },
        create: {
          id: pId,
          name: player.name,
          skillLevel: (player.rating || 3.5) >= 4.5 ? 'Pro' : (player.rating || 3.5) >= 4.0 ? 'Advanced' : 'Intermediate',
          rating: player.rating || 3.5,
          wins: player.wins || 0,
          losses: player.losses || 0,
          points: player.points || 0,
        },
      }).catch((err) => console.warn(`Player sync warning (${pId}):`, err?.message))
    }

    // 6. Synchronize Open Play Sessions
    if (Array.isArray(data.openPlaySessions)) {
      for (const ops of data.openPlaySessions) {
        if (ops && ops.id) {
          await prisma.pickleballOpenPlaySession.upsert({
            where: { id: ops.id },
            update: {
              court: ops.court || 'Court 1',
              date: ops.date || new Date().toISOString().split('T')[0],
              dayOfWeek: ops.dayOfWeek || null,
              startTime: ops.startTime || '5:00 PM',
              endTime: ops.endTime || '8:00 PM',
              maxPlayers: ops.maxPlayers || 16,
              registeredCount: (ops.players || []).length,
              queueCount: (ops.queue || []).length,
              status: ops.status || 'upcoming',
              isRegistrationOpen: ops.isRegistrationOpen !== false,
              isQueueOpen: ops.isQueueOpen !== false,
              price: ops.price || 150,
            },
            create: {
              id: ops.id,
              court: ops.court || 'Court 1',
              date: ops.date || new Date().toISOString().split('T')[0],
              dayOfWeek: ops.dayOfWeek || null,
              startTime: ops.startTime || '5:00 PM',
              endTime: ops.endTime || '8:00 PM',
              maxPlayers: ops.maxPlayers || 16,
              registeredCount: (ops.players || []).length,
              queueCount: (ops.queue || []).length,
              status: ops.status || 'upcoming',
              isRegistrationOpen: ops.isRegistrationOpen !== false,
              isQueueOpen: ops.isQueueOpen !== false,
              price: ops.price || 150,
            },
          }).catch((err) => console.warn(`OpenPlay sync warning (${ops.id}):`, err?.message))
        }
      }
    }

    // 7. Synchronize Tournaments
    if (Array.isArray(data.tournaments)) {
      for (const t of data.tournaments) {
        if (t && t.id) {
          await prisma.pickleballTournament.upsert({
            where: { id: t.id },
            update: {
              name: t.name,
              format: t.format || 'pairing',
              type: t.type || 'Open Category',
              date: t.date || new Date().toISOString().split('T')[0],
              time: t.time || '8:00 AM',
              location: t.location || 'ROL-EMS Resort – Courts 1 & 2',
              registrationFee: t.registrationFee || 500,
              maxTeams: t.maxTeams || 16,
              prizePool: t.prizePool || '₱10,000 Cash Pool',
              status: t.status || 'upcoming',
              published: t.published !== false,
              championPair: t.championPairName || null,
            },
            create: {
              id: t.id,
              name: t.name,
              format: t.format || 'pairing',
              type: t.type || 'Open Category',
              date: t.date || new Date().toISOString().split('T')[0],
              time: t.time || '8:00 AM',
              location: t.location || 'ROL-EMS Resort – Courts 1 & 2',
              registrationFee: t.registrationFee || 500,
              maxTeams: t.maxTeams || 16,
              prizePool: t.prizePool || '₱10,000 Cash Pool',
              status: t.status || 'upcoming',
              published: t.published !== false,
              championPair: t.championPairName || null,
            },
          }).catch((err) => console.warn(`Tournament sync warning (${t.id}):`, err?.message))
        }
      }
    }

    // 8. Synchronize Matches
    if (Array.isArray(data.miniMatches)) {
      for (const mm of data.miniMatches) {
        if (mm && mm.id && mm.team1 && mm.team2) {
          await prisma.pickleballMatch.upsert({
            where: { id: mm.id },
            update: {
              matchType: 'mini-match',
              round: mm.round || 'Mini Match',
              court: mm.court || 'court-1',
              date: mm.date || new Date().toISOString().split('T')[0],
              time: mm.time || '6:00 PM',
              status: mm.status || 'scheduled',
              team1: mm.team1,
              team2: mm.team2,
              team1Score: mm.score1 !== undefined ? mm.score1 : mm.team1Score || 0,
              team2Score: mm.score2 !== undefined ? mm.score2 : mm.team2Score || 0,
              winnerName: mm.winner || mm.winnerName || null,
            },
            create: {
              id: mm.id,
              matchType: 'mini-match',
              round: mm.round || 'Mini Match',
              court: mm.court || 'court-1',
              date: mm.date || new Date().toISOString().split('T')[0],
              time: mm.time || '6:00 PM',
              status: mm.status || 'scheduled',
              team1: mm.team1,
              team2: mm.team2,
              team1Score: mm.score1 !== undefined ? mm.score1 : mm.team1Score || 0,
              team2Score: mm.score2 !== undefined ? mm.score2 : mm.team2Score || 0,
              winnerName: mm.winner || mm.winnerName || null,
            },
          }).catch((err) => console.warn(`MiniMatch sync warning (${mm.id}):`, err?.message))
        }
      }
    }

    if (Array.isArray(data.bracketMatches)) {
      for (const bm of data.bracketMatches) {
        if (bm && bm.id) {
          await prisma.pickleballMatch.upsert({
            where: { id: bm.id },
            update: {
              tournamentId: bm.tournamentId || null,
              matchType: 'tournament',
              round: bm.round || 'Round 1',
              court: bm.court || 'court-1',
              date: bm.date || new Date().toISOString().split('T')[0],
              time: bm.time || '9:00 AM',
              status: bm.status || 'scheduled',
              team1: bm.team1 || 'TBD',
              team2: bm.team2 || 'TBD',
              team1Score: bm.score1 || 0,
              team2Score: bm.score2 || 0,
              winnerName: bm.winner || null,
              nextMatchId: bm.nextMatchId || null,
            },
            create: {
              id: bm.id,
              tournamentId: bm.tournamentId || null,
              matchType: 'tournament',
              round: bm.round || 'Round 1',
              court: bm.court || 'court-1',
              date: bm.date || new Date().toISOString().split('T')[0],
              time: bm.time || '9:00 AM',
              status: bm.status || 'scheduled',
              team1: bm.team1 || 'TBD',
              team2: bm.team2 || 'TBD',
              team1Score: bm.score1 || 0,
              team2Score: bm.score2 || 0,
              winnerName: bm.winner || null,
              nextMatchId: bm.nextMatchId || null,
            },
          }).catch((err) => console.warn(`BracketMatch sync warning (${bm.id}):`, err?.message))
        }
      }
    }

    if (Array.isArray(data.queueMatchups)) {
      for (const qm of data.queueMatchups) {
        if (qm && qm.id) {
          const team1Label = qm.pairA ? `Pair #${qm.pairA.pairNumber} (${qm.pairA.player1} & ${qm.pairA.player2})` : 'Team A'
          const team2Label = qm.pairB ? `Pair #${qm.pairB.pairNumber} (${qm.pairB.player1} & ${qm.pairB.player2})` : 'Team B'
          await prisma.pickleballMatch.upsert({
            where: { id: qm.id },
            update: {
              matchType: 'queue-match',
              round: `Match ${qm.matchNumber}`,
              court: qm.court || 'Court 1',
              date: qm.date || new Date().toISOString().split('T')[0],
              time: qm.time || '6:00 PM',
              status: qm.status || 'waiting',
              team1: team1Label,
              team2: team2Label,
              team1Score: qm.team1Score || 0,
              team2Score: qm.team2Score || 0,
              winnerName: qm.winnerName || null,
            },
            create: {
              id: qm.id,
              matchType: 'queue-match',
              round: `Match ${qm.matchNumber}`,
              court: qm.court || 'Court 1',
              date: qm.date || new Date().toISOString().split('T')[0],
              time: qm.time || '6:00 PM',
              status: qm.status || 'waiting',
              team1: team1Label,
              team2: team2Label,
              team1Score: qm.team1Score || 0,
              team2Score: qm.team2Score || 0,
              winnerName: qm.winnerName || null,
            },
          }).catch((err) => console.warn(`QueueMatchup sync warning (${qm.id}):`, err?.message))
        }
      }
    }

    // 9. Synchronize Coaches
    if (Array.isArray(data.coaches)) {
      for (const c of data.coaches) {
        if (c && c.id && c.name) {
          await prisma.pickleballCoach.upsert({
            where: { id: c.id },
            update: {
              name: c.name,
              sport: c.sport || 'Pickleball',
              title: c.title || 'Coach',
              avatar: c.avatar || null,
              bio: c.bio || null,
              rating: typeof c.rating === 'number' ? c.rating : 4.8,
              hourlyRate: typeof c.hourlyRate === 'number' ? c.hourlyRate : 450,
              experienceYears: typeof c.experienceYears === 'number' ? c.experienceYears : 5,
              availableDays: c.availableDays || null,
              timeSlots: c.timeSlots || null,
              packages: c.packages || null,
            },
            create: {
              id: c.id,
              name: c.name,
              sport: c.sport || 'Pickleball',
              title: c.title || 'Coach',
              avatar: c.avatar || null,
              bio: c.bio || null,
              rating: typeof c.rating === 'number' ? c.rating : 4.8,
              hourlyRate: typeof c.hourlyRate === 'number' ? c.hourlyRate : 450,
              experienceYears: typeof c.experienceYears === 'number' ? c.experienceYears : 5,
              availableDays: c.availableDays || null,
              timeSlots: c.timeSlots || null,
              packages: c.packages || null,
            },
          }).catch((err) => console.warn(`Coach sync warning (${c.id}):`, err?.message))
        }
      }
    }

    // 10. Synchronize Coaching Bookings
    if (Array.isArray(data.coachingBookings)) {
      for (const cb of data.coachingBookings) {
        if (cb && cb.id && cb.coachId && cb.playerName) {
          await prisma.pickleballCoachingBooking.upsert({
            where: { id: cb.id },
            update: {
              coachId: cb.coachId,
              coachName: cb.coachName || 'Coach',
              playerName: cb.playerName,
              playerContact: cb.playerContact || null,
              sport: cb.sport || 'Pickleball',
              date: cb.date || new Date().toISOString().split('T')[0],
              time: cb.time || '8:00 AM',
              packageName: cb.packageName || 'Standard 1-Hour Session',
              totalPrice: typeof cb.totalPrice === 'number' ? cb.totalPrice : 450,
              status: cb.status || 'confirmed',
              notes: cb.notes || null,
            },
            create: {
              id: cb.id,
              coachId: cb.coachId,
              coachName: cb.coachName || 'Coach',
              playerName: cb.playerName,
              playerContact: cb.playerContact || null,
              sport: cb.sport || 'Pickleball',
              date: cb.date || new Date().toISOString().split('T')[0],
              time: cb.time || '8:00 AM',
              packageName: cb.packageName || 'Standard 1-Hour Session',
              totalPrice: typeof cb.totalPrice === 'number' ? cb.totalPrice : 450,
              status: cb.status || 'confirmed',
              notes: cb.notes || null,
            },
          }).catch((err) => console.warn(`CoachingBooking sync warning (${cb.id}):`, err?.message))
        }
      }
    }
  } catch (err: any) {
    console.warn('syncRelationalTables unexpected error:', err?.message)
  }
}

// ─── COURTS MANAGEMENT ────────────────────────────────────────────────────────

export async function getCourts(): Promise<Court[]> {
  try {
    const dbCourts = await prisma.pickleballCourt.findMany({ orderBy: { courtNumber: 'asc' } })
    if (dbCourts.length > 0) {
      return dbCourts.map((c) => ({
        id: c.id,
        name: c.name,
        detail: `${c.surface} · ${c.hasLights ? 'LED Lighting' : 'Regulation Net'}`,
        price: `₱${c.hourlyRate}/hr`,
        status: c.status as any,
      }))
    }
  } catch (err) {
    console.warn('Failed to load courts from DB table:', err)
  }
  return defaultCourts
}

export async function updateCourtStatus(courtId: string, status: string): Promise<boolean> {
  try {
    await prisma.pickleballCourt.upsert({
      where: { id: courtId },
      update: { status },
      create: {
        id: courtId,
        name: courtId.replace('-', ' ').toUpperCase(),
        courtNumber: parseInt(courtId.replace(/\D/g, ''), 10) || 1,
        status,
      },
    })
  } catch (err) {
    console.warn('Could not update court status in DB:', err)
  }

  // Also update in state document overrides
  const state = await getPickleballStateDocument()
  const overrides = state.courtOverrides || {}
  overrides[courtId] = status
  state.courtOverrides = overrides
  await savePickleballStateDocument(state)

  return true
}

// ─── RESERVATIONS & BOOKINGS ──────────────────────────────────────────────────

export async function getReservations(): Promise<Reservation[]> {
  try {
    const dbRes = await prisma.pickleballReservation.findMany({
      orderBy: { createdAt: 'desc' },
    })
    if (dbRes.length > 0) {
      return dbRes.map((r) => ({
        id: r.id,
        bookingId: r.bookingReference || r.id,
        court: r.court,
        customerName: r.customerName,
        customerPhone: r.customerPhone || undefined,
        customerEmail: r.customerEmail || undefined,
        validIdUrl: r.validIdUrl || undefined,
        paymentReceiptUrl: r.paymentReceiptUrl || r.validIdUrl || undefined,
        date: r.date,
        time: r.time,
        duration: r.duration,
        players: r.players,
        paddleRentalId: r.paddleRentalId || undefined,
        paddleRentalName: r.paddleRentalName || undefined,
        paymentMethod: r.paymentMethod as any,
        paymentStatus: r.paymentStatus as any,
        bookingStatus: r.bookingStatus as any,
        total: r.total,
      }))
    }
  } catch (err) {
    console.warn('Failed to load reservations from DB table:', err)
  }

  const state = await getPickleballStateDocument()
  return state.reservations || []
}

export async function createReservation(resData: Partial<Reservation>): Promise<Reservation> {
  const newId = `res-${Date.now().toString(36)}`
  const bookingRef = resData.bookingId || `ROL-PB-${Math.floor(100000 + Math.random() * 900000)}`

  const newReservation: Reservation = {
    id: newId,
    bookingId: bookingRef,
    court: resData.court || 'Court 1',
    customerName: resData.customerName || 'Guest Player',
    customerPhone: resData.customerPhone,
    customerEmail: resData.customerEmail,
    validIdUrl: resData.validIdUrl || resData.paymentReceiptUrl,
    paymentReceiptUrl: resData.paymentReceiptUrl,
    date: resData.date || new Date().toISOString().split('T')[0],
    time: resData.time || '8:00 AM',
    duration: resData.duration || 1,
    players: resData.players || 2,
    paddleRentalId: resData.paddleRentalId,
    paddleRentalName: resData.paddleRentalName,
    paymentMethod: (resData.paymentMethod as any) || 'Pay at Venue',
    paymentStatus: resData.paymentStatus || 'pending',
    bookingStatus: resData.bookingStatus || 'confirmed',
    total: resData.total || 300,
  }

  // 1. Save in state document
  const state = await getPickleballStateDocument()
  state.reservations = [newReservation, ...(state.reservations || [])]
  await savePickleballStateDocument(state)

  // 2. Persist to DB tables (PickleballReservation and Booking)
  try {
    await prisma.pickleballReservation.create({
      data: {
        id: newId,
        bookingReference: bookingRef,
        court: newReservation.court,
        customerName: newReservation.customerName,
        customerPhone: newReservation.customerPhone,
        customerEmail: newReservation.customerEmail,
        validIdUrl: newReservation.validIdUrl,
        paymentReceiptUrl: newReservation.paymentReceiptUrl,
        date: newReservation.date,
        time: newReservation.time,
        duration: newReservation.duration,
        players: newReservation.players,
        paddleRentalId: newReservation.paddleRentalId,
        paddleRentalName: newReservation.paddleRentalName,
        paymentMethod: newReservation.paymentMethod,
        paymentStatus: newReservation.paymentStatus,
        bookingStatus: newReservation.bookingStatus,
        total: newReservation.total,
      },
    })
  } catch (err) {
    console.warn('DB create pickleballReservation error (non-fatal):', err)
  }

  // 3. Log transaction
  await logTransaction({
    reference: bookingRef,
    type: 'court_booking',
    amount: newReservation.total,
    paymentMethod: newReservation.paymentMethod.toLowerCase(),
    paymentStatus: newReservation.paymentStatus === 'paid' ? 'completed' : 'pending',
    description: `Court Booking: ${newReservation.court} (${newReservation.date} ${newReservation.time})`,
    customerName: newReservation.customerName,
    customerEmail: newReservation.customerEmail,
  })

  return newReservation
}

export async function updateReservation(id: string, updates: Partial<Reservation>): Promise<Reservation | null> {
  const state = await getPickleballStateDocument()
  let updatedRes: Reservation | null = null

  state.reservations = (state.reservations || []).map((r: Reservation) => {
    if (r.id === id || r.bookingId === id) {
      updatedRes = { ...r, ...updates }
      return updatedRes
    }
    return r
  })

  await savePickleballStateDocument(state)

  // Update in DB
  try {
    await prisma.pickleballReservation.updateMany({
      where: { OR: [{ id }, { bookingReference: id }] },
      data: {
        ...(updates.court ? { court: updates.court } : {}),
        ...(updates.date ? { date: updates.date } : {}),
        ...(updates.time ? { time: updates.time } : {}),
        ...(updates.duration !== undefined ? { duration: updates.duration } : {}),
        ...(updates.customerName ? { customerName: updates.customerName } : {}),
        ...(updates.validIdUrl ? { validIdUrl: updates.validIdUrl } : {}),
        ...(updates.paymentReceiptUrl ? { paymentReceiptUrl: updates.paymentReceiptUrl } : {}),
        ...(updates.paymentStatus ? { paymentStatus: updates.paymentStatus } : {}),
        ...(updates.bookingStatus ? { bookingStatus: updates.bookingStatus } : {}),
        ...(updates.total !== undefined ? { total: updates.total } : {}),
      },
    })

    // Also sync Booking table if status or payment changed
    if (updatedRes && (updatedRes as any).bookingId) {
      await prisma.booking.updateMany({
        where: { reference: (updatedRes as any).bookingId },
        data: {
          ...(updates.bookingStatus ? { status: updates.bookingStatus } : {}),
          ...(updates.paymentStatus === 'paid' ? { status: 'confirmed' } : {}),
        },
      })
    }
  } catch (err) {
    console.warn('DB update reservation error (non-fatal):', err)
  }

  return updatedRes
}

export async function cancelReservation(id: string): Promise<boolean> {
  await updateReservation(id, { bookingStatus: 'cancelled' })
  return true
}

// ─── PLAYER MANAGEMENT ────────────────────────────────────────────────────────

export async function getPlayers(): Promise<PlayerStat[]> {
  try {
    const dbPlayers = await prisma.pickleballPlayer.findMany({
      orderBy: { points: 'desc' },
    })
    if (dbPlayers.length > 0) {
      return dbPlayers.map((p, index) => {
        const totalMatches = p.wins + p.losses
        const winRate = totalMatches > 0 ? Number(((p.wins / totalMatches) * 100).toFixed(1)) : 0
        return {
          id: p.id,
          name: p.name,
          sport: 'Pickleball',
          wins: p.wins,
          losses: p.losses,
          winRate,
          pointDiff: p.wins * 3 - p.losses * 2,
          streak: p.wins > p.losses ? 2 : 0,
          points: p.points,
          rank: index + 1,
          rating: p.rating || 3.5,
          recentMatches: [],
        }
      })
    }
  } catch (err) {
    console.warn('Failed to load players from DB table:', err)
  }

  const state = await getPickleballStateDocument()
  return state.playerStats || []
}

export async function createOrUpdatePlayer(playerData: {
  id?: string
  name: string
  email?: string
  phone?: string
  skillLevel?: string
  rating?: number
  wins?: number
  losses?: number
  points?: number
}): Promise<any> {
  const pId = playerData.id || `ply-${Date.now().toString(36)}`

  try {
    const upserted = await prisma.pickleballPlayer.upsert({
      where: { id: pId },
      update: {
        name: playerData.name,
        email: playerData.email,
        phone: playerData.phone,
        skillLevel: playerData.skillLevel,
        rating: playerData.rating,
        wins: playerData.wins,
        losses: playerData.losses,
        points: playerData.points,
      },
      create: {
        id: pId,
        name: playerData.name,
        email: playerData.email,
        phone: playerData.phone,
        skillLevel: playerData.skillLevel || 'Intermediate',
        rating: playerData.rating || 3.5,
        wins: playerData.wins || 0,
        losses: playerData.losses || 0,
        points: playerData.points || 0,
      },
    })
    return upserted
  } catch (err) {
    console.warn('DB player upsert error (non-fatal):', err)
  }

  // Update in state document
  const state = await getPickleballStateDocument()
  const stats = state.playerStats || []
  const existingIdx = stats.findIndex((p: PlayerStat) => p.name.toLowerCase() === playerData.name.toLowerCase())

  if (existingIdx >= 0) {
    stats[existingIdx] = {
      ...stats[existingIdx],
      wins: playerData.wins !== undefined ? playerData.wins : stats[existingIdx].wins,
      losses: playerData.losses !== undefined ? playerData.losses : stats[existingIdx].losses,
      points: playerData.points !== undefined ? playerData.points : stats[existingIdx].points,
      rating: playerData.rating !== undefined ? playerData.rating : stats[existingIdx].rating,
    }
  } else {
    stats.push({
      id: pId,
      name: playerData.name,
      sport: 'Pickleball',
      wins: playerData.wins || 0,
      losses: playerData.losses || 0,
      points: playerData.points || 0,
      rank: stats.length + 1,
      rating: playerData.rating || 3.5,
    })
  }

  state.playerStats = stats
  await savePickleballStateDocument(state)
  return { id: pId, ...playerData }
}

export async function deletePlayer(id: string): Promise<boolean> {
  try {
    await prisma.pickleballPlayer.delete({ where: { id } })
  } catch (err) {
    console.warn('DB delete player error:', err)
  }

  const state = await getPickleballStateDocument()
  state.playerStats = (state.playerStats || []).filter((p: PlayerStat) => p.id !== id && p.name !== id)
  state.aiQueuePlayers = (state.aiQueuePlayers || []).filter((p: AIQueuePlayer) => p.id !== id && p.name !== id)
  await savePickleballStateDocument(state)
  return true
}

// ─── PADDLE INVENTORY & RENTALS ───────────────────────────────────────────────

export async function getPaddles(): Promise<Paddle[]> {
  try {
    const dbPaddles = await prisma.pickleballPaddle.findMany({ orderBy: { name: 'asc' } })
    if (dbPaddles.length > 0) {
      return dbPaddles.map((p) => ({
        id: p.id,
        name: p.name,
        brand: p.brand,
        model: p.model || '',
        type: p.type as any,
        price: p.price,
        condition: p.condition as any,
        availability: p.availability as any,
        totalQuantity: p.totalQuantity,
        quantityAvailable: p.quantityAvailable,
        rentalDuration: p.rentalDuration || '2 Hours / Session',
        notes: p.notes || undefined,
      }))
    }
  } catch (err) {
    console.warn('Failed to load paddles from DB:', err)
  }

  const state = await getPickleballStateDocument()
  if (state.paddles && Array.isArray(state.paddles) && state.paddles.length > 0) {
    return state.paddles
  }
  return initialPaddles
}

export async function createPaddle(paddleData: Omit<Paddle, 'id'>): Promise<Paddle> {
  const newId = `pad-${Date.now().toString().slice(-4)}`
  const newPaddle: Paddle = { id: newId, ...paddleData }

  const state = await getPickleballStateDocument()
  state.paddles = [newPaddle, ...(state.paddles || [])]
  await savePickleballStateDocument(state)

  try {
    await prisma.pickleballPaddle.create({
      data: {
        id: newId,
        name: newPaddle.name,
        brand: newPaddle.brand,
        model: newPaddle.model,
        type: newPaddle.type,
        price: newPaddle.price,
        condition: newPaddle.condition,
        availability: newPaddle.availability,
        totalQuantity: newPaddle.totalQuantity,
        quantityAvailable: newPaddle.quantityAvailable,
        rentalDuration: newPaddle.rentalDuration,
        notes: newPaddle.notes,
      },
    })
  } catch (err) {
    console.warn('DB create paddle error:', err)
  }

  return newPaddle
}

export async function updatePaddle(id: string, updates: Partial<Paddle>): Promise<Paddle | null> {
  const state = await getPickleballStateDocument()
  let updatedPaddle: Paddle | null = null

  state.paddles = (state.paddles || []).map((p: Paddle) => {
    if (p.id === id) {
      updatedPaddle = { ...p, ...updates }
      return updatedPaddle
    }
    return p
  })

  await savePickleballStateDocument(state)

  try {
    await prisma.pickleballPaddle.update({
      where: { id },
      data: updates as any,
    })
  } catch (err) {
    console.warn('DB update paddle error:', err)
  }

  return updatedPaddle
}

export async function deletePaddle(id: string): Promise<boolean> {
  const state = await getPickleballStateDocument()
  state.paddles = (state.paddles || []).filter((p: Paddle) => p.id !== id)
  await savePickleballStateDocument(state)

  try {
    await prisma.pickleballPaddle.delete({ where: { id } })
  } catch (err) {
    console.warn('DB delete paddle error:', err)
  }

  return true
}

export async function getPaddleRentals(): Promise<PaddleRental[]> {
  try {
    const dbRentals = await prisma.pickleballPaddleRental.findMany({ orderBy: { createdAt: 'desc' } })
    if (dbRentals.length > 0) {
      return dbRentals.map((r) => ({
        id: r.id,
        paddleId: r.paddleId,
        paddleName: r.paddleName,
        renterName: r.customerName,
        renterContact: r.customerContact || undefined,
        attachedToType: 'Court Booking' as const,
        date: new Date().toISOString().split('T')[0],
        time: '8:00 AM',
        duration: '2 Hours',
        totalPrice: r.totalFee,
        totalFee: r.totalFee,
        quantity: r.quantity,
        customerName: r.customerName,
        courtAssigned: r.courtAssigned || 'Court 1',
        paymentMethod: 'Pay at Counter' as const,
        paymentStatus: (r.paymentStatus as any) || 'pending',
        rentedAt: r.rentedAt,
        returnDue: r.returnDue || '2 Hours',
        status: r.status as any,
      }))
    }
  } catch (err) {
    console.warn('Failed to load paddle rentals from DB:', err)
  }

  const state = await getPickleballStateDocument()
  return state.paddleRentals || []
}

export async function returnPaddleRental(rentalId: string): Promise<{ success: boolean; rental?: PaddleRental; paddle?: Paddle | null }> {
  const state = await getPickleballStateDocument()
  const rentals: PaddleRental[] = Array.isArray(state.paddleRentals) ? state.paddleRentals : []
  const found = rentals.find((r) => r.id === rentalId)

  if (!found) {
    return { success: false, paddle: null }
  }

  const updatedRental: PaddleRental = {
    ...found,
    status: 'Returned',
    returnedAt: new Date().toISOString(),
  }

  state.paddleRentals = rentals.map((r) => (r.id === rentalId ? updatedRental : r))

  let updatedPaddle: Paddle | null = null
  const paddleId = updatedRental.paddleId

  if (paddleId && Array.isArray(state.paddles)) {
    state.paddles = state.paddles.map((p: Paddle) => {
      if (p.id === paddleId) {
        const nextQty = Math.min(p.totalQuantity, p.quantityAvailable + (updatedRental.quantity || 1))
        updatedPaddle = {
          ...p,
          quantityAvailable: nextQty,
          availability: nextQty > 0 && p.availability === 'Rented' ? 'Available' : p.availability,
        }
        return updatedPaddle
      }
      return p
    })
  }

  await savePickleballStateDocument(state)

  try {
    await prisma.pickleballPaddleRental.update({
      where: { id: rentalId },
      data: {
        status: 'Returned',
        returnedAt: new Date().toISOString(),
      },
    }).catch(() => {})

    if (updatedPaddle) {
      await prisma.pickleballPaddle.update({
        where: { id: (updatedPaddle as Paddle).id },
        data: {
          quantityAvailable: (updatedPaddle as Paddle).quantityAvailable,
          availability: (updatedPaddle as Paddle).availability,
        },
      }).catch(() => {})
    }
  } catch (err) {
    console.warn('DB return paddle rental error:', err)
  }

  return { success: true, rental: updatedRental, paddle: updatedPaddle }
}

export async function updatePaddleRentalStatus(rentalId: string, status: string): Promise<boolean> {
  const state = await getPickleballStateDocument()
  if (Array.isArray(state.paddleRentals)) {
    state.paddleRentals = state.paddleRentals.map((r: PaddleRental) => {
      if (r.id === rentalId) {
        return { ...r, status: status as any }
      }
      return r
    })
  }
  await savePickleballStateDocument(state)

  try {
    await prisma.pickleballPaddleRental.update({
      where: { id: rentalId },
      data: { status },
    }).catch(() => {})
  } catch (err) {
    console.warn('DB update rental status error:', err)
  }

  return true
}

// ─── TOURNAMENTS & BRACKETS ───────────────────────────────────────────────────

export async function getTournaments(): Promise<Tournament[]> {
  const state = await getPickleballStateDocument()
  return state.tournaments || []
}

export async function createTournament(tData: Omit<Tournament, 'id' | 'registeredTeams'>): Promise<Tournament> {
  const newId = `tourn-${Date.now().toString().slice(-4)}`
  const newTourn: Tournament = {
    ...tData,
    id: newId,
    registeredTeams: 0,
    status: tData.status || 'registration-open',
    published: tData.published !== undefined ? tData.published : true,
    pairs: tData.pairs || [],
    registrationDeadline: tData.date,
    description: tData.description || 'Championship Tournament at ROL-EMS Resort',
    bannerColor: tData.bannerColor || 'from-emerald-700 to-green-900',
  }

  const state = await getPickleballStateDocument()
  state.tournaments = [newTourn, ...(state.tournaments || [])]
  await savePickleballStateDocument(state)

  try {
    await prisma.pickleballTournament.create({
      data: {
        id: newId,
        name: newTourn.name,
        format: newTourn.format,
        type: newTourn.type,
        date: newTourn.date,
        time: newTourn.time,
        location: newTourn.location,
        registrationFee: newTourn.registrationFee,
        maxTeams: newTourn.maxTeams,
        prizePool: newTourn.prizePool,
        status: newTourn.status,
        published: newTourn.published,
      },
    })
  } catch (err) {
    console.warn('DB create tournament error:', err)
  }

  return newTourn
}

export async function updateTournament(id: string, updates: Partial<Tournament>): Promise<Tournament | null> {
  const state = await getPickleballStateDocument()
  let updatedTourn: Tournament | null = null

  state.tournaments = (state.tournaments || []).map((t: Tournament) => {
    if (t.id === id) {
      updatedTourn = { ...t, ...updates }
      return updatedTourn
    }
    return t
  })

  await savePickleballStateDocument(state)

  try {
    await prisma.pickleballTournament.update({
      where: { id },
      data: {
        ...(updates.name ? { name: updates.name } : {}),
        ...(updates.type ? { type: updates.type } : {}),
        ...(updates.format ? { format: updates.format } : {}),
        ...(updates.date ? { date: updates.date } : {}),
        ...(updates.status ? { status: updates.status } : {}),
        ...(updates.published !== undefined ? { published: updates.published } : {}),
      },
    })
  } catch (err) {
    console.warn('DB update tournament error:', err)
  }

  return updatedTourn
}

export async function deleteTournament(id: string): Promise<boolean> {
  const state = await getPickleballStateDocument()
  state.tournaments = (state.tournaments || []).filter((t: Tournament) => t.id !== id)
  state.bracketMatches = (state.bracketMatches || []).filter((m: BracketMatch) => m.tournamentId !== id)
  await savePickleballStateDocument(state)

  try {
    await prisma.pickleballTournament.delete({ where: { id } })
  } catch (err) {
    console.warn('DB delete tournament error:', err)
  }

  return true
}

// ─── TRANSACTIONS & REPORTS ───────────────────────────────────────────────────

export async function logTransaction(data: {
  reference: string
  type: string
  amount: number
  paymentMethod: string
  paymentStatus: string
  description: string
  customerName: string
  customerEmail?: string
  relatedId?: string
}): Promise<any> {
  const id = `tx-${Date.now().toString(36)}`
  try {
    const tx = await prisma.pickleballTransaction.create({
      data: {
        id,
        reference: data.reference,
        type: data.type,
        amount: data.amount,
        paymentMethod: data.paymentMethod,
        paymentStatus: data.paymentStatus,
        description: data.description,
        customerName: data.customerName,
        customerEmail: data.customerEmail,
        relatedId: data.relatedId,
      },
    })
    return tx
  } catch (err) {
    console.warn('DB log transaction error (non-fatal):', err)
    return { id, ...data, createdAt: new Date().toISOString() }
  }
}

export async function getTransactions(): Promise<any[]> {
  try {
    const list = await prisma.pickleballTransaction.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    })
    if (list.length > 0) return list
  } catch (err) {
    console.warn('DB get transactions error:', err)
  }

  // Fallback: derive transactions from reservations and paddle rentals
  const state = await getPickleballStateDocument()
  const txList: any[] = []

  ;(state.reservations || []).forEach((r: Reservation) => {
    txList.push({
      id: `tx-${r.id}`,
      reference: r.bookingId || r.id,
      type: 'court_booking',
      amount: r.total,
      paymentMethod: r.paymentMethod.toLowerCase(),
      paymentStatus: r.paymentStatus === 'paid' ? 'completed' : 'pending',
      description: `Court Reservation (${r.court})`,
      customerName: r.customerName,
      customerEmail: r.customerEmail,
      createdAt: r.date ? new Date(r.date).toISOString() : new Date().toISOString(),
    })
  })

  ;(state.paddleRentals || []).forEach((pr: PaddleRental) => {
    txList.push({
      id: `tx-${pr.id}`,
      reference: pr.id,
      type: 'paddle_rental',
      amount: pr.totalPrice || pr.totalFee || 0,
      paymentMethod: 'cash',
      paymentStatus: pr.status === 'Active' || pr.status === 'Returned' ? 'completed' : 'pending',
      description: `Paddle Rental: ${pr.paddleName} (${pr.quantity || 1}x)`,
      customerName: pr.renterName || pr.customerName || 'Customer',
      createdAt: new Date().toISOString(),
    })
  })

  return txList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
}

// ─── ANALYTICS ────────────────────────────────────────────────────────────────

export async function getAnalyticsSummary(): Promise<any> {
  const state = await getPickleballStateDocument()
  const reservations: Reservation[] = state.reservations || []
  const rentals: PaddleRental[] = state.paddleRentals || []
  const openPlay: OpenPlaySession[] = state.openPlaySessions || []
  const tournaments: Tournament[] = state.tournaments || []
  const players: PlayerStat[] = state.playerStats || []

  const totalCourtRevenue = reservations
    .filter((r) => r.paymentStatus === 'paid' && r.bookingStatus !== 'cancelled')
    .reduce((sum, r) => sum + r.total, 0)

  const totalRentalRevenue = rentals
    .filter((r) => r.status === 'Active' || r.status === 'Returned')
    .reduce((sum, r) => sum + (r.totalPrice || r.totalFee || 0), 0)

  const pendingPaymentsCount = reservations.filter((r) => r.paymentStatus === 'pending').length
  const activeRentalsCount = rentals.filter((r) => r.status === 'Active' || r.status === 'Reserved').length
  const totalConfirmedRevenue = totalCourtRevenue + totalRentalRevenue

  return {
    confirmedRevenue: totalConfirmedRevenue,
    courtRevenue: totalCourtRevenue,
    paddleRevenue: totalRentalRevenue,
    pendingPaymentsCount,
    activeRentalsCount,
    totalReservationsCount: reservations.length,
    activeTournamentsCount: tournaments.filter((t) => t.status === 'in-progress' || t.status === 'registration-open').length,
    registeredPlayersCount: players.length,
    openPlaySessionsCount: openPlay.length,
    courtStats: {
      court1: reservations.filter((r) => r.court.toLowerCase().includes('1')).length,
      court2: reservations.filter((r) => r.court.toLowerCase().includes('2')).length,
      court3: reservations.filter((r) => r.court.toLowerCase().includes('3')).length,
    },
  }
}

// ─── COACHING & LESSONS MANAGEMENT ───────────────────────────────────────────

export async function getCoaches(): Promise<Coach[]> {
  try {
    const dbCoaches = await prisma.pickleballCoach.findMany({ orderBy: { name: 'asc' } })
    if (dbCoaches.length > 0) {
      return dbCoaches.map((c) => ({
        id: c.id,
        name: c.name,
        sport: c.sport as any,
        title: c.title,
        avatar: c.avatar || c.name.slice(0, 2).toUpperCase(),
        bio: c.bio || '',
        rating: c.rating,
        hourlyRate: c.hourlyRate,
        experienceYears: c.experienceYears,
        availableDays: (c.availableDays as string[]) || [],
        timeSlots: (c.timeSlots as string[]) || [],
        packages: (c.packages as any[]) || [],
      }))
    }
  } catch (err: any) {
    console.warn('Prisma getCoaches error, falling back to state document:', err?.message)
  }

  const state = await getPickleballStateDocument()
  return (state.coaches && state.coaches.length > 0) ? state.coaches : initialCoaches
}

export async function createCoach(data: any): Promise<Coach> {
  const newCoach: Coach = {
    id: data.id || `coach-${Date.now().toString().slice(-6)}`,
    name: data.name,
    sport: data.sport || 'Pickleball',
    title: data.title,
    avatar: data.avatar || data.name.slice(0, 2).toUpperCase(),
    bio: data.bio || '',
    rating: Number(data.rating) || 4.8,
    hourlyRate: Number(data.hourlyRate) || 450,
    experienceYears: Number(data.experienceYears) || 5,
    availableDays: Array.isArray(data.availableDays) ? data.availableDays : ['Monday', 'Wednesday', 'Friday'],
    timeSlots: Array.isArray(data.timeSlots) ? data.timeSlots : ['7:00 AM', '9:00 AM', '11:00 AM', '2:00 PM', '4:00 PM'],
    packages: Array.isArray(data.packages) ? data.packages : [],
  }

  try {
    await prisma.pickleballCoach.create({
      data: {
        id: newCoach.id,
        name: newCoach.name,
        sport: newCoach.sport,
        title: newCoach.title,
        avatar: newCoach.avatar,
        bio: newCoach.bio,
        rating: newCoach.rating,
        hourlyRate: newCoach.hourlyRate,
        experienceYears: newCoach.experienceYears,
        availableDays: newCoach.availableDays as any,
        timeSlots: newCoach.timeSlots as any,
        packages: newCoach.packages as any,
      },
    })
  } catch (err: any) {
    console.warn('Prisma createCoach failed, saving to state doc:', err?.message)
  }

  const state = await getPickleballStateDocument()
  const existing = state.coaches || []
  state.coaches = [newCoach, ...existing]
  await savePickleballStateDocument(state)

  return newCoach
}

export async function updateCoach(id: string, updates: Partial<Coach>): Promise<Coach | null> {
  try {
    await prisma.pickleballCoach.update({
      where: { id },
      data: {
        ...(updates.name && { name: updates.name }),
        ...(updates.title && { title: updates.title }),
        ...(updates.avatar !== undefined && { avatar: updates.avatar }),
        ...(updates.bio !== undefined && { bio: updates.bio }),
        ...(updates.rating !== undefined && { rating: Number(updates.rating) }),
        ...(updates.hourlyRate !== undefined && { hourlyRate: Number(updates.hourlyRate) }),
        ...(updates.experienceYears !== undefined && { experienceYears: Number(updates.experienceYears) }),
        ...(updates.availableDays && { availableDays: updates.availableDays as any }),
        ...(updates.timeSlots && { timeSlots: updates.timeSlots as any }),
        ...(updates.packages && { packages: updates.packages as any }),
      },
    }).catch(() => {})
  } catch (err: any) {
    console.warn(`Prisma updateCoach failed (${id}):`, err?.message)
  }

  const state = await getPickleballStateDocument()
  const coaches = state.coaches || []
  const idx = coaches.findIndex((c: any) => c.id === id)
  if (idx !== -1) {
    coaches[idx] = { ...coaches[idx], ...updates }
    state.coaches = coaches
    await savePickleballStateDocument(state)
    return coaches[idx]
  }

  return null
}

export async function deleteCoach(id: string): Promise<{ success: boolean; message: string }> {
  try {
    // 1. Delete associated bookings first to prevent foreign key errors (or cascade)
    await prisma.pickleballCoachingBooking.deleteMany({
      where: { coachId: id },
    }).catch(() => {})

    // 2. Delete coach record
    await prisma.pickleballCoach.delete({
      where: { id },
    }).catch(() => {})
  } catch (err: any) {
    console.warn(`Prisma deleteCoach warning (${id}):`, err?.message)
  }

  // 3. Update state cache
  const state = await getPickleballStateDocument()
  state.coaches = (state.coaches || []).filter((c: any) => c.id !== id)
  state.coachingBookings = (state.coachingBookings || []).filter((b: any) => b.coachId !== id)
  await savePickleballStateDocument(state)

  return { success: true, message: 'Coach permanently deleted.' }
}

export async function getCoachingBookings(): Promise<CoachingBooking[]> {
  try {
    const dbBookings = await prisma.pickleballCoachingBooking.findMany({ orderBy: { createdAt: 'desc' } })
    if (dbBookings.length > 0) {
      return dbBookings.map((b) => ({
        id: b.id,
        coachId: b.coachId,
        coachName: b.coachName,
        playerName: b.playerName,
        playerContact: b.playerContact || '',
        sport: b.sport as any,
        date: b.date,
        time: b.time,
        packageName: b.packageName,
        totalPrice: b.totalPrice,
        status: b.status as any,
        notes: b.notes || undefined,
      }))
    }
  } catch (err: any) {
    console.warn('Prisma getCoachingBookings error:', err?.message)
  }

  const state = await getPickleballStateDocument()
  return state.coachingBookings || []
}

export async function createCoachingBooking(data: any): Promise<CoachingBooking> {
  const newBooking: CoachingBooking = {
    id: data.id || `cb-${Date.now().toString().slice(-6)}`,
    coachId: data.coachId,
    coachName: data.coachName,
    playerName: data.playerName,
    playerContact: data.playerContact || '',
    sport: data.sport || 'Pickleball',
    date: data.date,
    time: data.time,
    packageName: data.packageName || 'Standard 1-Hour Session',
    totalPrice: Number(data.totalPrice) || 450,
    status: data.status || 'confirmed',
    notes: data.notes || undefined,
  }

  try {
    await prisma.pickleballCoachingBooking.create({
      data: {
        id: newBooking.id,
        coachId: newBooking.coachId,
        coachName: newBooking.coachName,
        playerName: newBooking.playerName,
        playerContact: newBooking.playerContact,
        sport: newBooking.sport,
        date: newBooking.date,
        time: newBooking.time,
        packageName: newBooking.packageName,
        totalPrice: newBooking.totalPrice,
        status: newBooking.status,
        notes: newBooking.notes,
      },
    })
  } catch (err: any) {
    console.warn('Prisma createCoachingBooking failed, saving to state doc:', err?.message)
  }

  const state = await getPickleballStateDocument()
  state.coachingBookings = [newBooking, ...(state.coachingBookings || [])]
  await savePickleballStateDocument(state)

  return newBooking
}

export async function updateCoachingBooking(id: string, updates: Partial<CoachingBooking>): Promise<CoachingBooking | null> {
  try {
    await prisma.pickleballCoachingBooking.update({
      where: { id },
      data: {
        ...(updates.status && { status: updates.status }),
        ...(updates.notes !== undefined && { notes: updates.notes }),
        ...(updates.date && { date: updates.date }),
        ...(updates.time && { time: updates.time }),
        ...(updates.packageName && { packageName: updates.packageName }),
        ...(updates.totalPrice !== undefined && { totalPrice: updates.totalPrice }),
      },
    }).catch(() => {})
  } catch (err: any) {
    console.warn(`Prisma updateCoachingBooking failed (${id}):`, err?.message)
  }

  const state = await getPickleballStateDocument()
  const bookings = state.coachingBookings || []
  const idx = bookings.findIndex((b: any) => b.id === id)
  if (idx !== -1) {
    bookings[idx] = { ...bookings[idx], ...updates }
    state.coachingBookings = bookings
    await savePickleballStateDocument(state)
    return bookings[idx]
  }

  return null
}

export async function deleteCoachingBooking(id: string): Promise<{ success: boolean; message: string }> {
  try {
    await prisma.pickleballCoachingBooking.delete({
      where: { id },
    }).catch(() => {})
  } catch (err: any) {
    console.warn(`Prisma deleteCoachingBooking error (${id}):`, err?.message)
  }

  const state = await getPickleballStateDocument()
  state.coachingBookings = (state.coachingBookings || []).filter((b: any) => b.id !== id)
  await savePickleballStateDocument(state)

  return { success: true, message: 'Coaching booking permanently deleted.' }
}
