-- ============================================================================
-- ROL-EMS Resort & Sports Complex — Supabase Database Schema
-- Pickleball Category & Core Modules Integration
-- ============================================================================

-- 1. Enable Required Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Core Booking Table
CREATE TABLE IF NOT EXISTS "Booking" (
  "id" SERIAL PRIMARY KEY,
  "reference" VARCHAR(64) UNIQUE NOT NULL,
  "facility" VARCHAR(100) NOT NULL,
  "itemName" VARCHAR(255) NOT NULL,
  "date" VARCHAR(20) NOT NULL,
  "time" VARCHAR(30) NOT NULL,
  "nights" INTEGER,
  "hours" INTEGER,
  "guests" INTEGER NOT NULL DEFAULT 1,
  "name" VARCHAR(255),
  "contact" VARCHAR(100),
  "email" VARCHAR(255),
  "validIdUrl" TEXT,
  "paymentReceiptUrl" TEXT,
  "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "payment" VARCHAR(50) NOT NULL DEFAULT 'cash',
  "status" VARCHAR(50) NOT NULL DEFAULT 'pending',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_booking_facility_date" ON "Booking"("facility", "date");
CREATE INDEX IF NOT EXISTS "idx_booking_status" ON "Booking"("status");

-- 3. Admin User Table (With Role-Based Access Control)
CREATE TABLE IF NOT EXISTS "AdminUser" (
  "id" SERIAL PRIMARY KEY,
  "username" VARCHAR(100) UNIQUE NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "role" VARCHAR(50) NOT NULL DEFAULT 'super_admin', -- 'super_admin' | 'pickleball_admin' | 'pickleball_staff'
  "name" VARCHAR(255),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Admin Sessions Table
CREATE TABLE IF NOT EXISTS "AdminSession" (
  "tokenHash" VARCHAR(128) PRIMARY KEY,
  "userId" INTEGER NOT NULL REFERENCES "AdminUser"("id") ON DELETE CASCADE,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_admin_session_user" ON "AdminSession"("userId");

-- 5. Pickleball Legacy/Sync State Store (Preserved for compatibility)
CREATE TABLE IF NOT EXISTS "PickleballState" (
  "key" VARCHAR(100) PRIMARY KEY,
  "data" JSONB NOT NULL,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Pickleball Courts Table (Court 1, Court 2, Court 3)
CREATE TABLE IF NOT EXISTS "PickleballCourt" (
  "id" VARCHAR(50) PRIMARY KEY,
  "name" VARCHAR(100) NOT NULL,
  "courtNumber" INTEGER NOT NULL UNIQUE,
  "surface" VARCHAR(100) NOT NULL DEFAULT 'Hardcourt',
  "hasLights" BOOLEAN NOT NULL DEFAULT TRUE,
  "status" VARCHAR(50) NOT NULL DEFAULT 'available', -- 'available' | 'reserved' | 'occupied' | 'maintenance' | 'open-play'
  "hourlyRate" DOUBLE PRECISION NOT NULL DEFAULT 300,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Pickleball Reservations Table
CREATE TABLE IF NOT EXISTS "PickleballReservation" (
  "id" VARCHAR(64) PRIMARY KEY,
  "bookingReference" VARCHAR(64) UNIQUE,
  "court" VARCHAR(50) NOT NULL,
  "customerName" VARCHAR(255) NOT NULL,
  "customerPhone" VARCHAR(100),
  "customerEmail" VARCHAR(255),
  "validIdUrl" TEXT,
  "paymentReceiptUrl" TEXT,
  "date" VARCHAR(20) NOT NULL,
  "time" VARCHAR(30) NOT NULL,
  "duration" INTEGER NOT NULL DEFAULT 1,
  "players" INTEGER NOT NULL DEFAULT 2,
  "paddleRentalId" VARCHAR(64),
  "paddleRentalName" VARCHAR(255),
  "paddleCount" INTEGER DEFAULT 0,
  "paymentMethod" VARCHAR(50) NOT NULL DEFAULT 'Pay at Venue',
  "paymentStatus" VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'pending' | 'paid' | 'cancelled' | 'refunded'
  "bookingStatus" VARCHAR(50) NOT NULL DEFAULT 'confirmed', -- 'confirmed' | 'pending' | 'cancelled' | 'completed'
  "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "notes" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_pb_res_court_date" ON "PickleballReservation"("court", "date");
CREATE INDEX IF NOT EXISTS "idx_pb_res_reference" ON "PickleballReservation"("bookingReference");
CREATE INDEX IF NOT EXISTS "idx_pb_res_customer" ON "PickleballReservation"("customerName");

-- 8. Pickleball Players Directory & Leaderboard
CREATE TABLE IF NOT EXISTS "PickleballPlayer" (
  "id" VARCHAR(64) PRIMARY KEY,
  "name" VARCHAR(255) NOT NULL,
  "email" VARCHAR(255),
  "phone" VARCHAR(100),
  "skillLevel" VARCHAR(50) DEFAULT 'Intermediate', -- 'Beginner' | 'Intermediate' | 'Advanced' | 'Pro'
  "rating" DOUBLE PRECISION DEFAULT 3.5,
  "wins" INTEGER NOT NULL DEFAULT 0,
  "losses" INTEGER NOT NULL DEFAULT 0,
  "points" INTEGER NOT NULL DEFAULT 0,
  "avatarUrl" TEXT,
  "validIdUrl" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_pb_player_name" ON "PickleballPlayer"("name");
CREATE INDEX IF NOT EXISTS "idx_pb_player_points" ON "PickleballPlayer"("points" DESC);

-- 9. Pickleball Open Play Sessions & Queue
CREATE TABLE IF NOT EXISTS "PickleballOpenPlaySession" (
  "id" VARCHAR(64) PRIMARY KEY,
  "court" VARCHAR(50) NOT NULL,
  "date" VARCHAR(20) NOT NULL,
  "dayOfWeek" VARCHAR(20),
  "startTime" VARCHAR(30) NOT NULL,
  "endTime" VARCHAR(30) NOT NULL,
  "maxPlayers" INTEGER NOT NULL DEFAULT 16,
  "registeredCount" INTEGER NOT NULL DEFAULT 0,
  "queueCount" INTEGER NOT NULL DEFAULT 0,
  "status" VARCHAR(50) NOT NULL DEFAULT 'upcoming', -- 'upcoming' | 'in-progress' | 'completed' | 'cancelled'
  "isRegistrationOpen" BOOLEAN NOT NULL DEFAULT TRUE,
  "isQueueOpen" BOOLEAN NOT NULL DEFAULT TRUE,
  "price" DOUBLE PRECISION NOT NULL DEFAULT 150,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_pb_openplay_date" ON "PickleballOpenPlaySession"("date");

-- 10. Pickleball Paddles Inventory
CREATE TABLE IF NOT EXISTS "PickleballPaddle" (
  "id" VARCHAR(64) PRIMARY KEY,
  "name" VARCHAR(255) NOT NULL,
  "brand" VARCHAR(100) NOT NULL,
  "model" VARCHAR(100),
  "type" VARCHAR(50) NOT NULL DEFAULT 'Control', -- 'Control' | 'Power' | 'Hybrid' | 'Beginner'
  "price" DOUBLE PRECISION NOT NULL DEFAULT 150,
  "condition" VARCHAR(50) NOT NULL DEFAULT 'Excellent', -- 'Brand New' | 'Excellent' | 'Good' | 'Needs Inspection'
  "availability" VARCHAR(50) NOT NULL DEFAULT 'Available', -- 'Available' | 'Low Stock' | 'Out of Stock' | 'Maintenance'
  "totalQuantity" INTEGER NOT NULL DEFAULT 1,
  "quantityAvailable" INTEGER NOT NULL DEFAULT 1,
  "rentalDuration" VARCHAR(100) DEFAULT '2 Hours / Session',
  "notes" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Pickleball Paddle Rentals
CREATE TABLE IF NOT EXISTS "PickleballPaddleRental" (
  "id" VARCHAR(64) PRIMARY KEY,
  "paddleId" VARCHAR(64) NOT NULL REFERENCES "PickleballPaddle"("id") ON DELETE CASCADE,
  "paddleName" VARCHAR(255) NOT NULL,
  "customerName" VARCHAR(255) NOT NULL,
  "customerContact" VARCHAR(100),
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "courtAssigned" VARCHAR(50),
  "rentedAt" VARCHAR(50) NOT NULL,
  "returnDue" VARCHAR(50),
  "returnedAt" VARCHAR(50),
  "status" VARCHAR(50) NOT NULL DEFAULT 'Active', -- 'Active' | 'Returned' | 'Overdue' | 'Reserved'
  "totalFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "paymentStatus" VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'pending' | 'paid'
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_pb_rental_status" ON "PickleballPaddleRental"("status");
CREATE INDEX IF NOT EXISTS "idx_pb_rental_paddle" ON "PickleballPaddleRental"("paddleId");

-- 12. Pickleball Tournaments & Brackets
CREATE TABLE IF NOT EXISTS "PickleballTournament" (
  "id" VARCHAR(64) PRIMARY KEY,
  "name" VARCHAR(255) NOT NULL,
  "format" VARCHAR(50) NOT NULL DEFAULT 'pairing', -- 'single-elimination' | 'round-robin' | 'pairing' | 'team-event'
  "type" VARCHAR(100) NOT NULL DEFAULT 'Open Category',
  "date" VARCHAR(20) NOT NULL,
  "time" VARCHAR(30),
  "location" VARCHAR(255) NOT NULL DEFAULT 'ROL-EMS Resort – Courts 1 & 2',
  "registrationFee" DOUBLE PRECISION NOT NULL DEFAULT 500,
  "maxTeams" INTEGER NOT NULL DEFAULT 16,
  "prizePool" VARCHAR(100),
  "status" VARCHAR(50) NOT NULL DEFAULT 'upcoming', -- 'upcoming' | 'registration-open' | 'in-progress' | 'completed' | 'cancelled'
  "published" BOOLEAN NOT NULL DEFAULT TRUE,
  "championPair" VARCHAR(255),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_pb_tourn_date" ON "PickleballTournament"("date");

-- 13. Pickleball Matches & Game Scores
CREATE TABLE IF NOT EXISTS "PickleballMatch" (
  "id" VARCHAR(64) PRIMARY KEY,
  "tournamentId" VARCHAR(64) REFERENCES "PickleballTournament"("id") ON DELETE SET NULL,
  "matchType" VARCHAR(50) NOT NULL DEFAULT 'mini-match', -- 'tournament' | 'mini-match' | 'open-play' | 'live-exhibition'
  "round" VARCHAR(50),
  "court" VARCHAR(50) NOT NULL,
  "date" VARCHAR(20) NOT NULL,
  "time" VARCHAR(30) NOT NULL,
  "status" VARCHAR(50) NOT NULL DEFAULT 'scheduled', -- 'scheduled' | 'in-progress' | 'completed' | 'cancelled'
  "team1" VARCHAR(255) NOT NULL,
  "team2" VARCHAR(255) NOT NULL,
  "team1Score" INTEGER NOT NULL DEFAULT 0,
  "team2Score" INTEGER NOT NULL DEFAULT 0,
  "winnerName" VARCHAR(255),
  "nextMatchId" VARCHAR(64),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_pb_match_tourn" ON "PickleballMatch"("tournamentId");
CREATE INDEX IF NOT EXISTS "idx_pb_match_court_date" ON "PickleballMatch"("court", "date");

-- 14. Pickleball Financial Transactions & Reports
CREATE TABLE IF NOT EXISTS "PickleballTransaction" (
  "id" VARCHAR(64) PRIMARY KEY,
  "reference" VARCHAR(64) UNIQUE NOT NULL,
  "type" VARCHAR(50) NOT NULL, -- 'court_booking' | 'paddle_rental' | 'tournament_fee' | 'open_play' | 'coaching' | 'shop'
  "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "paymentMethod" VARCHAR(50) NOT NULL DEFAULT 'cash', -- 'cash' | 'gcash' | 'maya' | 'paymongo' | 'card'
  "paymentStatus" VARCHAR(50) NOT NULL DEFAULT 'completed', -- 'completed' | 'pending' | 'refunded'
  "description" VARCHAR(255) NOT NULL,
  "customerName" VARCHAR(255) NOT NULL,
  "customerEmail" VARCHAR(255),
  "relatedId" VARCHAR(64),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_pb_tx_ref" ON "PickleballTransaction"("reference");
CREATE INDEX IF NOT EXISTS "idx_pb_tx_type" ON "PickleballTransaction"("type");

-- 14. Pickleball Master Coaches Table
CREATE TABLE IF NOT EXISTS "PickleballCoach" (
  "id" VARCHAR(64) PRIMARY KEY,
  "name" VARCHAR(255) NOT NULL,
  "sport" VARCHAR(50) NOT NULL DEFAULT 'Pickleball',
  "title" VARCHAR(255) NOT NULL,
  "avatar" VARCHAR(50),
  "bio" TEXT,
  "rating" DOUBLE PRECISION NOT NULL DEFAULT 4.8,
  "hourlyRate" DOUBLE PRECISION NOT NULL DEFAULT 450,
  "experienceYears" INTEGER NOT NULL DEFAULT 5,
  "availableDays" JSONB,
  "timeSlots" JSONB,
  "packages" JSONB,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_pb_coach_name" ON "PickleballCoach"("name");

-- 15. Pickleball Coaching Bookings Table
CREATE TABLE IF NOT EXISTS "PickleballCoachingBooking" (
  "id" VARCHAR(64) PRIMARY KEY,
  "coachId" VARCHAR(64) NOT NULL REFERENCES "PickleballCoach"("id") ON DELETE CASCADE,
  "coachName" VARCHAR(255) NOT NULL,
  "playerName" VARCHAR(255) NOT NULL,
  "playerContact" VARCHAR(100),
  "sport" VARCHAR(50) NOT NULL DEFAULT 'Pickleball',
  "date" VARCHAR(20) NOT NULL,
  "time" VARCHAR(30) NOT NULL,
  "packageName" VARCHAR(255) NOT NULL,
  "totalPrice" DOUBLE PRECISION NOT NULL DEFAULT 450,
  "status" VARCHAR(50) NOT NULL DEFAULT 'confirmed', -- 'confirmed' | 'completed' | 'cancelled'
  "notes" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_pb_cb_coach" ON "PickleballCoachingBooking"("coachId");
CREATE INDEX IF NOT EXISTS "idx_pb_cb_date" ON "PickleballCoachingBooking"("date");
CREATE INDEX IF NOT EXISTS "idx_pb_cb_player" ON "PickleballCoachingBooking"("playerName");

-- ============================================================================
-- Supabase Row Level Security (RLS) Policies
-- ============================================================================

ALTER TABLE "Booking" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AdminUser" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AdminSession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballState" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballCourt" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballReservation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballPlayer" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballOpenPlaySession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballPaddle" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballPaddleRental" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballTournament" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballMatch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballTransaction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballCoach" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballCoachingBooking" ENABLE ROW LEVEL SECURITY;

-- Public can read courts, public tournaments, public matches, open play sessions, paddles, and certified coaches
CREATE POLICY "Public Read Courts" ON "PickleballCourt" FOR SELECT USING (true);
CREATE POLICY "Public Read Tournaments" ON "PickleballTournament" FOR SELECT USING ("published" = true);
CREATE POLICY "Public Read Matches" ON "PickleballMatch" FOR SELECT USING (true);
CREATE POLICY "Public Read OpenPlay" ON "PickleballOpenPlaySession" FOR SELECT USING (true);
CREATE POLICY "Public Read Paddles" ON "PickleballPaddle" FOR SELECT USING (true);
CREATE POLICY "Public Read Players" ON "PickleballPlayer" FOR SELECT USING (true);
CREATE POLICY "Public Read Coaches" ON "PickleballCoach" FOR SELECT USING (true);
CREATE POLICY "Public Read PickleballState" ON "PickleballState" FOR SELECT USING (true);

-- Authenticated / Staff can manage all records
CREATE POLICY "Staff Full Access Courts" ON "PickleballCourt" FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff Full Access Reservations" ON "PickleballReservation" FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff Full Access Players" ON "PickleballPlayer" FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff Full Access OpenPlay" ON "PickleballOpenPlaySession" FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff Full Access Paddles" ON "PickleballPaddle" FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff Full Access PaddleRentals" ON "PickleballPaddleRental" FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff Full Access Tournaments" ON "PickleballTournament" FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff Full Access Matches" ON "PickleballMatch" FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff Full Access Transactions" ON "PickleballTransaction" FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff Full Access Coaches" ON "PickleballCoach" FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff Full Access CoachingBookings" ON "PickleballCoachingBooking" FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Staff Full Access PickleballState" ON "PickleballState" FOR ALL USING (auth.role() = 'authenticated');

-- Service role bypasses RLS restrictions automatically in Supabase.

-- ============================================================================
-- Default Seed Data (Court 1, Court 2, Court 3, Paddles, Tournaments)
-- ============================================================================

INSERT INTO "PickleballCourt" ("id", "name", "courtNumber", "surface", "hasLights", "status", "hourlyRate")
VALUES
  ('court-1', 'Before', 1, 'Pro-Cushion Acrylic', true, 'available', 300),
  ('court-2', 'Patience', 2, 'Pro-Cushion Acrylic', true, 'available', 300),
  ('court-3', 'Power', 3, 'Pro-Cushion Acrylic', true, 'available', 300)
ON CONFLICT ("id") DO NOTHING;

-- ============================================================================
-- 15. Supabase Storage: Payment Receipts & Player Identification Buckets
-- ============================================================================

-- Bucket 1: Payment Receipts for Court Bookings
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'payment-receipts',
  'payment-receipts',
  false,
  5242880, -- 5 MB limit
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

CREATE POLICY "Allow public upload payment receipts"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'payment-receipts');

CREATE POLICY "Allow staff to read payment receipts"
ON storage.objects FOR SELECT
USING (bucket_id = 'payment-receipts' AND auth.role() = 'authenticated');

CREATE POLICY "Allow staff to delete payment receipts"
ON storage.objects FOR DELETE
USING (bucket_id = 'payment-receipts' AND auth.role() = 'authenticated');

-- Bucket 2: Player IDs for Open Play Registration
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'player-ids',
  'player-ids',
  false,
  5242880, -- 5 MB limit
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

CREATE POLICY "Allow public upload player IDs"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'player-ids');

CREATE POLICY "Allow staff to read player IDs"
ON storage.objects FOR SELECT
USING (bucket_id = 'player-ids' AND auth.role() = 'authenticated');

CREATE POLICY "Allow staff to delete player IDs"
ON storage.objects FOR DELETE
USING (bucket_id = 'player-ids' AND auth.role() = 'authenticated');

-- Bucket 3: Valid Government IDs (Preserved for backward compatibility)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'valid-ids',
  'valid-ids',
  false,
  5242880, -- 5 MB limit
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

-- Allow public / anon users to upload their ID during booking or registration
CREATE POLICY "Allow public upload valid IDs"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'valid-ids');

-- Only authenticated staff/admin can view/download uploaded valid IDs
CREATE POLICY "Allow staff to read valid IDs"
ON storage.objects FOR SELECT
USING (bucket_id = 'valid-ids' AND auth.role() = 'authenticated');

-- ============================================================================
-- 16. Normalized Tournament Engine Tables (Categories, Divisions, Fixed Pairs,
--     Bracket Boxes, Match Results & Audit Logs) + Strict RLS Policies
-- ============================================================================

ALTER TABLE "PickleballTournament"
  ADD COLUMN IF NOT EXISTS "divisionMode" VARCHAR(30) NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS "pointsToWin" INTEGER NOT NULL DEFAULT 11,
  ADD COLUMN IF NOT EXISTS "winByTwo" BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS "allowTies" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS "qualifiersPerBracket" INTEGER NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS "maxPairsPerBracket" INTEGER NOT NULL DEFAULT 4;

CREATE TABLE IF NOT EXISTS "PickleballTournamentCategory" (
  "id" VARCHAR(64) PRIMARY KEY,
  "tournamentId" VARCHAR(64) NOT NULL REFERENCES "PickleballTournament"("id") ON DELETE CASCADE,
  "name" VARCHAR(50) NOT NULL, -- 'Beginner' | 'Novice' | 'Intermediate'
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("tournamentId", "name")
);

CREATE TABLE IF NOT EXISTS "PickleballTournamentDivision" (
  "id" VARCHAR(64) PRIMARY KEY,
  "tournamentId" VARCHAR(64) NOT NULL REFERENCES "PickleballTournament"("id") ON DELETE CASCADE,
  "categoryId" VARCHAR(64) REFERENCES "PickleballTournamentCategory"("id") ON DELETE SET NULL,
  "categoryName" VARCHAR(50) NOT NULL,
  "divisionLevel" VARCHAR(20) NOT NULL, -- 'Low' | 'High'
  "divisionKey" VARCHAR(64) NOT NULL,   -- 'Low Beginner' | 'High Beginner' | etc.
  "assignmentMode" VARCHAR(20) NOT NULL DEFAULT 'manual',
  "isLocked" BOOLEAN NOT NULL DEFAULT FALSE,
  "maxPairsPerBracket" INTEGER NOT NULL DEFAULT 4,
  "qualifiersCount" INTEGER NOT NULL DEFAULT 2,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("tournamentId", "divisionKey")
);

CREATE TABLE IF NOT EXISTS "PickleballTournamentPair" (
  "id" VARCHAR(64) PRIMARY KEY,
  "tournamentId" VARCHAR(64) NOT NULL REFERENCES "PickleballTournament"("id") ON DELETE CASCADE,
  "pairName" VARCHAR(255),
  "player1" VARCHAR(255) NOT NULL,
  "player2" VARCHAR(255) NOT NULL,
  "extraPlayers" JSONB,
  "category" VARCHAR(50) NOT NULL DEFAULT 'Beginner',
  "division" VARCHAR(20),
  "divisionKey" VARCHAR(64),
  "divisionSource" VARCHAR(20) NOT NULL DEFAULT 'manual',
  "divisionLocked" BOOLEAN NOT NULL DEFAULT FALSE,
  "bracketBoxId" VARCHAR(64),
  "bracketLabel" VARCHAR(10),
  "seed" INTEGER,
  "status" VARCHAR(30) NOT NULL DEFAULT 'active',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("tournamentId", "player1", "player2")
);

CREATE INDEX IF NOT EXISTS "idx_pb_tpair_div" ON "PickleballTournamentPair"("tournamentId", "divisionKey");
CREATE INDEX IF NOT EXISTS "idx_pb_tpair_box" ON "PickleballTournamentPair"("bracketBoxId");

CREATE TABLE IF NOT EXISTS "PickleballTournamentBracketBox" (
  "id" VARCHAR(64) PRIMARY KEY,
  "tournamentId" VARCHAR(64) NOT NULL REFERENCES "PickleballTournament"("id") ON DELETE CASCADE,
  "divisionKey" VARCHAR(64) NOT NULL,
  "label" VARCHAR(10) NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "pairIds" JSONB,
  "maxPairs" INTEGER NOT NULL DEFAULT 4,
  "qualifiersCount" INTEGER NOT NULL DEFAULT 2,
  "locked" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("tournamentId", "divisionKey", "label")
);

CREATE INDEX IF NOT EXISTS "idx_pb_tbox_div" ON "PickleballTournamentBracketBox"("tournamentId", "divisionKey");

ALTER TABLE "PickleballMatch"
  ADD COLUMN IF NOT EXISTS "stage" VARCHAR(30) NOT NULL DEFAULT 'knockout',
  ADD COLUMN IF NOT EXISTS "divisionKey" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "bracketBoxId" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "bracketLabel" VARCHAR(10),
  ADD COLUMN IF NOT EXISTS "matchNumber" INTEGER,
  ADD COLUMN IF NOT EXISTS "pair1Id" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "pair2Id" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "winnerPairId" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "isBye" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS "nextMatchSlot" INTEGER,
  ADD COLUMN IF NOT EXISTS "scoreUpdatedBy" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "scoreUpdatedAt" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "confirmedBy" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "confirmedAt" TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS "idx_pb_match_box" ON "PickleballMatch"("bracketBoxId");

CREATE TABLE IF NOT EXISTS "PickleballTournamentMatchResult" (
  "id" VARCHAR(64) PRIMARY KEY,
  "matchId" VARCHAR(64) UNIQUE NOT NULL,
  "tournamentId" VARCHAR(64) NOT NULL,
  "bracketBoxId" VARCHAR(64),
  "pair1Id" VARCHAR(64),
  "pair2Id" VARCHAR(64),
  "score1" INTEGER NOT NULL,
  "score2" INTEGER NOT NULL,
  "winnerPairId" VARCHAR(64),
  "winnerName" VARCHAR(255),
  "recordedBy" VARCHAR(100) NOT NULL,
  "confirmedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "PickleballTournamentAuditLog" (
  "id" VARCHAR(64) PRIMARY KEY,
  "tournamentId" VARCHAR(64) NOT NULL REFERENCES "PickleballTournament"("id") ON DELETE CASCADE,
  "action" VARCHAR(100) NOT NULL,
  "actorUsername" VARCHAR(100) NOT NULL,
  "details" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_pb_audit_tourn" ON "PickleballTournamentAuditLog"("tournamentId", "createdAt" DESC);

ALTER TABLE "PickleballTournamentCategory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballTournamentDivision" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballTournamentPair" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballTournamentBracketBox" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballTournamentMatchResult" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PickleballTournamentAuditLog" ENABLE ROW LEVEL SECURITY;

-- Public Read-Only Policies (Published Tournament Data)
CREATE POLICY "Public Read TournamentCategories" ON "PickleballTournamentCategory" FOR SELECT USING (true);
CREATE POLICY "Public Read TournamentDivisions" ON "PickleballTournamentDivision" FOR SELECT USING (true);
CREATE POLICY "Public Read TournamentPairs" ON "PickleballTournamentPair" FOR SELECT USING (true);
CREATE POLICY "Public Read TournamentBracketBoxes" ON "PickleballTournamentBracketBox" FOR SELECT USING (true);
CREATE POLICY "Public Read TournamentMatchResults" ON "PickleballTournamentMatchResult" FOR SELECT USING (true);

-- Admin-Only Write & Audit Policies (Strict Backend/Authenticated Admin)
CREATE POLICY "Admin Full Access TournamentCategories" ON "PickleballTournamentCategory" FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Admin Full Access TournamentDivisions" ON "PickleballTournamentDivision" FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Admin Full Access TournamentPairs" ON "PickleballTournamentPair" FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Admin Full Access TournamentBracketBoxes" ON "PickleballTournamentBracketBox" FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Admin Full Access TournamentMatchResults" ON "PickleballTournamentMatchResult" FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Admin Full Access TournamentAuditLogs" ON "PickleballTournamentAuditLog" FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

-- ============================================================================
-- 17. Admin-Configured Knockout Bracket Builder (Slots, Progression & Best-Of)
-- ============================================================================

ALTER TABLE "PickleballTournament"
  ADD COLUMN IF NOT EXISTS "bestOf" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "includeThirdPlace" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE "PickleballMatch"
  ADD COLUMN IF NOT EXISTS "position" INTEGER,
  ADD COLUMN IF NOT EXISTS "homeSourceType" VARCHAR(30),
  ADD COLUMN IF NOT EXISTS "homeSourceRef" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "awaySourceType" VARCHAR(30),
  ADD COLUMN IF NOT EXISTS "awaySourceRef" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "setScores" JSONB,
  ADD COLUMN IF NOT EXISTS "loserPairId" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "loserName" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "loserNextMatchId" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "loserNextSlot" INTEGER;

CREATE TABLE IF NOT EXISTS "PickleballTournamentBracketSlot" (
  "id" VARCHAR(64) PRIMARY KEY,
  "tournamentId" VARCHAR(64) NOT NULL REFERENCES "PickleballTournament"("id") ON DELETE CASCADE,
  "divisionKey" VARCHAR(64) NOT NULL,
  "slotCode" VARCHAR(20) NOT NULL,
  "groupLabel" VARCHAR(10) NOT NULL,
  "rank" INTEGER NOT NULL,
  "pairId" VARCHAR(64),
  "pairLabel" VARCHAR(255) NOT NULL,
  "wins" INTEGER NOT NULL DEFAULT 0,
  "losses" INTEGER NOT NULL DEFAULT 0,
  "pointDiff" INTEGER NOT NULL DEFAULT 0,
  "pointsScored" INTEGER NOT NULL DEFAULT 0,
  "standingPoints" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("tournamentId", "divisionKey", "slotCode")
);

CREATE INDEX IF NOT EXISTS "idx_pb_tslot_div" ON "PickleballTournamentBracketSlot"("tournamentId", "divisionKey");
ALTER TABLE "PickleballTournamentBracketSlot" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public Read TournamentBracketSlots" ON "PickleballTournamentBracketSlot" FOR SELECT USING (true);
CREATE POLICY "Admin Full Access TournamentBracketSlots" ON "PickleballTournamentBracketSlot" FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

-- ============================================================================
-- MIGRATION: Simplified Pickleball Queue Session & Match Scoring Columns
-- ============================================================================
ALTER TABLE "PickleballPlayer"
  ADD COLUMN IF NOT EXISTS "pointsFor" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "pointsAgainst" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "queueStatus" VARCHAR(30) NOT NULL DEFAULT 'waiting';

CREATE TABLE IF NOT EXISTS "PickleballQueueSession" (
  "id" VARCHAR(64) PRIMARY KEY DEFAULT 'active',
  "pairingMode" VARCHAR(20) NOT NULL DEFAULT 'mix',
  "courtCount" INTEGER NOT NULL DEFAULT 3,
  "pointsToWin" INTEGER NOT NULL DEFAULT 11,
  "winByTwo" BOOLEAN NOT NULL DEFAULT TRUE,
  "balanceByLevel" BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "PickleballQueueMatch" (
  "id" VARCHAR(64) PRIMARY KEY,
  "matchNumber" INTEGER NOT NULL,
  "court" VARCHAR(50) NOT NULL,
  "pairingMode" VARCHAR(20) NOT NULL DEFAULT 'mix',
  "team1Player1" VARCHAR(255) NOT NULL,
  "team1Player2" VARCHAR(255) NOT NULL,
  "team2Player1" VARCHAR(255) NOT NULL,
  "team2Player2" VARCHAR(255) NOT NULL,
  "team1Score" INTEGER NOT NULL DEFAULT 0,
  "team2Score" INTEGER NOT NULL DEFAULT 0,
  "winnerSide" VARCHAR(100),
  "status" VARCHAR(30) NOT NULL DEFAULT 'ready',
  "completedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE "PickleballQueueSession" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public Read QueueSession" ON "PickleballQueueSession" FOR SELECT USING (true);
CREATE POLICY "Admin Full Access QueueSession" ON "PickleballQueueSession" FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

ALTER TABLE "PickleballQueueMatch" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public Read QueueMatch" ON "PickleballQueueMatch" FOR SELECT USING (true);
CREATE POLICY "Admin Full Access QueueMatch" ON "PickleballQueueMatch" FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

-- ============================================================================
-- MIGRATION: Shop Products, Shop Orders, Store Settings & Rental Details
-- ============================================================================
ALTER TABLE "PickleballPaddle"
  ADD COLUMN IF NOT EXISTS "hourlyRate" DOUBLE PRECISION NOT NULL DEFAULT 150,
  ADD COLUMN IF NOT EXISTS "dailyRate" DOUBLE PRECISION NOT NULL DEFAULT 450,
  ADD COLUMN IF NOT EXISTS "photoUrl" TEXT;

ALTER TABLE "PickleballPaddleRental"
  ADD COLUMN IF NOT EXISTS "customerEmail" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "date" VARCHAR(20),
  ADD COLUMN IF NOT EXISTS "startTime" VARCHAR(30),
  ADD COLUMN IF NOT EXISTS "endTime" VARCHAR(30),
  ADD COLUMN IF NOT EXISTS "rentalRateType" VARCHAR(20) DEFAULT 'session',
  ADD COLUMN IF NOT EXISTS "depositAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "lateFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "damageNotes" TEXT,
  ADD COLUMN IF NOT EXISTS "notes" TEXT;

CREATE TABLE IF NOT EXISTS "PickleballShopCategory" (
  "id" VARCHAR(64) PRIMARY KEY,
  "name" VARCHAR(120) NOT NULL,
  "slug" VARCHAR(100) UNIQUE NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "PickleballShopProduct" (
  "id" VARCHAR(64) PRIMARY KEY,
  "name" VARCHAR(255) NOT NULL,
  "brand" VARCHAR(100) NOT NULL,
  "category" VARCHAR(50) NOT NULL DEFAULT 'accessory',
  "price" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "salePrice" DOUBLE PRECISION,
  "stock" INTEGER NOT NULL DEFAULT 0,
  "lowStockThreshold" INTEGER NOT NULL DEFAULT 5,
  "description" TEXT,
  "imageUrl" TEXT,
  "photos" JSONB,
  "variants" JSONB,
  "badge" VARCHAR(50),
  "status" VARCHAR(30) NOT NULL DEFAULT 'Active',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "PickleballShopOrder" (
  "id" VARCHAR(64) PRIMARY KEY,
  "orderNumber" VARCHAR(64) UNIQUE NOT NULL,
  "customerName" VARCHAR(255) NOT NULL,
  "customerPhone" VARCHAR(100) NOT NULL,
  "customerEmail" VARCHAR(255),
  "notes" TEXT,
  "items" JSONB NOT NULL,
  "totalAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "paymentMethod" VARCHAR(50) NOT NULL DEFAULT 'GCash',
  "paymentStatus" VARCHAR(30) NOT NULL DEFAULT 'pending',
  "status" VARCHAR(30) NOT NULL DEFAULT 'Pending',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "PickleballStoreSettings" (
  "id" VARCHAR(64) PRIMARY KEY DEFAULT 'default',
  "businessHours" VARCHAR(255) NOT NULL DEFAULT '6:00 AM – 10:00 PM Daily',
  "defaultHourlyRate" DOUBLE PRECISION NOT NULL DEFAULT 150,
  "defaultDailyRate" DOUBLE PRECISION NOT NULL DEFAULT 450,
  "depositAmount" DOUBLE PRECISION NOT NULL DEFAULT 500,
  "contactPhone" VARCHAR(100) NOT NULL DEFAULT '+63 917 555 0142',
  "contactEmail" VARCHAR(255) NOT NULL DEFAULT 'pickleball@rol-ems.ph',
  "location" VARCHAR(255) NOT NULL DEFAULT 'ROL-EMS Resort & Sports Center, Davao City',
  "paymentOptions" JSONB,
  "rentalRules" TEXT,
  "cancellationPolicy" TEXT,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE "PickleballShopCategory" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public Read ShopCategory" ON "PickleballShopCategory" FOR SELECT USING (true);
CREATE POLICY "Admin Full Access ShopCategory" ON "PickleballShopCategory" FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

ALTER TABLE "PickleballShopProduct" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public Read ShopProduct" ON "PickleballShopProduct" FOR SELECT USING (true);
CREATE POLICY "Admin Full Access ShopProduct" ON "PickleballShopProduct" FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

ALTER TABLE "PickleballStoreSettings" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public Read StoreSettings" ON "PickleballStoreSettings" FOR SELECT USING (true);
CREATE POLICY "Admin Full Access StoreSettings" ON "PickleballStoreSettings" FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

ALTER TABLE "PickleballShopOrder" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin Full Access ShopOrder" ON "PickleballShopOrder" FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

-- Events & Highlights Tables
CREATE TABLE IF NOT EXISTS "Event" (
  "id" VARCHAR(64) PRIMARY KEY,
  "title" VARCHAR(200) NOT NULL,
  "type" VARCHAR(30) NOT NULL DEFAULT 'Event',
  "date" VARCHAR(20) NOT NULL,
  "endDate" VARCHAR(20),
  "time" VARCHAR(60),
  "location" VARCHAR(200),
  "description" TEXT NOT NULL DEFAULT '',
  "coverImageUrl" TEXT NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'Draft',
  "timelineOverride" VARCHAR(20) NOT NULL DEFAULT 'auto',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "EventMedia" (
  "id" VARCHAR(64) PRIMARY KEY,
  "eventId" VARCHAR(64) NOT NULL REFERENCES "Event"("id") ON DELETE CASCADE,
  "mediaType" VARCHAR(20) NOT NULL,
  "url" TEXT NOT NULL,
  "caption" VARCHAR(255),
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "Event_date_idx" ON "Event" ("date");
CREATE INDEX IF NOT EXISTS "Event_status_idx" ON "Event" ("status");
CREATE INDEX IF NOT EXISTS "EventMedia_eventId_idx" ON "EventMedia" ("eventId");

ALTER TABLE "Event" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public Read Published Event" ON "Event" FOR SELECT USING ("status" = 'Published');
CREATE POLICY "Admin Full Access Event" ON "Event" FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

ALTER TABLE "EventMedia" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public Read Published EventMedia" ON "EventMedia" FOR SELECT USING (
  EXISTS (SELECT 1 FROM "Event" e WHERE e."id" = "eventId" AND e."status" = 'Published')
);
CREATE POLICY "Admin Full Access EventMedia" ON "EventMedia" FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

-- Authentication, RBAC, User Profiles, Titles & Security Tables
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "userId" VARCHAR(64);
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "creatorId" VARCHAR(64);
CREATE INDEX IF NOT EXISTS "Booking_userId_idx" ON "Booking" ("userId");

ALTER TABLE "PickleballReservation" ADD COLUMN IF NOT EXISTS "userId" VARCHAR(64);
CREATE INDEX IF NOT EXISTS "PickleballReservation_userId_idx" ON "PickleballReservation" ("userId");

ALTER TABLE "PickleballShopOrder" ADD COLUMN IF NOT EXISTS "userId" VARCHAR(64);
CREATE INDEX IF NOT EXISTS "PickleballShopOrder_userId_idx" ON "PickleballShopOrder" ("userId");

CREATE TABLE IF NOT EXISTS "users" (
  "id" VARCHAR(64) PRIMARY KEY,
  "email" VARCHAR(255) UNIQUE,
  "email_verified_at" TIMESTAMPTZ,
  "phone" VARCHAR(40) UNIQUE,
  "phone_verified_at" TIMESTAMPTZ,
  "password_hash" TEXT,
  "role" VARCHAR(30) NOT NULL DEFAULT 'user',
  "status" VARCHAR(30) NOT NULL DEFAULT 'active',
  "must_change_password" BOOLEAN NOT NULL DEFAULT FALSE,
  "token_version" INTEGER NOT NULL DEFAULT 1,
  "two_factor_enabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "two_factor_method" VARCHAR(20),
  "two_factor_secret" TEXT,
  "deleted_at" TIMESTAMPTZ,
  "purge_after" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "auth_providers" (
  "id" VARCHAR(64) PRIMARY KEY,
  "user_id" VARCHAR(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "provider" VARCHAR(30) NOT NULL,
  "provider_user_id" VARCHAR(255) NOT NULL,
  "email" VARCHAR(255),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("provider", "provider_user_id")
);

CREATE TABLE IF NOT EXISTS "otp_codes" (
  "id" VARCHAR(64) PRIMARY KEY,
  "user_id" VARCHAR(64) REFERENCES "users"("id") ON DELETE CASCADE,
  "phone" VARCHAR(40) NOT NULL,
  "purpose" VARCHAR(40) NOT NULL,
  "code_hash" VARCHAR(128) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "locked" BOOLEAN NOT NULL DEFAULT FALSE,
  "ip_address" VARCHAR(80),
  "expires_at" TIMESTAMPTZ NOT NULL,
  "consumed_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "refresh_tokens" (
  "id" VARCHAR(64) PRIMARY KEY,
  "user_id" VARCHAR(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" VARCHAR(128) UNIQUE NOT NULL,
  "family_id" VARCHAR(64) NOT NULL,
  "token_version" INTEGER NOT NULL DEFAULT 1,
  "device_info" VARCHAR(255),
  "ip_address" VARCHAR(80),
  "last_active_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "expires_at" TIMESTAMPTZ NOT NULL,
  "revoked_at" TIMESTAMPTZ,
  "replaced_by_hash" VARCHAR(128),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
  "id" VARCHAR(64) PRIMARY KEY,
  "user_id" VARCHAR(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" VARCHAR(128) UNIQUE NOT NULL,
  "purpose" VARCHAR(30) NOT NULL DEFAULT 'password_reset',
  "target_email" VARCHAR(255),
  "expires_at" TIMESTAMPTZ NOT NULL,
  "used_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "login_attempts" (
  "id" VARCHAR(64) PRIMARY KEY,
  "user_id" VARCHAR(64) REFERENCES "users"("id") ON DELETE SET NULL,
  "identifier" VARCHAR(255) NOT NULL,
  "method" VARCHAR(30) NOT NULL,
  "ip_address" VARCHAR(80),
  "user_agent" TEXT,
  "success" BOOLEAN NOT NULL,
  "failure_reason" VARCHAR(120),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" VARCHAR(64) PRIMARY KEY,
  "actor_user_id" VARCHAR(64) REFERENCES "users"("id") ON DELETE SET NULL,
  "target_user_id" VARCHAR(64) REFERENCES "users"("id") ON DELETE SET NULL,
  "action" VARCHAR(80) NOT NULL,
  "details" JSONB,
  "ip_address" VARCHAR(80),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "titles" (
  "id" VARCHAR(64) PRIMARY KEY,
  "slug" VARCHAR(80) UNIQUE NOT NULL,
  "name" VARCHAR(100) UNIQUE NOT NULL,
  "color" VARCHAR(40) NOT NULL DEFAULT '#1E5336',
  "icon" VARCHAR(40),
  "rarity" VARCHAR(30) NOT NULL DEFAULT 'Common',
  "built_in" BOOLEAN NOT NULL DEFAULT FALSE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "user_titles" (
  "id" VARCHAR(64) PRIMARY KEY,
  "user_id" VARCHAR(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "title_id" VARCHAR(64) NOT NULL REFERENCES "titles"("id") ON DELETE CASCADE,
  "assigned_by" VARCHAR(64),
  "assigned_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("user_id", "title_id")
);

CREATE TABLE IF NOT EXISTS "user_profiles" (
  "user_id" VARCHAR(64) PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "username" VARCHAR(80) UNIQUE NOT NULL,
  "display_name" VARCHAR(120) NOT NULL,
  "avatar_url" TEXT,
  "cover_banner_url" TEXT,
  "bio" TEXT,
  "active_title_id" VARCHAR(64) REFERENCES "titles"("id") ON DELETE SET NULL,
  "settings" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "creator_applications" (
  "id" VARCHAR(64) PRIMARY KEY,
  "user_id" VARCHAR(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "bio" TEXT NOT NULL,
  "portfolio_url" TEXT,
  "status" VARCHAR(30) NOT NULL DEFAULT 'pending',
  "reviewed_by" VARCHAR(64),
  "review_note" TEXT,
  "reviewed_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "system_settings" (
  "key" VARCHAR(100) PRIMARY KEY,
  "value" JSONB NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);







