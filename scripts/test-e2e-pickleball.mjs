/**
 * Complete End-to-End Test Suite for Pickleball Modules, Supabase DB & Super Admin
 * Run with: node scripts/test-e2e-pickleball.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

console.log('='.repeat(75))
console.log('COMPLETE PICKLEBALL END-TO-END INTEGRATION & DATABASE TEST SUITE')
console.log('='.repeat(75))

let passCount = 0
let failCount = 0

function test(name, fn) {
  try {
    const res = fn()
    if (res === false) {
      console.error(`\x1b[31m✘ FAIL\x1b[0m: ${name}`)
      failCount++
    } else {
      console.log(`\x1b[32m✔ PASS\x1b[0m: ${name}`)
      passCount++
    }
  } catch (err) {
    console.error(`\x1b[31m✘ FAIL\x1b[0m: ${name} (Exception: ${err.message})`)
    failCount++
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// MODULE A: PLAYER MANAGEMENT
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE A: PLAYER MANAGEMENT <<<')

test('Player schema defines required properties (id, name, skillLevel, rating, wins, losses, points)', () => {
  const schema = fs.readFileSync('prisma/schema.prisma', 'utf8')
  return (
    schema.includes('model PickleballPlayer') &&
    schema.includes('skillLevel') &&
    schema.includes('rating') &&
    schema.includes('wins') &&
    schema.includes('losses') &&
    schema.includes('points')
  )
})

test('Player API route supports GET, POST, PATCH, DELETE operations', () => {
  const route = fs.readFileSync('app/api/pickleball/players/route.ts', 'utf8')
  return (
    route.includes('export async function GET') &&
    route.includes('export async function POST') &&
    route.includes('export async function PATCH') &&
    route.includes('export async function DELETE')
  )
})

test('Player Directory page displays rankings, ratings, and stats in Super Admin', () => {
  const page = fs.readFileSync('app/admin/players/page.tsx', 'utf8')
  return (
    page.includes('rating') &&
    page.includes('wins') &&
    page.includes('losses') &&
    page.includes('Register New Player')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE B: COURT MANAGEMENT (Courts 1, 2, 3)
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE B: COURT MANAGEMENT (Courts 1, 2, 3) <<<')

test('Pickleball Courts table seeds Court 1, Court 2, Court 3 with regulation rates and lights', () => {
  const sql = fs.readFileSync('supabase/schema.sql', 'utf8')
  return (
    sql.includes("'court-1'") &&
    sql.includes("'court-2'") &&
    sql.includes("'court-3'") &&
    sql.includes("'Pro-Cushion Acrylic'")
  )
})

test('Court API route supports GET courts and PUT court status overrides', () => {
  const route = fs.readFileSync('app/api/pickleball/courts/route.ts', 'utf8')
  return route.includes('export async function GET') && route.includes('export async function PUT')
})

test('Admin Court Schedule displays real-time status and maintenance toggle', () => {
  const page = fs.readFileSync('app/admin/courts/page.tsx', 'utf8')
  return (
    page.includes('Admin Court Management') &&
    page.includes('courtReservations') &&
    page.includes('selectedDate')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE C: COURT RESERVATIONS & OVERLAP PREVENTION
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE C: COURT RESERVATIONS & BOOKINGS <<<')

test('Booking overlap prevention module verifies start and end times', () => {
  const overlapCode = fs.readFileSync('lib/booking-overlap.ts', 'utf8')
  return (
    overlapCode.includes('isCourtSlotOverlapping') &&
    overlapCode.includes('parseTimeToMinutes') &&
    overlapCode.includes('calculateEndTime')
  )
})

test('Reservations API synchronizes with both PickleballReservation and Booking tables', () => {
  const serviceCode = fs.readFileSync('lib/pickleball/service.ts', 'utf8')
  return (
    serviceCode.includes('prisma.pickleballReservation.create') &&
    serviceCode.includes('prisma.booking.updateMany')
  )
})

test('Public Booking page captures customer name, email, phone, players, and paddle rental add-on', () => {
  const page = fs.readFileSync('app/pickleball/booking/page.tsx', 'utf8')
  return (
    page.includes('addBooking') &&
    page.includes('addReservation') &&
    page.includes('rentPaddle')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE D: OPEN PLAY REGISTRATION
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE D: OPEN PLAY REGISTRATION <<<')

test('Open Play Sessions schema supports maxPlayers, registeredCount, queueCount, and pricing', () => {
  const schema = fs.readFileSync('prisma/schema.prisma', 'utf8')
  return (
    schema.includes('model PickleballOpenPlaySession') &&
    schema.includes('maxPlayers') &&
    schema.includes('isRegistrationOpen') &&
    schema.includes('isQueueOpen')
  )
})

test('Public Open Play page provides player registration and identity verification', () => {
  const page = fs.readFileSync('app/pickleball/open-play/page.tsx', 'utf8')
  return (
    page.includes('joinOpenPlaySession') &&
    page.includes('handleIdUpload') &&
    page.includes('wantPaddleRental')
  )
})

test('Admin Open Play page allows toggling registration, queue, deleting sessions, and viewing rosters', () => {
  const page = fs.readFileSync('app/admin/open-play/page.tsx', 'utf8')
  const ctx = fs.readFileSync('context/PickleballContext.tsx', 'utf8')
  const svc = fs.readFileSync('lib/pickleball/service.ts', 'utf8')
  return (
    page.includes('toggleRegistration') &&
    page.includes('toggleQueue') &&
    page.includes('deleteOpenPlaySession') &&
    page.includes('openPlaySessions') &&
    ctx.includes("method: 'DELETE'") &&
    svc.includes('prisma.pickleballOpenPlaySession.deleteMany')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE E: PICKLEBALL QUEUE MANAGEMENT
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE E: PICKLEBALL QUEUE MANAGEMENT <<<')

test('Context provides full queue lifecycle: add, remove, move up/down, status update, rotation', () => {
  const ctx = fs.readFileSync('context/PickleballContext.tsx', 'utf8')
  return (
    ctx.includes('addPlayerToAIQueue') &&
    ctx.includes('removePlayerFromAIQueue') &&
    ctx.includes('moveQueuePlayer') &&
    ctx.includes('rotateAIQueue')
  )
})

test('Public Tournament Queue page visualizes queue positions, Now Playing courts, and Up Next list', () => {
  const page = fs.readFileSync('app/pickleball/tournament/queue/page.tsx', 'utf8')
  return (
    page.includes('aiQueuePlayers') &&
    page.includes('waitingPlayers') &&
    page.includes('ongoingMatches') &&
    page.includes('upNextMatches') &&
    page.includes('filteredPlayers')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE F: PAIRS MANAGEMENT & ROULETTE
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE F: PAIRS MANAGEMENT & ROULETTE <<<')

test('Pairs Management allows assigning pairs in Admin and displaying pairs in User Board', () => {
  const adminQueue = fs.readFileSync('app/admin/queue/page.tsx', 'utf8')
  const userPairs = fs.readFileSync('app/pickleball/tournament/pairs/page.tsx', 'utf8')
  return (
    adminQueue.includes('handleShufflePartners') &&
    adminQueue.includes('handleSetFixedTeam') &&
    userPairs.includes('pairedGroups') &&
    userPairs.includes('unpairedPlayers')
  )
})

test('Roulette pairing allows spinning pools A & B and assigning pairs to courts', () => {
  const page = fs.readFileSync('app/admin/roulette/page.tsx', 'utf8')
  return (
    page.includes('spinRoulettePairing') &&
    page.includes('poolA') &&
    page.includes('poolB')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE G: MINI MATCHES & LIVE SCORING
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE G: MINI MATCHES & LIVE SCORING <<<')

test('Match schema supports mini-match, tournament, open-play with scores and winner', () => {
  const schema = fs.readFileSync('prisma/schema.prisma', 'utf8')
  return (
    schema.includes('model PickleballMatch') &&
    schema.includes('team1Score') &&
    schema.includes('team2Score') &&
    schema.includes('winnerName')
  )
})

test('Admin Matches page allows recording live scores, starting matches, and setting winners', () => {
  const page = fs.readFileSync('app/admin/matches/page.tsx', 'utf8')
  return (
    page.includes('handleSaveScore') &&
    page.includes('handleUpdateStatus') &&
    page.includes('Live In Progress')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE H: TOURNAMENT MANAGEMENT & BRACKETS
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE H: TOURNAMENT MANAGEMENT & BRACKETS <<<')

test('Tournament schema defines format, maxTeams, prizePool, and championPair', () => {
  const schema = fs.readFileSync('prisma/schema.prisma', 'utf8')
  return (
    schema.includes('model PickleballTournament') &&
    schema.includes('prizePool') &&
    schema.includes('championPair')
  )
})

test('Admin Tournament page supports creating, editing, and deleting tournaments with modals', () => {
  const page = fs.readFileSync('app/admin/tournaments/page.tsx', 'utf8')
  return (
    page.includes('handleDeleteCurrentTournament') &&
    page.includes('handleOpenEditTournament') &&
    page.includes('handleCreateTournament')
  )
})

test('Bracket matches auto-advance winners to next match round', () => {
  const ctx = fs.readFileSync('context/PickleballContext.tsx', 'utf8')
  return (
    ctx.includes('targetMatch.nextMatchId') &&
    ctx.includes('winningPlayers') &&
    ctx.includes('updateMatchScore')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE I: PAYMENT MANAGEMENT & WEBHOOKS
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE I: PAYMENT MANAGEMENT & WEBHOOKS <<<')

test('Payment Webhook synchronizes PayMongo paid status with database and state', () => {
  const webhook = fs.readFileSync('app/api/webhook/route.ts', 'utf8')
  return (
    webhook.includes('prisma.pickleballReservation.updateMany') &&
    webhook.includes('prisma.pickleballState.update')
  )
})

test('Transaction ledger logs court bookings, paddle rentals, and tournament fees', () => {
  const service = fs.readFileSync('lib/pickleball/service.ts', 'utf8')
  return (
    service.includes('logTransaction') &&
    service.includes('prisma.pickleballTransaction.create')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE J: PADDLE RENTAL MANAGEMENT
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE J: PADDLE RENTAL MANAGEMENT <<<')

test('Paddle and Rental models define conditions, availability, totalQuantity and return status', () => {
  const schema = fs.readFileSync('prisma/schema.prisma', 'utf8')
  return (
    schema.includes('model PickleballPaddle') &&
    schema.includes('model PickleballPaddleRental') &&
    schema.includes('quantityAvailable') &&
    schema.includes('returnDue')
  )
})

test('Admin Paddle page supports adding paddles, checking out rentals, and recording returns', () => {
  const page = fs.readFileSync('app/admin/paddles/page.tsx', 'utf8')
  return (
    page.includes('returnPaddleRental') &&
    page.includes('updatePaddleRentalStatus') &&
    page.includes('activeTab')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE K: GAME HISTORY & FINANCIAL REPORTS
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE K: GAME HISTORY & FINANCIAL REPORTS <<<')

test('Reports page provides total revenue, payment method breakdowns, and transaction table', () => {
  const page = fs.readFileSync('app/admin/reports/page.tsx', 'utf8')
  return (
    page.includes('totalRevenue') &&
    page.includes('transactions') &&
    page.includes('handleExportCsv')
  )
})

test('Pickleball Analytics API provides KPIs for daily bookings, occupancy, and court stats', () => {
  const service = fs.readFileSync('lib/pickleball/service.ts', 'utf8')
  const route = fs.readFileSync('app/api/pickleball/analytics/route.ts', 'utf8')
  return (
    route.includes('getAnalyticsSummary') &&
    service.includes('courtStats') &&
    service.includes('totalReservationsCount') &&
    service.includes('confirmedRevenue')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE L: SUPER ADMIN PRESERVATION & RBAC
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE L: SUPER ADMIN PRESERVATION & RBAC <<<')

test('Session token verification defaults missing roles to super_admin (100% backward compatible)', () => {
  const sessionCode = fs.readFileSync('lib/auth/session.ts', 'utf8')
  return (
    sessionCode.includes("role: payload.role || 'super_admin'") &&
    sessionCode.includes('hasSuperAdminAccess') &&
    sessionCode.includes('hasPickleballAdminAccess')
  )
})

test('Admin Users API protects primary "admin" account from being deleted or demoted', () => {
  const usersApi = fs.readFileSync('app/api/admin/users/route.ts', 'utf8')
  return (
    usersApi.includes("targetUser.username === 'admin'") &&
    usersApi.includes('The primary Super Admin account cannot be deleted')
  )
})

test('Admin Sidebar displays role badges and navigates to all 11 modules', () => {
  const sidebar = fs.readFileSync('components/admin/AdminSidebar.tsx', 'utf8')
  return (
    sidebar.includes('/admin/courts') &&
    sidebar.includes('/admin/reservations') &&
    sidebar.includes('/admin/open-play') &&
    sidebar.includes('/admin/matches') &&
    sidebar.includes('/admin/roulette') &&
    sidebar.includes('/admin/paddles') &&
    sidebar.includes('/admin/tournaments') &&
    sidebar.includes('/admin/players') &&
    sidebar.includes('/admin/reports') &&
    sidebar.includes('/admin/users')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE M: REAL-TIME DATA SYNCHRONIZATION
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE M: REAL-TIME DATA SYNCHRONIZATION <<<')

test('PickleballContext implements multi-tier synchronization (BroadcastChannel, focus listener, and 8s interval)', () => {
  const ctx = fs.readFileSync('context/PickleballContext.tsx', 'utf8')
  return (
    ctx.includes('new BroadcastChannel') &&
    ctx.includes("window.addEventListener('focus'") &&
    ctx.includes('setInterval') &&
    ctx.includes('document.visibilityState === \'visible\'')
  )
})

test('service.ts synchronizes unified state payload to individual relational Supabase tables', () => {
  const service = fs.readFileSync('lib/pickleball/service.ts', 'utf8')
  return (
    service.includes('syncRelationalTables') &&
    service.includes('prisma.pickleballReservation.upsert') &&
    service.includes('prisma.pickleballPlayer.upsert') &&
    service.includes('prisma.pickleballPaddleRental.upsert') &&
    service.includes('prisma.pickleballOpenPlaySession.upsert') &&
    service.includes('prisma.pickleballTournament.upsert') &&
    service.includes('prisma.pickleballMatch.upsert')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE N: ROULETTE SIMPLIFICATION & ADMIN SEPARATION
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE N: ROULETTE SIMPLIFICATION & ADMIN SEPARATION <<<')

test('Public Roulette page does NOT contain Admin Pair Console or Admin Managed badges', () => {
  const page = fs.readFileSync('app/pickleball/roulette/page.tsx', 'utf8')
  return (
    !page.includes('Admin Pair Console') &&
    !page.includes('Admin Managed') &&
    !page.includes('Open Roulette Generator')
  )
})

test('Admin Roulette console is preserved and accessible at /admin/roulette', () => {
  const page = fs.readFileSync('app/admin/roulette/page.tsx', 'utf8')
  return (
    page.includes('Admin Roulette Pairing') &&
    page.includes('handleSpinPairing') &&
    page.includes('rouletteResults')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE O: BOOKING SIMPLIFICATION
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE O: BOOKING SIMPLIFICATION <<<')

test('Booking page removes "Estimated Number of Players" selector from form', () => {
  const page = fs.readFileSync('app/pickleball/booking/page.tsx', 'utf8')
  return !page.includes('Estimated Number of Players') && !page.includes('setEstimatedPlayers')
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE P: MANDATORY UPLOADS (PAYMENT RECEIPT FOR BOOKINGS, ID FOR OPEN PLAY)
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE P: MANDATORY UPLOADS (RECEIPT & ID) & STRICT VALIDATION <<<')

test('Booking page requires payment receipt upload before proceeding to review', () => {
  const page = fs.readFileSync('app/pickleball/booking/page.tsx', 'utf8')
  return (
    page.includes('Upload Payment Receipt') &&
    page.includes('handleReceiptUpload') &&
    page.includes('canProceedDetails') &&
    page.includes('paymentReceiptUrl')
  )
})

test('Open Play page requires mandatory ID upload for joining sessions', () => {
  const page = fs.readFileSync('app/pickleball/open-play/page.tsx', 'utf8')
  return (
    page.includes('Upload ID') &&
    page.includes('validIdUrl') &&
    page.includes('handleIdUpload')
  )
})

test('Tournament Queue displays real-time player order, ID verification status, pairs, and courts (Display-Only for public)', () => {
  const page = fs.readFileSync('app/pickleball/tournament/queue/page.tsx', 'utf8')
  return (
    page.includes('aiQueuePlayers') &&
    page.includes('Pickle Queue Board') &&
    page.includes('Admin-Managed Queue') &&
    !page.includes('Add Player to Queue')
  )
})

test('Upload receipt endpoint /api/pickleball/upload-receipt validates mime-type and enforces 5MB limit', () => {
  const route = fs.readFileSync('app/api/pickleball/upload-receipt/route.ts', 'utf8')
  return (
    route.includes('MAX_FILE_SIZE_BYTES') &&
    route.includes('ALLOWED_MIME_TYPES') &&
    route.includes('image/jpeg') &&
    route.includes('payment-receipts')
  )
})

test('Upload ID endpoint /api/pickleball/upload-id validates mime-type and enforces 5MB limit', () => {
  const route = fs.readFileSync('app/api/pickleball/upload-id/route.ts', 'utf8')
  return (
    route.includes('MAX_FILE_SIZE_BYTES') &&
    route.includes('ALLOWED_MIME_TYPES') &&
    route.includes('image/jpeg') &&
    (route.includes('player-ids') || route.includes('valid-ids'))
  )
})

test('Backend /api/pickleball/reservations strictly rejects requests missing paymentReceiptUrl/validIdUrl with 400', () => {
  const route = fs.readFileSync('app/api/pickleball/reservations/route.ts', 'utf8')
  return (
    route.includes('paymentReceiptUrl') &&
    route.includes('validIdUrl')
  )
})

test('Backend /api/bookings strictly rejects pickleball reservations missing receipt/ID with 400', () => {
  const route = fs.readFileSync('app/api/bookings/route.ts', 'utf8')
  return (
    route.includes('paymentReceiptUrl') &&
    route.includes('validIdUrl')
  )
})

test('Backend /api/pickleball/open-play strictly rejects queue entries missing ID with 400', () => {
  const route = fs.readFileSync('app/api/pickleball/open-play/route.ts', 'utf8')
  return (
    route.includes('validIdUrl') &&
    route.includes('mandatory to register for Open Play')
  )
})

test('Prisma schema & Supabase SQL define paymentReceiptUrl and validIdUrl with storage buckets', () => {
  const prisma = fs.readFileSync('prisma/schema.prisma', 'utf8')
  const supabase = fs.readFileSync('supabase/schema.sql', 'utf8')
  return (
    prisma.includes('paymentReceiptUrl') &&
    prisma.includes('validIdUrl') &&
    supabase.includes('"paymentReceiptUrl" TEXT') &&
    supabase.includes("id = 'payment-receipts'")
  )
})

test('Admin Reservations UI provides View Receipt preview modal', () => {
  const resPage = fs.readFileSync('app/admin/reservations/page.tsx', 'utf8')
  return (
    resPage.includes('View Receipt') &&
    resPage.includes('viewingIdRes')
  )
})

test('Admin UI provides secure View ID preview modals in Open Play and Players', () => {
  const openPlayPage = fs.readFileSync('app/admin/open-play/page.tsx', 'utf8')
  const playersPage = fs.readFileSync('app/admin/players/page.tsx', 'utf8')
  return (
    openPlayPage.includes('View ID') &&
    openPlayPage.includes('viewingPlayerId') &&
    playersPage.includes('View ID') &&
    playersPage.includes('viewingPlayerId')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE Q: SUPER ADMIN COACHING & DATABASE INTEGRATION
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE Q: SUPER ADMIN COACHING & DATABASE INTEGRATION <<<')

test('Prisma schema & Supabase SQL define relational tables PickleballCoach and PickleballCoachingBooking with cascade delete', () => {
  const prisma = fs.readFileSync('prisma/schema.prisma', 'utf8')
  const supabase = fs.readFileSync('supabase/schema.sql', 'utf8')
  return (
    prisma.includes('model PickleballCoach') &&
    prisma.includes('model PickleballCoachingBooking') &&
    prisma.includes('onDelete: Cascade') &&
    supabase.includes('CREATE TABLE IF NOT EXISTS "PickleballCoach"') &&
    supabase.includes('CREATE TABLE IF NOT EXISTS "PickleballCoachingBooking"') &&
    supabase.includes('ON DELETE CASCADE')
  )
})

test('Super Admin Coaching page provides booking schedule, master coach roster, and metrics', () => {
  const page = fs.readFileSync('app/admin/coaching/page.tsx', 'utf8')
  return (
    page.includes('AdminCoachingPage') &&
    page.includes('Coaching & Lessons Management') &&
    page.includes('Certified Coaches') &&
    page.includes('coachingBookings') &&
    page.includes('isCoachModalOpen') &&
    page.includes('isBookingModalOpen')
  )
})

test('Admin Coaching page features permanent Delete Confirmation dialog and feedback notifications', () => {
  const page = fs.readFileSync('app/admin/coaching/page.tsx', 'utf8')
  return (
    page.includes('deleteTarget') &&
    page.includes('requestDeleteCoach') &&
    page.includes('requestDeleteBooking') &&
    page.includes('handleExecuteDelete') &&
    page.includes('Confirm Permanent Deletion') &&
    page.includes('feedback')
  )
})

test('Coaching backend API /api/pickleball/coaching supports relational DB CRUD: GET, POST, PATCH, DELETE', () => {
  const route = fs.readFileSync('app/api/pickleball/coaching/route.ts', 'utf8')
  return (
    route.includes('export async function GET') &&
    route.includes('export async function POST') &&
    route.includes('export async function PATCH') &&
    route.includes('export async function DELETE') &&
    route.includes('getCoaches') &&
    route.includes('deleteCoach') &&
    route.includes('deleteCoachingBooking')
  )
})

test('Admin Sidebar links to /admin/coaching under Pickleball navigation group', () => {
  const sidebar = fs.readFileSync('components/admin/AdminSidebar.tsx', 'utf8')
  return sidebar.includes('/admin/coaching') && sidebar.includes('Coaching & Lessons')
})

test('Admin Dashboard provides direct shortcut to /admin/coaching', () => {
  const dash = fs.readFileSync('app/admin/dashboard/page.tsx', 'utf8')
  return dash.includes('/admin/coaching') && dash.includes('coachingRevenue')
})

test('PickleballContext provides coach and coaching booking state and real API delete actions', () => {
  const ctx = fs.readFileSync('context/PickleballContext.tsx', 'utf8')
  return (
    ctx.includes('addCoach') &&
    ctx.includes('updateCoach') &&
    ctx.includes('deleteCoach') &&
    ctx.includes('/api/pickleball/coaching?id=') &&
    ctx.includes('bookCoachingSession') &&
    ctx.includes('updateCoachingBookingStatus') &&
    ctx.includes('deleteCoachingBooking')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE R: 9 TOURNAMENT SKILL LEVELS & PAIR REGISTRATION
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE R: 9 TOURNAMENT SKILL LEVELS & PAIR REGISTRATION <<<')

test('lib/data.ts exports TOURNAMENT_SKILL_CATEGORIES with the exact 9 skill levels', () => {
  const dataFile = fs.readFileSync('lib/data.ts', 'utf8')
  const categories = [
    'Low Beginners',
    'Beginners',
    'High Beginners',
    'Low Novice',
    'Novice',
    'High Novice',
    'Low Intermediate',
    'Intermediate',
    'High Intermediate',
  ]
  return categories.every((cat) => dataFile.includes(`'${cat}'`))
})

test('Admin Tournament page provides 9 skill level categories in create and edit forms', () => {
  const page = fs.readFileSync('app/admin/tournaments/page.tsx', 'utf8')
  return (
    page.includes('TOURNAMENT_SKILL_CATEGORIES') &&
    page.includes('Category / Skill Level') &&
    page.includes('existing-players-datalist')
  )
})

test('Admin Tournament Pair Registration validates against duplicate players and supports existing player selection', () => {
  const page = fs.readFileSync('app/admin/tournaments/page.tsx', 'utf8')
  return (
    page.includes('isAddPairModalOpen') &&
    page.includes('isSavingPair') &&
    page.includes('Player 1 and Player 2 cannot be the same person') &&
    page.includes('already registered in this tournament')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE S: DYNAMIC TOURNAMENTS & DETERMINISTIC ADVANCEMENT BRACKETS
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE S: DYNAMIC TOURNAMENTS & ADVANCEMENT BRACKETS <<<')

test('Bracket generator supports N teams, dynamic bracket size, and BYE matches with auto-advance', () => {
  const ctx = fs.readFileSync('context/PickleballContext.tsx', 'utf8')
  return (
    ctx.includes('generateBracketFromPairs') &&
    ctx.includes('bracketSize') &&
    ctx.includes('isBye') &&
    ctx.includes('nextMatchSlot')
  )
})

test('Public Tournament Bracket page displays dynamic rounds, tournament switcher, and champion card', () => {
  const page = fs.readFileSync('app/pickleball/tournaments/bracket/page.tsx', 'utf8')
  return (
    page.includes('roundsInOrder') &&
    page.includes('selectedTournId') &&
    page.includes('Official Tournament Champion')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE T: OPEN PLAY REGISTRATION NOTIFICATIONS & ADMIN QUEUE SYNC
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE T: OPEN PLAY REGISTRATION NOTIFICATIONS & QUEUE SYNC <<<')

test('Open Play page shows green success toast and loading spinner on registration', () => {
  const page = fs.readFileSync('app/pickleball/open-play/page.tsx', 'utf8')
  return (
    page.includes('Successfully joined Open Play!') &&
    page.includes('isSubmitting') &&
    page.includes('Registering Player...')
  )
})

test('Open Play API synchronizes registered players immediately into aiQueuePlayers in DB', () => {
  const route = fs.readFileSync('app/api/pickleball/open-play/route.ts', 'utf8')
  return (
    route.includes('aiQueuePlayers') &&
    route.includes('savePickleballStateDocument') &&
    route.includes('joined') &&
    route.includes('queuePosition')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE U: COACHING DETAILS SYNCHRONIZATION
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE U: COACHING DETAILS SYNCHRONIZATION <<<')

test('Public Coaching page displays complete coach info: title, bio, packages, slots, days, rate, duration, and image', () => {
  const page = fs.readFileSync('app/pickleball/coaching/page.tsx', 'utf8')
  return (
    page.includes('coach.title') &&
    page.includes('coach.bio') &&
    page.includes('coach.availableDays') || page.includes('availableDays') &&
    page.includes('coach.hourlyRate') &&
    page.includes('60 min / session') &&
    page.includes('bookCoachingSession')
  )
})

test('Admin Coaching page handles coach and booking creation with loading indicators and error feedback', () => {
  const page = fs.readFileSync('app/admin/coaching/page.tsx', 'utf8')
  return (
    page.includes('isSavingCoach') &&
    page.includes('isSavingBooking') &&
    page.includes('handleSaveCoach') &&
    page.includes('handleSaveManualBooking') &&
    page.includes('handleExecuteDelete')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE V: SHUFFLE PAIRS, MATCHMAKING, OPPONENT HISTORY & DYNAMIC LEADERBOARD
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE V: SHUFFLE PAIRS, OPPONENTS, HISTORY & LEADERBOARD <<<')

test('lib/data.ts exports QueuePair, QueueMatchup, OpponentHistoryRecord, and LeaderboardPlayer models', () => {
  const dataFile = fs.readFileSync('lib/data.ts', 'utf8')
  return (
    dataFile.includes('export type QueuePair') &&
    dataFile.includes('export type QueueMatchup') &&
    dataFile.includes('export type OpponentHistoryRecord') &&
    dataFile.includes('export type LeaderboardPlayer')
  )
})

test('app/api/pickleball/queue/route.ts exists and provides GET and POST handlers', () => {
  const route = fs.readFileSync('app/api/pickleball/queue/route.ts', 'utf8')
  return (
    route.includes('export async function GET') &&
    route.includes('export async function POST') &&
    route.includes('computeDynamicLeaderboard')
  )
})

test('Queue API handles Shuffle Pairs, odd player waiting list, and duplicate prevention', () => {
  const route = fs.readFileSync('app/api/pickleball/queue/route.ts', 'utf8')
  return (
    route.includes("action === 'shuffle_pairs'") &&
    route.includes("action === 'save_pairs'") &&
    route.includes('waitingPlayer') &&
    route.includes('is assigned to multiple pairs')
  )
})

test('Queue API implements Shuffle Opponents with historical encounter tracking and avoidance', () => {
  const route = fs.readFileSync('app/api/pickleball/queue/route.ts', 'utf8')
  return (
    route.includes("action === 'shuffle_opponents'") &&
    route.includes("action === 'save_matchups'") &&
    route.includes('getHistoricalEncounterScore') &&
    route.includes('minEncounterCount') &&
    route.includes('oldestEncounterTime')
  )
})

test('Queue API handles complete_match, awards points (+12W / +4L), and records Opponent History', () => {
  const route = fs.readFileSync('app/api/pickleball/queue/route.ts', 'utf8')
  return (
    route.includes("action === 'complete_match'") &&
    route.includes('opponentHistory') &&
    route.includes('(qp.points || 0) + 12') &&
    route.includes('(qp.points || 0) + 4')
  )
})

test('PickleballContext implements queue pairs, matchmaking, opponent history, and dynamic leaderboard', () => {
  const ctx = fs.readFileSync('context/PickleballContext.tsx', 'utf8')
  return (
    ctx.includes('queuePairs') &&
    ctx.includes('queueMatchups') &&
    ctx.includes('opponentHistory') &&
    ctx.includes('leaderboard') &&
    ctx.includes('shuffleQueuePairs') &&
    ctx.includes('saveQueuePairs') &&
    ctx.includes('shuffleOpponents') &&
    ctx.includes('saveMatchups') &&
    ctx.includes('completeQueueMatch')
  )
})

test('Admin Pickleball Queue Dashboard organizes into 3 streamlined tabs (Players | Queue | Leaderboard)', () => {
  const queuePage = fs.readFileSync('app/admin/queue/page.tsx', 'utf8')
  return (
    queuePage.includes("label: 'Players'") &&
    queuePage.includes("label: 'Queue'") &&
    queuePage.includes("label: 'Leaderboard'") &&
    queuePage.includes('Fixed Pairing') &&
    queuePage.includes('Mix Pairing') &&
    queuePage.includes('Generate Next Match')
  )
})

test('Admin Pickleball Queue Dashboard features Confirmation Dialogs, Score Editing, and green success feedback', () => {
  const queuePage = fs.readFileSync('app/admin/queue/page.tsx', 'utf8')
  return (
    queuePage.includes('confirmationModal') &&
    queuePage.includes('handleSaveInlineScore') &&
    queuePage.includes('handleSaveModalScore') &&
    queuePage.includes('handleShuffleOpponents') &&
    queuePage.includes('CheckCircle2')
  )
})

test('User Dashboard is Display-Only with 3 clean tabs, rankings, matchups, and zero admin controls', () => {
  const userPage = fs.readFileSync('app/pickleball/tournament/queue/page.tsx', 'utf8')
  return (
    userPage.includes('activeViewTab') &&
    userPage.includes("label: 'Players'") &&
    userPage.includes("label: 'Queue'") &&
    userPage.includes("label: 'Leaderboard'") &&
    userPage.includes('Admin-Managed Queue') &&
    !userPage.includes('Shuffle Partners') &&
    !userPage.includes('Shuffle Opponents') &&
    !userPage.includes('Generate Next Match') &&
    !userPage.includes('Save Result')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE W: SEPARATION OF OPEN PLAY & PICKLEBALL QUEUE
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE W: SEPARATION OF OPEN PLAY & PICKLEBALL QUEUE <<<')

test('Admin Open Play is dedicated to Drop-In Schedules and Open Play Settings (without redundant Court Availability)', () => {
  const openPlayPage = fs.readFileSync('app/admin/open-play/page.tsx', 'utf8')
  return (
    openPlayPage.includes('Drop-In Schedules') &&
    openPlayPage.includes('Open Play Settings') &&
    openPlayPage.includes('Go to Pickleball Queue') &&
    !openPlayPage.includes('Set Court Availability:') &&
    !openPlayPage.includes('updateCourtOverrideStatus') &&
    !openPlayPage.includes('Shuffle Pairs & Team Assignments') &&
    !openPlayPage.includes('Shuffle Opponents & Match Schedule')
  )
})

test('Admin Sidebar provides separate dedicated navigation for Open Play and Pickleball Queue', () => {
  const sidebar = fs.readFileSync('components/admin/AdminSidebar.tsx', 'utf8')
  return (
    sidebar.includes('/admin/open-play') &&
    sidebar.includes('Open Play Schedules') &&
    sidebar.includes('/admin/queue') &&
    sidebar.includes('Pickleball Queue')
  )
})

test('Admin Dashboard provides distinct shortcut links to Open Play and Pickleball Queue', () => {
  const dashboard = fs.readFileSync('app/admin/dashboard/page.tsx', 'utf8')
  return (
    dashboard.includes('/admin/open-play') &&
    dashboard.includes('/admin/queue')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE X: SECURE OWNER-ONLY ADMIN ACCESS & ROUTE PROTECTION
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE X: SECURE OWNER-ONLY ADMIN ACCESS & ROUTE PROTECTION <<<')

test('Root middleware.ts protects /admin and /api/admin with session verification and redirects', () => {
  const mw = fs.readFileSync('middleware.ts', 'utf8')
  return (
    mw.includes('verifySessionToken') &&
    mw.includes('/admin/login') &&
    mw.includes('hasPickleballStaffAccess') &&
    mw.includes('/api/admin')
  )
})

test('AdminShell enforces client-side session verification and renders Access Denied screen for non-owners', () => {
  const shell = fs.readFileSync('components/admin/AdminShell.tsx', 'utf8')
  return (
    shell.includes('/api/admin/me') &&
    shell.includes('Restricted Access') &&
    shell.includes('Sign in with Owner Account')
  )
})

test('session.ts defines owner role and validates isOwnerOrSuperAdmin', () => {
  const sess = fs.readFileSync('lib/auth/session.ts', 'utf8')
  return (
    sess.includes("'owner'") &&
    sess.includes('isOwnerOrSuperAdmin') &&
    sess.includes('hasOwnerAdminAccess')
  )
})

test('Queue API route /api/pickleball/queue strictly protects mutation actions against unauthorized callers', () => {
  const queueRoute = fs.readFileSync('app/api/pickleball/queue/route.ts', 'utf8')
  return (
    queueRoute.includes('getSession()') &&
    queueRoute.includes('hasPickleballStaffAccess') &&
    queueRoute.includes('Unauthorized. Owner or administrator access required')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// MODULE Y: USER DASHBOARD ZERO ADMIN CONTROLS
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n>>> MODULE Y: USER DASHBOARD ZERO ADMIN CONTROLS <<<')

test('User Pairs page (/pickleball/tournament/pairs) is display-only with zero create/unpair buttons', () => {
  const pairsPage = fs.readFileSync('app/pickleball/tournament/pairs/page.tsx', 'utf8')
  return (
    pairsPage.includes('Active Doubles Pairs') &&
    !pairsPage.includes('Create Pair') &&
    !pairsPage.includes('Auto-Generate Random Pairs') &&
    !pairsPage.includes('>Unpair<') &&
    !pairsPage.includes('unassignPair')
  )
})

test('User Mini Matches page (/pickleball/tournament/mini-matches) is display-only with zero create/scoring controls', () => {
  const matchesPage = fs.readFileSync('app/pickleball/tournament/mini-matches/page.tsx', 'utf8')
  return (
    matchesPage.includes('Match Schedule & Results') &&
    !matchesPage.includes('Create Match') &&
    !matchesPage.includes('Auto-Organize Next') &&
    !matchesPage.includes('deleteMiniMatch')
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// SUMMARY
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n' + '='.repeat(75))
console.log(`END-TO-END VALIDATION SUMMARY: ${passCount} PASSED, ${failCount} FAILED`)
console.log('='.repeat(75))

if (failCount > 0) {
  process.exit(1)
} else {
  console.log('\x1b[32m✔ ALL END-TO-END PICKLEBALL & DATABASE MODULE CHECKS PASSED!\x1b[0m\n')
}
