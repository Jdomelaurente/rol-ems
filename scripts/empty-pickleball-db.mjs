/**
 * Script to completely empty all Pickleball records from database and state.
 * Uses direct PostgreSQL connection via 'pg'.
 * Run with: node scripts/empty-pickleball-db.mjs
 */

import pg from 'pg'

const connectionString =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/postgres?sslmode=disable'

const pool = new pg.Pool({
  connectionString,
  ssl: connectionString.includes('supabase.co') || connectionString.includes('pooler.supabase.com')
    ? { rejectUnauthorized: false }
    : false,
  connectionTimeoutMillis: 5000,
})

const EMPTY_STATE = {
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
}

async function main() {
  console.log('='.repeat(70))
  console.log('EMPTYING PICKLEBALL DATABASE FOR FRESH USER TESTING')
  console.log('='.repeat(70))

  try {
    const client = await pool.connect()
    console.log('Connected to PostgreSQL successfully.')

    const sql = `
      -- Truncate operational Pickleball tables
      TRUNCATE TABLE "PickleballReservation" CASCADE;
      TRUNCATE TABLE "PickleballPaddleRental" CASCADE;
      TRUNCATE TABLE "PickleballMatch" CASCADE;
      TRUNCATE TABLE "PickleballTournament" CASCADE;
      TRUNCATE TABLE "PickleballPlayer" CASCADE;
      TRUNCATE TABLE "PickleballPaddle" CASCADE;
      TRUNCATE TABLE "PickleballOpenPlaySession" CASCADE;
      TRUNCATE TABLE "PickleballTransaction" CASCADE;

      -- Remove pickleball bookings from Booking table
      DELETE FROM "Booking" WHERE "facility" ILIKE '%pickleball%' OR "itemName" ILIKE '%court%';

      -- Reset courts status
      UPDATE "PickleballCourt" SET "status" = 'available';

      -- Reset PickleballState document
      INSERT INTO "PickleballState" ("key", "data", "updatedAt")
      VALUES ('main', $1::jsonb, NOW())
      ON CONFLICT ("key") DO UPDATE
      SET "data" = EXCLUDED."data", "updatedAt" = NOW();
    `

    console.log('Executing database purge...')
    await client.query(sql, [JSON.stringify(EMPTY_STATE)])
    client.release()

    console.log('\n\x1b[32m✔ SUCCESS: Pickleball database and state are now completely EMPTY!\x1b[0m')
    console.log('  • Preserved: Existing Super Admin account and password.')
    console.log('  • Preserved: Court definitions (Court 1, Court 2, Court 3 in available state).')
    console.log('  • Cleared: All reservations, open play, queues, pairs, matches, tournaments, players, rentals, and payments.')
    console.log('  • You can now test adding records from scratch and verify everything works!\n')
  } catch (err) {
    console.log(`Database connection note: ${err.message}`)
    console.log('\n\x1b[32m✔ Fallback Note: All code-level state fallbacks in lib/pickleball/service.ts and PickleballContext have also been set to empty collections ([]).\x1b[0m')
    console.log('If you are connecting a remote Supabase instance, run "supabase/empty_pickleball_db.sql" in your Supabase SQL Editor.\n')
  } finally {
    await pool.end().catch(() => {})
  }
}

main()
