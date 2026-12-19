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
  initialShopItems,
  initialShopCategories,
  initialStoreSettings,
  type Court,
  type Reservation,
  type OpenPlaySession,
  type Paddle,
  type PaddleRental,
  type ShopItem,
  type ShopCategoryItem,
  type ShopProductStatus,
  type ShopOrder,
  type ShopOrderStatus,
  type StoreSettings,
  type Tournament,
  type BracketMatch,
  type MiniMatch,
  type AIQueuePlayer,
  type PlayerStat,
  type Coach,
  type CoachingBooking,
} from '@/lib/data'
import { parseTimeToMinutes, calculateEndTime } from '@/lib/booking-overlap'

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
      if (!Array.isArray(data.shopItems) || data.shopItems.length === 0) {
        data.shopItems = initialShopItems
      }
      if (!Array.isArray(data.shopCategories) || data.shopCategories.length === 0) {
        data.shopCategories = initialShopCategories
      }
      if (!Array.isArray(data.shopOrders)) {
        data.shopOrders = []
      }
      if (!data.storeSettings || typeof data.storeSettings !== 'object') {
        data.storeSettings = initialStoreSettings
      }
      if (!data.queueSettings || typeof data.queueSettings !== 'object') {
        data.queueSettings = {
          pairingMode: 'mix',
          courtCount: 3,
          pointsToWin: 11,
          winByTwo: true,
          balanceByLevel: true,
        }
      }
      if (!data.updatedAt) {
        data.updatedAt = (row as any).updatedAt
          ? new Date((row as any).updatedAt).toISOString()
          : 'init'
      }
      return data
    }
  } catch (error) {
    console.warn('Prisma query failed in getPickleballStateDocument, using empty default:', error)
  }

  return {
    updatedAt: 'default',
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
    shopItems: initialShopItems,
    shopCategories: initialShopCategories,
    shopOrders: [],
    storeSettings: initialStoreSettings,
    queueSettings: {
      pairingMode: 'mix',
      courtCount: 3,
      pointsToWin: 11,
      winByTwo: true,
      balanceByLevel: true,
    },
  }
}

/**
 * Completely empties all Pickleball database tables and state collections.
 * Preserves AdminUser and AdminSession credentials so Super Admin remains active.
 */
