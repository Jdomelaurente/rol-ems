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
  ('court-1', 'Court 1 (Before)', 1, 'Pro-Cushion Acrylic', true, 'available', 300),
  ('court-2', 'Court 2 (Patience)', 2, 'Pro-Cushion Acrylic', true, 'available', 300),
  ('court-3', 'Court 3 (Power)', 3, 'Pro-Cushion Acrylic', true, 'available', 300)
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

-- Allow staff to delete valid IDs if record purged
CREATE POLICY "Allow staff to delete valid IDs"
ON storage.objects FOR DELETE
USING (bucket_id = 'valid-ids' AND auth.role() = 'authenticated');

