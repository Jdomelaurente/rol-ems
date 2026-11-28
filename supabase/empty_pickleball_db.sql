-- ============================================================================
-- ROL-EMS Resort & Sports Complex — Clean Database Reset
-- Completely empties all Pickleball records for fresh, isolated user testing
-- ============================================================================

-- 1. Truncate all Pickleball operational tables
TRUNCATE TABLE "PickleballReservation" CASCADE;
TRUNCATE TABLE "PickleballPaddleRental" CASCADE;
TRUNCATE TABLE "PickleballMatch" CASCADE;
TRUNCATE TABLE "PickleballTournament" CASCADE;
TRUNCATE TABLE "PickleballPlayer" CASCADE;
TRUNCATE TABLE "PickleballPaddle" CASCADE;
TRUNCATE TABLE "PickleballOpenPlaySession" CASCADE;
TRUNCATE TABLE "PickleballTransaction" CASCADE;

-- 2. Clear Pickleball court bookings from core Booking table (leaves cottages intact)
DELETE FROM "Booking" 
WHERE "facility" ILIKE '%pickleball%' 
   OR "itemName" ILIKE '%court%';

-- 3. Reset Courts back to clean available status
UPDATE "PickleballCourt" 
SET "status" = 'available';

-- 4. Reset PickleballState document to clean empty collections
INSERT INTO "PickleballState" ("key", "data", "updatedAt")
VALUES (
  'main',
  '{
    "paddles": [],
    "paddleRentals": [],
    "openPlaySessions": [],
    "tournaments": [],
    "bracketMatches": [],
    "reservations": [],
    "aiQueuePlayers": [],
    "miniMatches": [],
    "playerStats": [],
    "rouletteResults": [],
    "liveMatches": [],
    "clubTeams": [],
    "courtOverrides": {}
  }'::jsonb,
  NOW()
)
ON CONFLICT ("key") DO UPDATE
SET "data" = EXCLUDED."data", "updatedAt" = NOW();

-- NOTE: "AdminUser" and "AdminSession" tables are completely PRESERVED.
-- Your Super Admin credentials and login sessions remain 100% active.