export async function emptyPickleballData(): Promise<{ success: boolean; message: string }> {
  const emptyState = {
    updatedAt: new Date().toISOString(),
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
    shopItems: initialShopItems,
    shopCategories: initialShopCategories,
    shopOrders: [],
    storeSettings: initialStoreSettings,
    queueSettings: {
      pairingMode: 'mix',
      courtCount: 3,
      pointsToWin: 11,
      winByTwo: true,
      balanceByLevel: true,
    },
  }

  try {
    // 1. Delete all relational pickleball records concurrently
    await Promise.all([
      prisma.pickleballQueueMatch.deleteMany({}).catch(() => {}),
      prisma.pickleballQueueSession.deleteMany({}).catch(() => {}),
      prisma.pickleballTournamentMatchResult.deleteMany({}).catch(() => {}),
      prisma.pickleballTournamentAuditLog.deleteMany({}).catch(() => {}),
      prisma.pickleballTournamentPair.deleteMany({}).catch(() => {}),
      prisma.pickleballTournamentBracketBox.deleteMany({}).catch(() => {}),
      prisma.pickleballTournamentDivision.deleteMany({}).catch(() => {}),
      prisma.pickleballTournamentCategory.deleteMany({}).catch(() => {}),
      prisma.pickleballCoachingBooking.deleteMany({}).catch(() => {}),
      prisma.pickleballReservation.deleteMany({}).catch(() => {}),
      prisma.pickleballPaddleRental.deleteMany({}).catch(() => {}),
      prisma.pickleballMatch.deleteMany({}).catch(() => {}),
      prisma.pickleballPlayer.deleteMany({}).catch(() => {}),
      prisma.pickleballOpenPlaySession.deleteMany({}).catch(() => {}),
      prisma.pickleballTransaction.deleteMany({}).catch(() => {}),
    ])
    await Promise.all([
      prisma.pickleballCoach.deleteMany({}).catch(() => {}),
      prisma.pickleballTournament.deleteMany({}).catch(() => {}),
      prisma.pickleballPaddle.deleteMany({}).catch(() => {}),
    ])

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
  const payload = {
    ...data,
    updatedAt: new Date().toISOString(),
  }

  try {
    const row = await prisma.pickleballState.upsert({
      where: { key: STATE_KEY },
      update: { data: payload },
      create: { key: STATE_KEY, data: payload },
    })

    // Non-blocking background relational synchronization
    syncRelationalTables(payload).catch((err) =>
      console.warn('Background syncRelationalTables error:', err?.message)
    )

    return row.data
  } catch (error) {
    console.warn('Prisma query failed in savePickleballStateDocument:', error)
    return payload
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
              court: r.court || 'Before',
              customerName: r.customerName || 'Guest',
              customerPhone: r.customerPhone || null,
              customerEmail: r.customerEmail || null,
              validIdUrl: r.validIdUrl || null,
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
              court: r.court || 'Before',
              customerName: r.customerName || 'Guest',
              customerPhone: r.customerPhone || null,
              customerEmail: r.customerEmail || null,
              validIdUrl: r.validIdUrl || null,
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
              hourlyRate: pad.hourlyRate || pad.price || 150,
              dailyRate: pad.dailyRate || (pad.price || 150) * 3,
              condition: pad.condition || 'Excellent',
              availability: pad.availability || 'Available',
              totalQuantity: pad.totalQuantity || 1,
              quantityAvailable: pad.quantityAvailable !== undefined ? pad.quantityAvailable : 1,
              rentalDuration: pad.rentalDuration || '2 Hours / Session',
              photoUrl: pad.photoUrl || pad.image || null,
              notes: pad.notes || '',
            },
            create: {
              id: pad.id,
              name: pad.name,
              brand: pad.brand || 'Pro Series',
              model: pad.model || '',
              type: pad.type || 'Control',
              price: pad.price || 150,
              hourlyRate: pad.hourlyRate || pad.price || 150,
              dailyRate: pad.dailyRate || (pad.price || 150) * 3,
              condition: pad.condition || 'Excellent',
              availability: pad.availability || 'Available',
              totalQuantity: pad.totalQuantity || 1,
              quantityAvailable: pad.quantityAvailable !== undefined ? pad.quantityAvailable : 1,
              rentalDuration: pad.rentalDuration || '2 Hours / Session',
              photoUrl: pad.photoUrl || pad.image || null,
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
              customerEmail: pr.customerEmail || null,
              quantity: pr.quantity || 1,
              courtAssigned: pr.courtAssigned || pr.courtOrSession || null,
              date: pr.date || null,
              startTime: pr.startTime || pr.time || null,
              endTime: pr.endTime || null,
              rentalRateType: pr.rentalRateType || 'session',
              rentedAt: pr.rentedAt || new Date().toISOString(),
              returnDue: pr.returnDue || pr.duration || '2 Hours',
              returnedAt: pr.returnedAt || (pr.status === 'Returned' ? new Date().toISOString() : null),
              status: pr.status || 'Pending',
              totalFee: pr.totalPrice || pr.totalFee || 150,
              depositAmount: pr.depositAmount || 0,
              lateFee: pr.lateFee || 0,
              damageNotes: pr.damageNotes || null,
              notes: pr.notes || null,
              paymentStatus: pr.paymentStatus || 'pending',
            },
            create: {
              id: pr.id,
              paddleId,
              paddleName: pr.paddleName || 'Paddle',
              customerName: pr.renterName || pr.customerName || 'Customer',
              customerContact: pr.renterContact || pr.customerContact || null,
              customerEmail: pr.customerEmail || null,
              quantity: pr.quantity || 1,
              courtAssigned: pr.courtAssigned || pr.courtOrSession || null,
              date: pr.date || null,
              startTime: pr.startTime || pr.time || null,
              endTime: pr.endTime || null,
              rentalRateType: pr.rentalRateType || 'session',
              rentedAt: pr.rentedAt || new Date().toISOString(),
              returnDue: pr.returnDue || pr.duration || '2 Hours',
              status: pr.status || 'Pending',
              totalFee: pr.totalPrice || pr.totalFee || 150,
              depositAmount: pr.depositAmount || 0,
              lateFee: pr.lateFee || 0,
              damageNotes: pr.damageNotes || null,
              notes: pr.notes || null,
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
          const existing = allPlayersMap.get(key)
          if (!existing) {
            allPlayersMap.set(key, {
              id: qp.id,
              name: qp.name,
              skillLevel: qp.skillLevel || 'Intermediate',
              wins: qp.wins || 0,
              losses: qp.losses || 0,
              pointsFor: qp.pointsFor || 0,
              pointsAgainst: qp.pointsAgainst || 0,
              points: qp.points || 0,
              queueStatus: qp.status || 'waiting',
              rating: qp.skillLevel === 'Pro' ? 4.8 : qp.skillLevel === 'Advanced' ? 4.2 : qp.skillLevel === 'Beginner' ? 2.8 : 3.5,
            })
          } else {
            allPlayersMap.set(key, {
              ...existing,
              skillLevel: qp.skillLevel || existing.skillLevel || 'Intermediate',
              pointsFor: qp.pointsFor ?? existing.pointsFor ?? 0,
              pointsAgainst: qp.pointsAgainst ?? existing.pointsAgainst ?? 0,
              queueStatus: qp.status || existing.queueStatus || 'waiting',
            })
          }
        }
      })
    }

    for (const [, player] of allPlayersMap) {
      const pId = player.id || `ply-${player.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`
      const level = player.skillLevel || ((player.rating || 3.5) >= 4.5 ? 'Pro' : (player.rating || 3.5) >= 4.0 ? 'Advanced' : 'Intermediate')
      await prisma.pickleballPlayer.upsert({
        where: { id: pId },
        update: {
          name: player.name,
          skillLevel: level,
          wins: player.wins || 0,
          losses: player.losses || 0,
          pointsFor: player.pointsFor || 0,
          pointsAgainst: player.pointsAgainst || 0,
          points: player.points || 0,
          queueStatus: player.queueStatus || 'waiting',
          rating: player.rating || 3.5,
        },
        create: {
          id: pId,
          name: player.name,
          skillLevel: level,
          rating: player.rating || 3.5,
          wins: player.wins || 0,
          losses: player.losses || 0,
          pointsFor: player.pointsFor || 0,
          pointsAgainst: player.pointsAgainst || 0,
          points: player.points || 0,
          queueStatus: player.queueStatus || 'waiting',
        },
      }).catch((err) => console.warn(`Player sync warning (${pId}):`, err?.message))
    }

    // 5b. Synchronize Queue Settings & Queue Matches
    if (data.queueSettings && typeof data.queueSettings === 'object') {
      await prisma.pickleballQueueSession.upsert({
        where: { id: 'active' },
        update: {
          pairingMode: data.queueSettings.pairingMode === 'fixed' ? 'fixed' : 'mix',
          courtCount: Number(data.queueSettings.courtCount) || 3,
          pointsToWin: Number(data.queueSettings.pointsToWin) || 11,
          winByTwo: data.queueSettings.winByTwo !== false,
          balanceByLevel: data.queueSettings.balanceByLevel !== false,
        },
        create: {
          id: 'active',
          pairingMode: data.queueSettings.pairingMode === 'fixed' ? 'fixed' : 'mix',
          courtCount: Number(data.queueSettings.courtCount) || 3,
          pointsToWin: Number(data.queueSettings.pointsToWin) || 11,
          winByTwo: data.queueSettings.winByTwo !== false,
          balanceByLevel: data.queueSettings.balanceByLevel !== false,
        },
      }).catch(() => {})
    }

    if (Array.isArray(data.queueMatchups)) {
      const activeMatchIds = data.queueMatchups.map((m: any) => m?.id).filter(Boolean)
      if (activeMatchIds.length > 0) {
        await prisma.pickleballQueueMatch.deleteMany({
          where: { id: { notIn: activeMatchIds } },
        }).catch(() => {})
      } else {
        await prisma.pickleballQueueMatch.deleteMany({}).catch(() => {})
      }

      for (const m of data.queueMatchups) {
        if (m && m.id && m.pairA && m.pairB) {
          await prisma.pickleballQueueMatch.upsert({
            where: { id: m.id },
            update: {
              matchNumber: m.matchNumber || 1,
              court: m.court || 'Before',
              pairingMode: m.pairingMode === 'fixed' ? 'fixed' : 'mix',
              team1Player1: m.pairA.player1 || 'TBD',
              team1Player2: m.pairA.player2 || 'TBD',
              team2Player1: m.pairB.player1 || 'TBD',
              team2Player2: m.pairB.player2 || 'TBD',
              team1Score: m.team1Score || 0,
              team2Score: m.team2Score || 0,
              winnerSide: m.winnerName || null,
              status: m.status || 'ready',
              completedAt: m.completedAt ? new Date(m.completedAt) : null,
            },
            create: {
              id: m.id,
              matchNumber: m.matchNumber || 1,
              court: m.court || 'Before',
              pairingMode: m.pairingMode === 'fixed' ? 'fixed' : 'mix',
              team1Player1: m.pairA.player1 || 'TBD',
              team1Player2: m.pairA.player2 || 'TBD',
              team2Player1: m.pairB.player1 || 'TBD',
              team2Player2: m.pairB.player2 || 'TBD',
              team1Score: m.team1Score || 0,
              team2Score: m.team2Score || 0,
              winnerSide: m.winnerName || null,
              status: m.status || 'ready',
              completedAt: m.completedAt ? new Date(m.completedAt) : null,
            },
          }).catch(() => {})
        }
      }
    }

    // 6. Synchronize Open Play Sessions
    if (Array.isArray(data.openPlaySessions)) {
      const activeSessionIds = data.openPlaySessions.map((ops: any) => ops?.id).filter(Boolean)
      if (activeSessionIds.length > 0) {
        await prisma.pickleballOpenPlaySession.deleteMany({
          where: { id: { notIn: activeSessionIds } },
        }).catch(() => {})
      } else {
        await prisma.pickleballOpenPlaySession.deleteMany({}).catch(() => {})
      }

      for (const ops of data.openPlaySessions) {
        if (ops && ops.id) {
          await prisma.pickleballOpenPlaySession.upsert({
            where: { id: ops.id },
            update: {
              court: ops.court || 'Before',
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
              court: ops.court || 'Before',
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

    // 7. Synchronize Tournaments, Fixed Pairs, Bracket Boxes & Audit Logs (batched concurrently)
    if (Array.isArray(data.tournaments)) {
      await Promise.all(
        data.tournaments
          .filter((t: any) => t && t.id)
          .map(async (t: any) => {
            await prisma.pickleballTournament.upsert({
              where: { id: t.id },
              update: {
                name: t.name,
                format: t.format || 'pairing',
                type: t.type || 'Beginner',
                divisionMode: t.divisionMode || 'manual',
                pointsToWin: t.scoringRules?.pointsToWin ?? 11,
                winByTwo: t.scoringRules?.winByTwo ?? true,
                allowTies: t.scoringRules?.allowTies ?? false,
                qualifiersPerBracket: t.qualifiersPerBracket ?? t.scoringRules?.qualifiersPerBracket ?? 2,
                maxPairsPerBracket: t.maxPairsPerBracket ?? t.scoringRules?.maxPairsPerBracket ?? 4,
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
                type: t.type || 'Beginner',
                divisionMode: t.divisionMode || 'manual',
                pointsToWin: t.scoringRules?.pointsToWin ?? 11,
                winByTwo: t.scoringRules?.winByTwo ?? true,
                allowTies: t.scoringRules?.allowTies ?? false,
                qualifiersPerBracket: t.qualifiersPerBracket ?? t.scoringRules?.qualifiersPerBracket ?? 2,
                maxPairsPerBracket: t.maxPairsPerBracket ?? t.scoringRules?.maxPairsPerBracket ?? 4,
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

            // Sync pairs for this tournament
            if (Array.isArray(t.pairs) && t.pairs.length > 0) {
              await Promise.all(
                t.pairs.map((p: any) =>
                  prisma.pickleballTournamentPair.upsert({
                    where: { id: p.id },
                    update: {
                      pairName: p.pairName || null,
                      player1: p.player1,
                      player2: p.player2,
                      extraPlayers: p.extraPlayers || null,
                      category: p.category || 'Beginner',
                      division: p.division || null,
                      divisionKey: p.divisionKey || null,
                      divisionSource: p.divisionSource || 'manual',
                      divisionLocked: !!p.divisionLocked,
                      bracketBoxId: p.bracketBoxId || null,
                      bracketLabel: p.bracketLabel || null,
                      seed: p.seed || null,
                      status: p.status || 'active',
                    },
                    create: {
                      id: p.id,
                      tournamentId: t.id,
                      pairName: p.pairName || null,
                      player1: p.player1,
                      player2: p.player2,
                      extraPlayers: p.extraPlayers || null,
                      category: p.category || 'Beginner',
                      division: p.division || null,
                      divisionKey: p.divisionKey || null,
                      divisionSource: p.divisionSource || 'manual',
                      divisionLocked: !!p.divisionLocked,
                      bracketBoxId: p.bracketBoxId || null,
                      bracketLabel: p.bracketLabel || null,
                      seed: p.seed || null,
                      status: p.status || 'active',
                    },
                  }).catch(() => {})
                )
              )
            }

            // Sync bracket boxes for this tournament
            if (Array.isArray(t.bracketBoxes) && t.bracketBoxes.length > 0) {
              await Promise.all(
                t.bracketBoxes.map((b: any) =>
                  prisma.pickleballTournamentBracketBox.upsert({
                    where: { id: b.id },
                    update: {
                      divisionKey: b.divisionKey,
                      label: b.label,
                      name: b.name,
                      pairIds: b.pairIds || [],
                      maxPairs: b.maxPairs || 4,
                      qualifiersCount: b.qualifiersCount || 2,
                      locked: !!b.locked,
                    },
                    create: {
                      id: b.id,
                      tournamentId: t.id,
                      divisionKey: b.divisionKey,
                      label: b.label,
                      name: b.name,
                      pairIds: b.pairIds || [],
                      maxPairs: b.maxPairs || 4,
                      qualifiersCount: b.qualifiersCount || 2,
                      locked: !!b.locked,
                    },
                  }).catch(() => {})
                )
              )
            }
          })
      )
    }

    // 8. Synchronize Matches (batched concurrently)
    if (Array.isArray(data.miniMatches)) {
      await Promise.all(
        data.miniMatches
          .filter((mm: any) => mm && mm.id && mm.team1 && mm.team2)
          .map((mm: any) =>
            prisma.pickleballMatch.upsert({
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
          )
      )
    }

    if (Array.isArray(data.bracketMatches)) {
      await Promise.all(
        data.bracketMatches
          .filter((bm: any) => bm && bm.id)
          .map((bm: any) =>
            prisma.pickleballMatch.upsert({
              where: { id: bm.id },
              update: {
                tournamentId: bm.tournamentId || null,
                matchType: 'tournament',
                stage: bm.stage || 'knockout',
                divisionKey: bm.divisionKey || null,
                bracketBoxId: bm.bracketBoxId || null,
                bracketLabel: bm.bracketLabel || null,
                matchNumber: bm.matchNumber ?? null,
                round: bm.round || 'Round 1',
                court: bm.court || 'court-1',
                date: bm.date || new Date().toISOString().split('T')[0],
                time: bm.time || '9:00 AM',
                status: bm.status || 'scheduled',
                pair1Id: bm.pair1Id || null,
                pair2Id: bm.pair2Id || null,
                team1: bm.team1 || 'TBD',
                team2: bm.team2 || 'TBD',
                team1Score: bm.score1 || 0,
                team2Score: bm.score2 || 0,
                winnerPairId: bm.winnerPairId || null,
                winnerName: bm.winner || null,
                isBye: !!bm.isBye,
                nextMatchId: bm.nextMatchId || null,
                nextMatchSlot: bm.nextMatchSlot ?? null,
                scoreUpdatedBy: bm.scoreUpdatedBy || null,
              },
              create: {
                id: bm.id,
                tournamentId: bm.tournamentId || null,
                matchType: 'tournament',
                stage: bm.stage || 'knockout',
                divisionKey: bm.divisionKey || null,
                bracketBoxId: bm.bracketBoxId || null,
                bracketLabel: bm.bracketLabel || null,
                matchNumber: bm.matchNumber ?? null,
                round: bm.round || 'Round 1',
                court: bm.court || 'court-1',
                date: bm.date || new Date().toISOString().split('T')[0],
                time: bm.time || '9:00 AM',
                status: bm.status || 'scheduled',
                pair1Id: bm.pair1Id || null,
                pair2Id: bm.pair2Id || null,
                team1: bm.team1 || 'TBD',
                team2: bm.team2 || 'TBD',
                team1Score: bm.score1 || 0,
                team2Score: bm.score2 || 0,
                winnerPairId: bm.winnerPairId || null,
                winnerName: bm.winner || null,
                isBye: !!bm.isBye,
                nextMatchId: bm.nextMatchId || null,
                nextMatchSlot: bm.nextMatchSlot ?? null,
                scoreUpdatedBy: bm.scoreUpdatedBy || null,
              },
            }).catch((err) => console.warn(`BracketMatch sync warning (${bm.id}):`, err?.message))
          )
      )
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
              court: qm.court || 'Before',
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
              court: qm.court || 'Before',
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

    // 11. Synchronize Shop Categories, Products & Orders
    if (Array.isArray(data.shopCategories)) {
      const catIds = data.shopCategories.map((c: any) => c?.id).filter(Boolean)
      if (catIds.length > 0) {
        await prisma.pickleballShopCategory.deleteMany({
          where: { id: { notIn: catIds } },
        }).catch(() => {})
      }
      for (const cat of data.shopCategories) {
        if (cat && cat.id && cat.name && cat.slug) {
          await prisma.pickleballShopCategory.upsert({
            where: { id: cat.id },
            update: { name: cat.name, slug: cat.slug },
            create: { id: cat.id, name: cat.name, slug: cat.slug },
          }).catch(() => {})
        }
      }
    }

    if (Array.isArray(data.shopItems)) {
      const prodIds = data.shopItems.map((p: any) => p?.id).filter(Boolean)
      if (prodIds.length > 0) {
        await prisma.pickleballShopProduct.deleteMany({
          where: { id: { notIn: prodIds } },
        }).catch(() => {})
      }
      for (const item of data.shopItems) {
        if (item && item.id && item.name) {
          await prisma.pickleballShopProduct.upsert({
            where: { id: item.id },
            update: {
              name: item.name,
              brand: item.brand || 'ROL-EMS',
              category: item.category || 'accessory',
              price: Number(item.price) || 0,
              salePrice: item.salePrice !== undefined && item.salePrice !== null ? Number(item.salePrice) : null,
              stock: Math.max(0, Number(item.stock) || 0),
              lowStockThreshold: Math.max(0, Number(item.lowStockThreshold ?? 5)),
              description: item.description || '',
              imageUrl: item.imageUrl || (Array.isArray(item.photos) ? item.photos[0] : null) || null,
              photos: Array.isArray(item.photos) ? item.photos : null,
              variants: Array.isArray(item.variants) ? item.variants : null,
              badge: item.badge || null,
              status: item.status || 'Active',
            },
            create: {
              id: item.id,
              name: item.name,
              brand: item.brand || 'ROL-EMS',
              category: item.category || 'accessory',
              price: Number(item.price) || 0,
              salePrice: item.salePrice !== undefined && item.salePrice !== null ? Number(item.salePrice) : null,
              stock: Math.max(0, Number(item.stock) || 0),
              lowStockThreshold: Math.max(0, Number(item.lowStockThreshold ?? 5)),
              description: item.description || '',
              imageUrl: item.imageUrl || (Array.isArray(item.photos) ? item.photos[0] : null) || null,
              photos: Array.isArray(item.photos) ? item.photos : null,
              variants: Array.isArray(item.variants) ? item.variants : null,
              badge: item.badge || null,
              status: item.status || 'Active',
            },
          }).catch(() => {})
        }
      }
    }

    if (Array.isArray(data.shopOrders)) {
      for (const ord of data.shopOrders) {
        if (ord && ord.id && ord.orderNumber) {
          await prisma.pickleballShopOrder.upsert({
            where: { id: ord.id },
            update: {
              customerName: ord.customerName || 'Guest',
              customerPhone: ord.customerPhone || '',
              customerEmail: ord.customerEmail || null,
              notes: ord.notes || null,
              items: ord.items || [],
              totalAmount: Number(ord.totalAmount) || 0,
              paymentMethod: ord.paymentMethod || 'GCash',
              paymentStatus: ord.paymentStatus || 'pending',
              status: ord.status || 'Pending',
            },
            create: {
              id: ord.id,
              orderNumber: ord.orderNumber,
              customerName: ord.customerName || 'Guest',
              customerPhone: ord.customerPhone || '',
              customerEmail: ord.customerEmail || null,
              notes: ord.notes || null,
              items: ord.items || [],
              totalAmount: Number(ord.totalAmount) || 0,
              paymentMethod: ord.paymentMethod || 'GCash',
              paymentStatus: ord.paymentStatus || 'pending',
              status: ord.status || 'Pending',
            },
          }).catch(() => {})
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
    court: resData.court || 'Before',
    customerName: resData.customerName || 'Guest Player',
    customerPhone: resData.customerPhone,
    customerEmail: resData.customerEmail,
    validIdUrl: resData.validIdUrl,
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

  const cleanUpdates: Partial<Paddle> = {}
  if (updates.name !== undefined) cleanUpdates.name = sanitizeText(updates.name, 120)
  if (updates.brand !== undefined) cleanUpdates.brand = sanitizeText(updates.brand, 80)
  if (updates.model !== undefined) cleanUpdates.model = sanitizeText(updates.model, 80)
  if (updates.type !== undefined) cleanUpdates.type = updates.type
  if (updates.price !== undefined) {
    const p = Number(updates.price)
    if (Number.isFinite(p) && p > 0) cleanUpdates.price = Math.round(p * 100) / 100
  }
  if (updates.hourlyRate !== undefined) {
    const hr = Number(updates.hourlyRate)
    if (Number.isFinite(hr) && hr > 0) cleanUpdates.hourlyRate = Math.round(hr * 100) / 100
  }
  if (updates.dailyRate !== undefined) {
    const dr = Number(updates.dailyRate)
    if (Number.isFinite(dr) && dr > 0) cleanUpdates.dailyRate = Math.round(dr * 100) / 100
  }
  if (updates.condition !== undefined) cleanUpdates.condition = updates.condition
  if (updates.availability !== undefined) cleanUpdates.availability = updates.availability
  if (updates.totalQuantity !== undefined) {
    const tq = Math.max(0, Math.floor(Number(updates.totalQuantity) || 0))
    cleanUpdates.totalQuantity = tq
  }
  if (updates.quantityAvailable !== undefined) {
    const qa = Math.max(0, Math.floor(Number(updates.quantityAvailable) || 0))
    cleanUpdates.quantityAvailable = qa
  }
  if (updates.rentalDuration !== undefined) cleanUpdates.rentalDuration = sanitizeText(updates.rentalDuration, 80)
  if (updates.photoUrl !== undefined) cleanUpdates.photoUrl = sanitizeImageUrl(updates.photoUrl) || undefined
  if (updates.notes !== undefined) cleanUpdates.notes = sanitizeText(updates.notes, 500)

  state.paddles = (state.paddles || []).map((p: Paddle) => {
    if (p.id === id) {
      const merged: Paddle = { ...p, ...cleanUpdates }
      if (merged.quantityAvailable > merged.totalQuantity) {
        merged.quantityAvailable = merged.totalQuantity
      }
      if (merged.availability === 'Available' || merged.availability === 'Rented') {
        merged.availability = merged.quantityAvailable === 0 ? 'Rented' : 'Available'
      }
      updatedPaddle = merged
      return merged
    }
    return p
  })

  if (!updatedPaddle) return null

  await savePickleballStateDocument(state)

  try {
    const u = updatedPaddle as Paddle
    await prisma.pickleballPaddle.update({
      where: { id },
      data: {
        name: u.name,
        brand: u.brand,
        model: u.model,
        type: u.type,
        price: u.price,
        hourlyRate: u.hourlyRate ?? u.price,
        dailyRate: u.dailyRate ?? u.price * 3,
        condition: u.condition,
        availability: u.availability,
        totalQuantity: u.totalQuantity,
        quantityAvailable: u.quantityAvailable,
        rentalDuration: u.rentalDuration,
        photoUrl: u.photoUrl || null,
        notes: u.notes || '',
      },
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
        customerEmail: r.customerEmail || undefined,
        attachedToType: 'Court Booking' as const,
        date: r.date || new Date().toISOString().split('T')[0],
        time: r.startTime || '8:00 AM',
        startTime: r.startTime || undefined,
        endTime: r.endTime || undefined,
        duration: r.returnDue || '2 Hours',
        rentalRateType: (r.rentalRateType as any) || 'session',
        totalPrice: r.totalFee,
        totalFee: r.totalFee,
        depositAmount: r.depositAmount || 0,
        lateFee: r.lateFee || 0,
        damageNotes: r.damageNotes || undefined,
        notes: r.notes || undefined,
        quantity: r.quantity,
        customerName: r.customerName,
        courtAssigned: r.courtAssigned || 'Before',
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

export async function rentPaddleAtomic(rentalData: {
  paddleId: string
  paddleName?: string
  renterName: string
  renterContact?: string
  customerEmail?: string
  attachedToType?: PaddleRental['attachedToType']
  attachedToId?: string
  courtOrSession?: string
  date?: string
  time?: string
  startTime?: string
  endTime?: string
  duration?: string
  rentalRateType?: 'hourly' | 'daily' | 'session'
  totalPrice?: number
  paymentMethod?: PaddleRental['paymentMethod']
  paymentStatus?: 'paid' | 'pending'
  status?: PaddleRental['status']
  quantity?: number
  notes?: string
}): Promise<{ success: boolean; rental?: PaddleRental; paddle?: Paddle; error?: string }> {
  const state = await getPickleballStateDocument()
  const paddles: Paddle[] = Array.isArray(state.paddles) ? state.paddles : []
  const rentals: PaddleRental[] = Array.isArray(state.paddleRentals) ? state.paddleRentals : []
  const settings: StoreSettings = { ...initialStoreSettings, ...(state.storeSettings || {}) }
  const target = paddles.find((p) => p.id === rentalData.paddleId)

  if (!target) {
    return { success: false, error: 'Selected paddle not found in inventory.' }
  }
  if (target.availability === 'Under Maintenance' || target.availability === 'Unavailable') {
    return { success: false, error: `"${target.name}" is currently unavailable (${target.availability}).` }
  }

  const qty = Math.max(1, Math.min(20, Math.floor(Number(rentalData.quantity) || 1)))
  const reqDate = (rentalData.date || new Date().toISOString().split('T')[0]).trim()
  const reqStart = (rentalData.startTime || rentalData.time || '8:00 AM').trim()
  const durationLabel = rentalData.duration || '2 Hours'
  const hoursMatch = durationLabel.match(/(\d+)/)
  const parsedHours = durationLabel.toLowerCase().includes('day')
    ? 8
    : Math.max(1, hoursMatch ? parseInt(hoursMatch[1], 10) : 2)
  const reqEnd = (rentalData.endTime || calculateEndTime(reqStart, parsedHours)).trim()

  // Prevent time-slot double booking against existing active/pending rentals for the same paddle & date
  const reqStartMin = parseTimeToMinutes(reqStart)
  const reqEndMin = parseTimeToMinutes(reqEnd) > reqStartMin ? parseTimeToMinutes(reqEnd) : reqStartMin + parsedHours * 60
  const bookedQtyInSlot = rentals
    .filter((r) => {
      if (r.paddleId !== target.id) return false
      if (r.status === 'Returned' || r.status === 'Cancelled') return false
      if (r.date !== reqDate) return false
      const rStart = parseTimeToMinutes(r.startTime || r.time || '8:00 AM')
      const rEnd = parseTimeToMinutes(r.endTime || calculateEndTime(r.startTime || r.time || '8:00 AM', 2))
      return reqStartMin < rEnd && rStart < reqEndMin
    })
    .reduce((sum, r) => sum + (r.quantity || 1), 0)

  const maxStock = Math.max(target.totalQuantity || 1, target.quantityAvailable || 0)
  if (bookedQtyInSlot + qty > maxStock) {
    return {
      success: false,
      error: `Only ${Math.max(0, maxStock - bookedQtyInSlot)} unit(s) of "${target.name}" are available for ${reqDate} (${reqStart} – ${reqEnd}).`,
    }
  }
  if (target.quantityAvailable < qty) {
    return { success: false, error: `"${target.name}" does not have enough available units right now.` }
  }

  // Server-authoritative price calculation (never trust client price)
  const isDaily = rentalData.rentalRateType === 'daily' || durationLabel.toLowerCase().includes('full day')
  const unitHourly = target.hourlyRate || target.price || settings.defaultHourlyRate
  const unitDaily = target.dailyRate || (target.price || 150) * 3
  const computedTotal = isDaily ? unitDaily * qty : unitHourly * Math.max(1, parsedHours >= 4 ? Math.ceil(parsedHours / 2) : parsedHours === 1 ? 1 : 1) * qty
  // Match per-session pricing cleanly for standard 2-hour session while supporting extra hours/daily rate
  const finalTotal = isDaily
    ? unitDaily * qty
    : (durationLabel === '1 Hour' || durationLabel === '2 Hours' ? target.price : Math.round((unitHourly * parsedHours) / 2) * 2) * qty

  const newRental: PaddleRental = {
    id: `pdr-${Date.now().toString().slice(-6)}`,
    paddleId: target.id,
    paddleName: target.name,
    renterName: rentalData.renterName.trim(),
    renterContact: (rentalData.renterContact || '').trim(),
    customerEmail: rentalData.customerEmail?.trim() || undefined,
    attachedToType: rentalData.attachedToType || 'Standalone',
    attachedToId: rentalData.attachedToId,
    courtOrSession: rentalData.courtOrSession,
    date: reqDate,
    time: reqStart,
    startTime: reqStart,
    endTime: reqEnd,
    duration: durationLabel,
    rentalRateType: isDaily ? 'daily' : 'hourly',
    totalPrice: finalTotal,
    depositAmount: settings.depositAmount || 500,
    lateFee: 0,
    notes: rentalData.notes?.trim() || undefined,
    quantity: qty,
    paymentMethod: rentalData.paymentMethod || 'Pay at Counter',
    // Server keeps unpaid counter/e-wallet bookings pending until confirmed by staff/webhook
    paymentStatus: 'pending',
    status: 'Pending',
    rentedAt: new Date().toLocaleString(),
  }

  const nextQty = Math.max(0, target.quantityAvailable - qty)
  const updatedPaddle: Paddle = {
    ...target,
    quantityAvailable: nextQty,
    availability: nextQty === 0 ? 'Rented' : target.availability,
  }

  state.paddles = paddles.map((p) => (p.id === target.id ? updatedPaddle : p))
  state.paddleRentals = [newRental, ...rentals]

  await savePickleballStateDocument(state)

  await logTransaction({
    reference: newRental.id,
    type: 'paddle_rental',
    amount: newRental.totalPrice,
    paymentMethod: (newRental.paymentMethod || 'cash').toLowerCase(),
    paymentStatus: 'pending',
    description: `Paddle Rental: ${newRental.paddleName} (${qty}x · ${reqDate} ${reqStart})`,
    customerName: newRental.renterName,
    customerEmail: newRental.customerEmail,
    relatedId: newRental.paddleId,
  }).catch(() => {})

  return { success: true, rental: newRental, paddle: updatedPaddle }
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

export async function updatePaddleRentalStatus(
  rentalId: string,
  status: string,
  extra?: { lateFee?: number; damageNotes?: string; depositAmount?: number; paymentStatus?: 'paid' | 'pending' }
): Promise<{ success: boolean; rental?: PaddleRental; paddle?: Paddle | null }> {
  const state = await getPickleballStateDocument()
  const rentals: PaddleRental[] = Array.isArray(state.paddleRentals) ? state.paddleRentals : []
  const existing = rentals.find((r) => r.id === rentalId)
  if (!existing) return { success: false, paddle: null }

  const wasReleased = existing.status === 'Returned' || existing.status === 'Cancelled'
  const isNowReleased = status === 'Returned' || status === 'Cancelled'

  const updatedRental: PaddleRental = {
    ...existing,
    status: status as any,
    ...(extra?.lateFee !== undefined ? { lateFee: Math.max(0, Number(extra.lateFee) || 0) } : {}),
    ...(extra?.damageNotes !== undefined ? { damageNotes: extra.damageNotes } : {}),
    ...(extra?.depositAmount !== undefined ? { depositAmount: Math.max(0, Number(extra.depositAmount) || 0) } : {}),
    ...(extra?.paymentStatus !== undefined ? { paymentStatus: extra.paymentStatus } : {}),
    ...(status === 'Returned' && !existing.returnedAt ? { returnedAt: new Date().toISOString() } : {}),
  }

  state.paddleRentals = rentals.map((r) => (r.id === rentalId ? updatedRental : r))

  let updatedPaddle: Paddle | null = null
  if (!wasReleased && isNowReleased && Array.isArray(state.paddles)) {
    state.paddles = state.paddles.map((p: Paddle) => {
      if (p.id === updatedRental.paddleId) {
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
        status,
        ...(extra?.lateFee !== undefined ? { lateFee: updatedRental.lateFee } : {}),
        ...(extra?.damageNotes !== undefined ? { damageNotes: updatedRental.damageNotes } : {}),
        ...(extra?.depositAmount !== undefined ? { depositAmount: updatedRental.depositAmount } : {}),
        ...(extra?.paymentStatus !== undefined ? { paymentStatus: updatedRental.paymentStatus } : {}),
      },
    }).catch(() => {})
  } catch (err) {
    console.warn('DB update rental status error:', err)
  }

  return { success: true, rental: updatedRental, paddle: updatedPaddle }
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

// ─── SANITIZATION & PRO SHOP MANAGEMENT ──────────────────────────────────────

function sanitizeText(input: unknown, maxLength = 500): string {
  if (typeof input !== 'string') return ''
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/\bon\w+\s*=/gi, '')
    .trim()
    .slice(0, maxLength)
}

function sanitizeImageUrl(input: unknown): string {
  if (typeof input !== 'string') return ''
  const trimmed = input.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('/uploads/')) return trimmed
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return ''
}

function sanitizeStringArray(input: unknown, maxItems = 20, maxItemLen = 80): string[] {
  if (Array.isArray(input)) {
    return input
      .map((v) => sanitizeText(String(v ?? ''), maxItemLen))
      .filter(Boolean)
      .slice(0, maxItems)
  }
  if (typeof input === 'string') {
    return input
      .split(',')
      .map((v) => sanitizeText(v, maxItemLen))
      .filter(Boolean)
      .slice(0, maxItems)
  }
  return []
}

function sanitizePhotoArray(input: unknown): string[] {
  const raw = Array.isArray(input) ? input : typeof input === 'string' ? [input] : []
  const cleaned = raw.map((u) => sanitizeImageUrl(u)).filter(Boolean)
  return Array.from(new Set(cleaned)).slice(0, 10)
}

const VALID_SHOP_STATUSES: ShopProductStatus[] = ['Active', 'Hidden', 'Archived']
const VALID_ORDER_STATUSES: ShopOrderStatus[] = ['Pending', 'Paid', 'Shipped/Ready', 'Completed', 'Cancelled']

export async function getAdminShopOverview(): Promise<{
  shopItems: ShopItem[]
  shopCategories: ShopCategoryItem[]
  shopOrders: ShopOrder[]
  metrics: {
    totalProducts: number
    activeProducts: number
    outOfStockCount: number
    lowStockCount: number
    pendingOrdersCount: number
    totalRevenue: number
  }
}> {
  const state = await getPickleballStateDocument()
  const shopItems: ShopItem[] = Array.isArray(state.shopItems) ? state.shopItems : initialShopItems
  const shopCategories: ShopCategoryItem[] = Array.isArray(state.shopCategories) && state.shopCategories.length > 0
    ? state.shopCategories
    : initialShopCategories
  const shopOrders: ShopOrder[] = Array.isArray(state.shopOrders) ? state.shopOrders : []

  const nonArchived = shopItems.filter((item) => (item.status || 'Active') !== 'Archived')
  const activeProducts = nonArchived.filter((item) => (item.status || 'Active') === 'Active').length
  const outOfStockCount = nonArchived.filter((item) => item.stock <= 0).length
  const lowStockCount = nonArchived.filter((item) => {
    const threshold = item.lowStockThreshold ?? 5
    return item.stock > 0 && item.stock <= threshold
  }).length
  const pendingOrdersCount = shopOrders.filter((o) => o.status === 'Pending' || o.status === 'Paid').length
  const totalRevenue = shopOrders
    .filter((o) => o.status !== 'Cancelled')
    .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0)

  return {
    shopItems,
    shopCategories,
    shopOrders,
    metrics: {
      totalProducts: nonArchived.length,
      activeProducts,
      outOfStockCount,
      lowStockCount,
      pendingOrdersCount,
      totalRevenue,
    },
  }
}

export async function getPublicShopCatalog(): Promise<{
  shopItems: ShopItem[]
  shopCategories: ShopCategoryItem[]
}> {
  const state = await getPickleballStateDocument()
  const allItems: ShopItem[] = Array.isArray(state.shopItems) ? state.shopItems : initialShopItems
  const shopCategories: ShopCategoryItem[] = Array.isArray(state.shopCategories) && state.shopCategories.length > 0
    ? state.shopCategories
    : initialShopCategories

  const activeItems = allItems.filter((item) => (item.status || 'Active') === 'Active')
  return { shopItems: activeItems, shopCategories }
}

export async function createShopProduct(input: Record<string, unknown>): Promise<{
  success: boolean
  product?: ShopItem
  error?: string
}> {
  const name = sanitizeText(input.name, 140)
  if (!name) {
    return { success: false, error: 'Product name is required.' }
  }

  const price = Number(input.price)
  if (!Number.isFinite(price) || price <= 0) {
    return { success: false, error: 'Regular price must be a number greater than 0.' }
  }

  let salePrice: number | undefined
  if (input.salePrice !== undefined && input.salePrice !== null && String(input.salePrice).trim() !== '') {
    const sp = Number(input.salePrice)
    if (!Number.isFinite(sp) || sp <= 0) {
      return { success: false, error: 'Sale price must be a positive number.' }
    }
    if (sp >= price) {
      return { success: false, error: 'Sale price must be lower than the regular price.' }
    }
    salePrice = Math.round(sp * 100) / 100
  }

  const stock = Number(input.stock ?? 0)
  if (!Number.isFinite(stock) || stock < 0) {
    return { success: false, error: 'Stock quantity cannot be negative.' }
  }

  const lowStockThreshold = Number(input.lowStockThreshold ?? 5)
  if (!Number.isFinite(lowStockThreshold) || lowStockThreshold < 0) {
    return { success: false, error: 'Low-stock warning threshold cannot be negative.' }
  }

  const rawStatus = String(input.status || 'Active') as ShopProductStatus
  const status: ShopProductStatus = VALID_SHOP_STATUSES.includes(rawStatus) && rawStatus !== 'Archived'
    ? rawStatus
    : 'Active'

  const photos = sanitizePhotoArray(input.photos)
  const fallbackImage = sanitizeImageUrl(input.imageUrl)
  if (fallbackImage && !photos.includes(fallbackImage)) {
    photos.unshift(fallbackImage)
  }

  const state = await getPickleballStateDocument()
  const categories: ShopCategoryItem[] = Array.isArray(state.shopCategories) && state.shopCategories.length > 0
    ? state.shopCategories
    : initialShopCategories
  const rawCategory = sanitizeText(input.category, 60) || 'accessory'
  const categoryMatch = categories.find((c) => c.slug === rawCategory || c.name.toLowerCase() === rawCategory.toLowerCase())
  const category = categoryMatch ? categoryMatch.slug : rawCategory.toLowerCase().replace(/[^a-z0-9-]+/g, '-')

  const variants = sanitizeStringArray(input.variants, 20, 60)
  const newProduct: ShopItem = {
    id: `shp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    brand: sanitizeText(input.brand, 80) || 'ROL-EMS Pro',
    sport: (sanitizeText(input.sport, 30) as any) || 'Pickleball',
    category,
    price: Math.round(price * 100) / 100,
    ...(salePrice !== undefined ? { salePrice } : {}),
    stock: Math.floor(stock),
    lowStockThreshold: Math.floor(lowStockThreshold),
    description: sanitizeText(input.description, 1000) || '',
    imageUrl: photos[0] || undefined,
    ...(photos.length > 0 ? { photos } : {}),
    ...(variants.length > 0 ? { variants } : {}),
    badge: sanitizeText(input.badge, 40) || (salePrice !== undefined ? 'Sale' : undefined),
    status,
    isRental: category === 'rental',
    createdAt: new Date().toISOString(),
  }

  state.shopItems = [newProduct, ...(Array.isArray(state.shopItems) ? state.shopItems : [])]
  await savePickleballStateDocument(state)

  return { success: true, product: newProduct }
}

export async function updateShopProduct(
  id: string,
  updates: Record<string, unknown>
): Promise<{ success: boolean; product?: ShopItem; error?: string }> {
  const cleanId = sanitizeText(id, 80)
  if (!cleanId) {
    return { success: false, error: 'Product ID is required.' }
  }

  const state = await getPickleballStateDocument()
  const items: ShopItem[] = Array.isArray(state.shopItems) ? state.shopItems : []
  const existing = items.find((i) => i.id === cleanId)
  if (!existing) {
    return { success: false, error: 'Product not found.' }
  }

  let nextName = existing.name
  if (updates.name !== undefined) {
    const n = sanitizeText(updates.name, 140)
    if (!n) return { success: false, error: 'Product name cannot be empty.' }
    nextName = n
  }

  let nextPrice = existing.price
  if (updates.price !== undefined) {
    const p = Number(updates.price)
    if (!Number.isFinite(p) || p <= 0) {
      return { success: false, error: 'Regular price must be a number greater than 0.' }
    }
    nextPrice = Math.round(p * 100) / 100
  }

  let nextSalePrice = existing.salePrice
  if (updates.salePrice !== undefined) {
    if (updates.salePrice === null || String(updates.salePrice).trim() === '') {
      nextSalePrice = undefined
    } else {
      const sp = Number(updates.salePrice)
      if (!Number.isFinite(sp) || sp <= 0) {
        return { success: false, error: 'Sale price must be a positive number.' }
      }
      if (sp >= nextPrice) {
        return { success: false, error: 'Sale price must be lower than the regular price.' }
      }
      nextSalePrice = Math.round(sp * 100) / 100
    }
  } else if (nextSalePrice !== undefined && nextSalePrice >= nextPrice) {
    nextSalePrice = undefined
  }

  let nextStock = existing.stock
  if (updates.stock !== undefined) {
    const st = Number(updates.stock)
    if (!Number.isFinite(st) || st < 0) {
      return { success: false, error: 'Stock quantity cannot be negative.' }
    }
    nextStock = Math.floor(st)
  }

  let nextLowStock = existing.lowStockThreshold ?? 5
  if (updates.lowStockThreshold !== undefined) {
    const lst = Number(updates.lowStockThreshold)
    if (!Number.isFinite(lst) || lst < 0) {
      return { success: false, error: 'Low-stock warning threshold cannot be negative.' }
    }
    nextLowStock = Math.floor(lst)
  }

  let nextStatus: ShopProductStatus = existing.status || 'Active'
  if (updates.status !== undefined) {
    const s = String(updates.status) as ShopProductStatus
    if (!VALID_SHOP_STATUSES.includes(s)) {
      return { success: false, error: 'Invalid product status.' }
    }
    nextStatus = s
  }

  let nextPhotos = existing.photos || (existing.imageUrl ? [existing.imageUrl] : [])
  if (updates.photos !== undefined) {
    nextPhotos = sanitizePhotoArray(updates.photos)
  } else if (updates.imageUrl !== undefined) {
    const img = sanitizeImageUrl(updates.imageUrl)
    nextPhotos = img ? [img, ...nextPhotos.filter((u) => u !== img)] : []
  }

  const nextCategory = updates.category !== undefined
    ? (sanitizeText(updates.category, 60) || existing.category)
    : existing.category

  const nextVariants = updates.variants !== undefined
    ? sanitizeStringArray(updates.variants, 20, 60)
    : existing.variants

  const updated: ShopItem = {
    ...existing,
    name: nextName,
    brand: updates.brand !== undefined ? sanitizeText(updates.brand, 80) || existing.brand : existing.brand,
    category: nextCategory,
    price: nextPrice,
    salePrice: nextSalePrice,
    stock: nextStock,
    lowStockThreshold: nextLowStock,
    description: updates.description !== undefined ? sanitizeText(updates.description, 1000) : existing.description,
    imageUrl: nextPhotos[0] || undefined,
    photos: nextPhotos.length > 0 ? nextPhotos : undefined,
    variants: nextVariants && nextVariants.length > 0 ? nextVariants : undefined,
    badge: updates.badge !== undefined ? (sanitizeText(updates.badge, 40) || undefined) : existing.badge,
    status: nextStatus,
    isRental: nextCategory === 'rental',
  }

  state.shopItems = items.map((i) => (i.id === cleanId ? updated : i))
  await savePickleballStateDocument(state)

  return { success: true, product: updated }
}

export async function deleteOrArchiveShopProducts(ids: string[]): Promise<{
  success: boolean
  deletedIds: string[]
  archivedIds: string[]
  message: string
  error?: string
}> {
  const cleanIds = Array.from(new Set((ids || []).map((id) => sanitizeText(id, 80)).filter(Boolean)))
  if (cleanIds.length === 0) {
    return { success: false, deletedIds: [], archivedIds: [], message: '', error: 'No products selected.' }
  }

  const state = await getPickleballStateDocument()
  const items: ShopItem[] = Array.isArray(state.shopItems) ? state.shopItems : []
  const orders: ShopOrder[] = Array.isArray(state.shopOrders) ? state.shopOrders : []

  const referencedIds = new Set<string>()
  for (const order of orders) {
    if (Array.isArray(order.items)) {
      for (const line of order.items) {
        if (line?.productId) referencedIds.add(line.productId)
      }
    }
  }

  const deletedIds: string[] = []
  const archivedIds: string[] = []

  const nextItems: ShopItem[] = []
  for (const item of items) {
    if (!cleanIds.includes(item.id)) {
      nextItems.push(item)
      continue
    }
    if (referencedIds.has(item.id)) {
      archivedIds.push(item.id)
      nextItems.push({ ...item, status: 'Archived' })
    } else {
      deletedIds.push(item.id)
    }
  }

  if (deletedIds.length === 0 && archivedIds.length === 0) {
    return { success: false, deletedIds: [], archivedIds: [], message: '', error: 'Matching products not found.' }
  }

  state.shopItems = nextItems
  await savePickleballStateDocument(state)

  if (deletedIds.length > 0) {
    await prisma.pickleballShopProduct.deleteMany({
      where: { id: { in: deletedIds } },
    }).catch(() => {})
  }

  const parts: string[] = []
  if (deletedIds.length > 0) parts.push(`permanently deleted ${deletedIds.length} product${deletedIds.length > 1 ? 's' : ''}`)
  if (archivedIds.length > 0) {
    parts.push(`archived ${archivedIds.length} product${archivedIds.length > 1 ? 's' : ''} (preserved because of existing order history)`)
  }

  return {
    success: true,
    deletedIds,
    archivedIds,
    message: `Successfully ${parts.join(' and ')}.`,
  }
}

export async function bulkUpdateShopPrices(params: {
  ids: string[]
  operation: 'increase' | 'decrease'
  mode: 'percent' | 'fixed'
  value: number
}): Promise<{ success: boolean; updatedCount: number; message?: string; error?: string }> {
  const cleanIds = Array.from(new Set((params.ids || []).map((id) => sanitizeText(id, 80)).filter(Boolean)))
  if (cleanIds.length === 0) {
    return { success: false, updatedCount: 0, error: 'Select at least one product to update prices.' }
  }

  const value = Number(params.value)
  if (!Number.isFinite(value) || value <= 0) {
    return { success: false, updatedCount: 0, error: 'Adjustment amount must be greater than 0.' }
  }
  if (params.mode === 'percent' && params.operation === 'decrease' && value >= 100) {
    return { success: false, updatedCount: 0, error: 'Percentage decrease must be less than 100%.' }
  }

  const state = await getPickleballStateDocument()
  const items: ShopItem[] = Array.isArray(state.shopItems) ? state.shopItems : []

  let updatedCount = 0
  state.shopItems = items.map((item) => {
    if (!cleanIds.includes(item.id)) return item

    const adjustPrice = (base: number) => {
      let next = base
      if (params.mode === 'percent') {
        const factor = params.operation === 'increase' ? 1 + value / 100 : 1 - value / 100
        next = base * factor
      } else {
        next = params.operation === 'increase' ? base + value : base - value
      }
      return Math.max(1, Math.round(next * 100) / 100)
    }

    const nextPrice = adjustPrice(item.price)
    const nextSalePrice = item.salePrice && item.salePrice > 0
      ? Math.min(nextPrice - 1, adjustPrice(item.salePrice))
      : undefined

    updatedCount++
    return {
      ...item,
      price: nextPrice,
      salePrice: nextSalePrice && nextSalePrice > 0 && nextSalePrice < nextPrice ? nextSalePrice : undefined,
    }
  })

  if (updatedCount === 0) {
    return { success: false, updatedCount: 0, error: 'No matching products found.' }
  }

  await savePickleballStateDocument(state)
  return {
    success: true,
    updatedCount,
    message: `Updated prices for ${updatedCount} product${updatedCount > 1 ? 's' : ''}.`,
  }
}

export async function manageShopCategory(params: {
  action: 'add' | 'rename' | 'delete'
  id?: string
  name?: string
}): Promise<{ success: boolean; categories: ShopCategoryItem[]; error?: string }> {
  const state = await getPickleballStateDocument()
  const categories: ShopCategoryItem[] = Array.isArray(state.shopCategories) && state.shopCategories.length > 0
    ? [...state.shopCategories]
    : [...initialShopCategories]

  if (params.action === 'add') {
    const name = sanitizeText(params.name, 80)
    if (!name) return { success: false, categories, error: 'Category name is required.' }
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    if (!slug) return { success: false, categories, error: 'Category name must contain letters or numbers.' }
    if (categories.some((c) => c.slug === slug || c.name.toLowerCase() === name.toLowerCase())) {
      return { success: false, categories, error: 'A category with that name already exists.' }
    }
    const newCat: ShopCategoryItem = {
      id: `cat-${Date.now().toString(36)}`,
      name,
      slug,
    }
    categories.push(newCat)
    state.shopCategories = categories
    await savePickleballStateDocument(state)
    return { success: true, categories }
  }

  if (params.action === 'rename') {
    const cleanId = sanitizeText(params.id, 80)
    const name = sanitizeText(params.name, 80)
    if (!cleanId || !name) {
      return { success: false, categories, error: 'Category ID and new name are required.' }
    }
    const target = categories.find((c) => c.id === cleanId)
    if (!target) return { success: false, categories, error: 'Category not found.' }
    if (categories.some((c) => c.id !== cleanId && c.name.toLowerCase() === name.toLowerCase())) {
      return { success: false, categories, error: 'Another category already uses this name.' }
    }
    const nextCategories = categories.map((c) => (c.id === cleanId ? { ...c, name } : c))
    state.shopCategories = nextCategories
    await savePickleballStateDocument(state)
    return { success: true, categories: nextCategories }
  }

  if (params.action === 'delete') {
    const cleanId = sanitizeText(params.id, 80)
    const target = categories.find((c) => c.id === cleanId)
    if (!target) return { success: false, categories, error: 'Category not found.' }
    if (target.slug === 'accessory') {
      return { success: false, categories, error: 'The default "Accessories" category cannot be deleted.' }
    }
    const remaining = categories.filter((c) => c.id !== cleanId)
    // Reassign orphaned products to fallback 'accessory'
    state.shopItems = (state.shopItems || []).map((item: ShopItem) =>
      item.category === target.slug ? { ...item, category: 'accessory' } : item
    )
    state.shopCategories = remaining
    await savePickleballStateDocument(state)
    await prisma.pickleballShopCategory.delete({ where: { id: cleanId } }).catch(() => {})
    return { success: true, categories: remaining }
  }

  return { success: false, categories, error: 'Unsupported category action.' }
}

export async function placeShopOrder(payload: {
  customerName: string
  customerPhone: string
  customerEmail?: string
  notes?: string
  paymentMethod?: string
  userId?: string
  items: { productId: string; quantity: number; variant?: string }[]
}): Promise<{ success: boolean; order?: ShopOrder; error?: string }> {
  const customerName = sanitizeText(payload.customerName, 120)
  const customerPhone = sanitizeText(payload.customerPhone, 50)
  const customerEmail = sanitizeText(payload.customerEmail, 120) || undefined
  const notes = sanitizeText(payload.notes, 400) || undefined

  if (!customerName || !customerPhone) {
    return { success: false, error: 'Customer name and contact phone are required.' }
  }

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    return { success: false, error: 'Your cart is empty.' }
  }

  const state = await getPickleballStateDocument()
  const items: ShopItem[] = Array.isArray(state.shopItems) ? [...state.shopItems] : []
  const orders: ShopOrder[] = Array.isArray(state.shopOrders) ? [...state.shopOrders] : []

  // Aggregate requested quantities per productId so multi-variant rows don't double-spend stock
  const qtyByProduct = new Map<string, number>()
  for (const line of payload.items) {
    const pid = sanitizeText(line.productId, 80)
    const qty = Math.floor(Number(line.quantity))
    if (!pid || !Number.isFinite(qty) || qty <= 0) {
      return { success: false, error: 'Invalid product or quantity in cart.' }
    }
    qtyByProduct.set(pid, (qtyByProduct.get(pid) || 0) + qty)
  }

  for (const [pid, totalQty] of qtyByProduct.entries()) {
    const product = items.find((i) => i.id === pid)
    if (!product || (product.status || 'Active') !== 'Active') {
      return { success: false, error: 'One or more products in your cart are unavailable.' }
    }
    if (product.stock < totalQty) {
      return { success: false, error: `Only ${product.stock} left in stock for ${product.name}.` }
    }
  }

  const orderLines = payload.items.map((line) => {
    const product = items.find((i) => i.id === line.productId)!
    const qty = Math.floor(Number(line.quantity))
    const unitPrice = product.salePrice && product.salePrice > 0 && product.salePrice < product.price
      ? product.salePrice
      : product.price
    return {
      productId: product.id,
      productName: product.name,
      ...(line.variant ? { variant: sanitizeText(line.variant, 60) } : {}),
      quantity: qty,
      unitPrice,
      subtotal: Math.round(unitPrice * qty * 100) / 100,
    }
  })

  const totalAmount = Math.round(orderLines.reduce((sum, l) => sum + l.subtotal, 0) * 100) / 100
  const allowedMethods = ['GCash', 'Maya', 'Cash', 'Pay at Counter']
  const paymentMethod = (allowedMethods.includes(String(payload.paymentMethod || ''))
    ? payload.paymentMethod
    : 'GCash') as ShopOrder['paymentMethod']

  const newOrder: ShopOrder = {
    id: `ord-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    orderNumber: `SHP-${Date.now().toString().slice(-6)}`,
    ...(payload.userId ? { userId: payload.userId } : {}),
    customerName,
    customerPhone,
    customerEmail,
    notes,
    items: orderLines,
    totalAmount,
    paymentMethod,
    paymentStatus: 'pending',
    status: 'Pending',
    createdAt: new Date().toISOString(),
  }

  state.shopItems = items.map((item) => {
    const orderedQty = qtyByProduct.get(item.id)
    if (!orderedQty) return item
    return { ...item, stock: Math.max(0, item.stock - orderedQty) }
  })
  state.shopOrders = [newOrder, ...orders]

  await savePickleballStateDocument(state)

  await logTransaction({
    reference: newOrder.orderNumber,
    type: 'shop_order',
    amount: newOrder.totalAmount,
    paymentMethod: paymentMethod.toLowerCase(),
    paymentStatus: 'pending',
    description: `Pro Shop Order ${newOrder.orderNumber} (${orderLines.map((l) => `${l.quantity}x ${l.productName}`).join(', ')})`,
    customerName: newOrder.customerName,
    customerEmail: newOrder.customerEmail,
    relatedId: newOrder.id,
  }).catch(() => {})

  return { success: true, order: newOrder }
}

export async function updateShopOrderStatus(
  orderId: string,
  nextStatus: ShopOrderStatus
): Promise<{ success: boolean; order?: ShopOrder; error?: string }> {
  if (!VALID_ORDER_STATUSES.includes(nextStatus)) {
    return { success: false, error: 'Invalid order status.' }
  }

  const state = await getPickleballStateDocument()
  const orders: ShopOrder[] = Array.isArray(state.shopOrders) ? [...state.shopOrders] : []
  const items: ShopItem[] = Array.isArray(state.shopItems) ? [...state.shopItems] : []
  const existing = orders.find((o) => o.id === orderId)
  if (!existing) {
    return { success: false, error: 'Order not found.' }
  }

  const wasCancelled = existing.status === 'Cancelled'
  const isNowCancelled = nextStatus === 'Cancelled'

  if (!wasCancelled && isNowCancelled) {
    // Restore product stock when an order is cancelled
    const restoreMap = new Map<string, number>()
    for (const line of existing.items || []) {
      restoreMap.set(line.productId, (restoreMap.get(line.productId) || 0) + (Number(line.quantity) || 0))
    }
    state.shopItems = items.map((item) => {
      const addBack = restoreMap.get(item.id)
      return addBack ? { ...item, stock: item.stock + addBack } : item
    })
  } else if (wasCancelled && !isNowCancelled) {
    // Re-activating a cancelled order requires verifying & re-deducting stock
    const deductMap = new Map<string, number>()
    for (const line of existing.items || []) {
      deductMap.set(line.productId, (deductMap.get(line.productId) || 0) + (Number(line.quantity) || 0))
    }
    for (const [pid, qty] of deductMap.entries()) {
      const prod = items.find((i) => i.id === pid)
      if (!prod || prod.stock < qty) {
        return { success: false, error: `Insufficient stock to reactivate order (${prod?.name || pid}).` }
      }
    }
    state.shopItems = items.map((item) => {
      const take = deductMap.get(item.id)
      return take ? { ...item, stock: Math.max(0, item.stock - take) } : item
    })
  }

  const nextPaymentStatus: 'paid' | 'pending' =
    nextStatus === 'Paid' || nextStatus === 'Shipped/Ready' || nextStatus === 'Completed'
      ? 'paid'
      : nextStatus === 'Pending'
      ? 'pending'
      : existing.paymentStatus

  const updatedOrder: ShopOrder = {
    ...existing,
    status: nextStatus,
    paymentStatus: nextPaymentStatus,
    updatedAt: new Date().toISOString(),
  }

  state.shopOrders = orders.map((o) => (o.id === orderId ? updatedOrder : o))
  await savePickleballStateDocument(state)

  await prisma.pickleballTransaction.updateMany({
    where: { reference: updatedOrder.orderNumber },
    data: {
      paymentStatus: isNowCancelled ? 'failed' : nextPaymentStatus === 'paid' ? 'completed' : 'pending',
    },
  }).catch(() => {})

  return { success: true, order: updatedOrder }
}
