-- AlterTable
ALTER TABLE "AdminUser" ADD COLUMN     "name" TEXT,
ADD COLUMN     "role" TEXT NOT NULL DEFAULT 'super_admin';

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "paymentReceiptUrl" TEXT,
ADD COLUMN     "validIdUrl" TEXT;

-- CreateTable
CREATE TABLE "PickleballPlayer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "skillLevel" TEXT DEFAULT 'Intermediate',
    "rating" DOUBLE PRECISION DEFAULT 3.5,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "losses" INTEGER NOT NULL DEFAULT 0,
    "points" INTEGER NOT NULL DEFAULT 0,
    "avatarUrl" TEXT,
    "validIdUrl" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PickleballPlayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PickleballCourt" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "courtNumber" INTEGER NOT NULL,
    "surface" TEXT NOT NULL DEFAULT 'Hardcourt',
    "hasLights" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL DEFAULT 'available',
    "hourlyRate" DOUBLE PRECISION NOT NULL DEFAULT 300,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PickleballCourt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PickleballReservation" (
    "id" TEXT NOT NULL,
    "bookingReference" TEXT,
    "court" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT,
    "customerEmail" TEXT,
    "validIdUrl" TEXT,
    "paymentReceiptUrl" TEXT,
    "date" TEXT NOT NULL,
    "time" TEXT NOT NULL,
    "duration" INTEGER NOT NULL DEFAULT 1,
    "players" INTEGER NOT NULL DEFAULT 2,
    "paddleRentalId" TEXT,
    "paddleRentalName" TEXT,
    "paddleCount" INTEGER,
    "paymentMethod" TEXT NOT NULL DEFAULT 'Pay at Venue',
    "paymentStatus" TEXT NOT NULL DEFAULT 'pending',
    "bookingStatus" TEXT NOT NULL DEFAULT 'confirmed',
    "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PickleballReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PickleballOpenPlaySession" (
    "id" TEXT NOT NULL,
    "court" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "dayOfWeek" TEXT,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "maxPlayers" INTEGER NOT NULL DEFAULT 16,
    "registeredCount" INTEGER NOT NULL DEFAULT 0,
    "queueCount" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'upcoming',
    "isRegistrationOpen" BOOLEAN NOT NULL DEFAULT true,
    "isQueueOpen" BOOLEAN NOT NULL DEFAULT true,
    "price" DOUBLE PRECISION NOT NULL DEFAULT 150,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PickleballOpenPlaySession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PickleballPaddle" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "model" TEXT,
    "type" TEXT NOT NULL DEFAULT 'Control',
    "price" DOUBLE PRECISION NOT NULL DEFAULT 150,
    "condition" TEXT NOT NULL DEFAULT 'Excellent',
    "availability" TEXT NOT NULL DEFAULT 'Available',
    "totalQuantity" INTEGER NOT NULL DEFAULT 1,
    "quantityAvailable" INTEGER NOT NULL DEFAULT 1,
    "rentalDuration" TEXT DEFAULT '2 Hours / Session',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PickleballPaddle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PickleballPaddleRental" (
    "id" TEXT NOT NULL,
    "paddleId" TEXT NOT NULL,
    "paddleName" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerContact" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "courtAssigned" TEXT,
    "rentedAt" TEXT NOT NULL,
    "returnDue" TEXT,
    "returnedAt" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "totalFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "paymentStatus" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PickleballPaddleRental_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PickleballTournament" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "format" TEXT NOT NULL DEFAULT 'pairing',
    "type" TEXT NOT NULL DEFAULT 'Open Category',
    "date" TEXT NOT NULL,
    "time" TEXT,
    "location" TEXT NOT NULL DEFAULT 'ROL-EMS Resort – Courts 1 & 2',
    "registrationFee" DOUBLE PRECISION NOT NULL DEFAULT 500,
    "maxTeams" INTEGER NOT NULL DEFAULT 16,
    "prizePool" TEXT,
    "status" TEXT NOT NULL DEFAULT 'upcoming',
    "published" BOOLEAN NOT NULL DEFAULT true,
    "championPair" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PickleballTournament_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PickleballMatch" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT,
    "matchType" TEXT NOT NULL DEFAULT 'mini-match',
    "round" TEXT,
    "court" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "time" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "team1" TEXT NOT NULL,
    "team2" TEXT NOT NULL,
    "team1Score" INTEGER NOT NULL DEFAULT 0,
    "team2Score" INTEGER NOT NULL DEFAULT 0,
    "winnerName" TEXT,
    "nextMatchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PickleballMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PickleballTransaction" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "paymentMethod" TEXT NOT NULL DEFAULT 'cash',
    "paymentStatus" TEXT NOT NULL DEFAULT 'completed',
    "description" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerEmail" TEXT,
    "relatedId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PickleballTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PickleballCoach" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sport" TEXT NOT NULL DEFAULT 'Pickleball',
    "title" TEXT NOT NULL,
    "avatar" TEXT,
    "bio" TEXT,
    "rating" DOUBLE PRECISION NOT NULL DEFAULT 4.8,
    "hourlyRate" DOUBLE PRECISION NOT NULL DEFAULT 450,
    "experienceYears" INTEGER NOT NULL DEFAULT 5,
    "availableDays" JSONB,
    "timeSlots" JSONB,
    "packages" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PickleballCoach_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PickleballCoachingBooking" (
    "id" TEXT NOT NULL,
    "coachId" TEXT NOT NULL,
    "coachName" TEXT NOT NULL,
    "playerName" TEXT NOT NULL,
    "playerContact" TEXT,
    "sport" TEXT NOT NULL DEFAULT 'Pickleball',
    "date" TEXT NOT NULL,
    "time" TEXT NOT NULL,
    "packageName" TEXT NOT NULL,
    "totalPrice" DOUBLE PRECISION NOT NULL DEFAULT 450,
    "status" TEXT NOT NULL DEFAULT 'confirmed',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PickleballCoachingBooking_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PickleballPlayer_name_idx" ON "PickleballPlayer"("name");

-- CreateIndex
CREATE UNIQUE INDEX "PickleballReservation_bookingReference_key" ON "PickleballReservation"("bookingReference");

-- CreateIndex
CREATE INDEX "PickleballReservation_court_date_idx" ON "PickleballReservation"("court", "date");

-- CreateIndex
CREATE INDEX "PickleballReservation_bookingReference_idx" ON "PickleballReservation"("bookingReference");

-- CreateIndex
CREATE INDEX "PickleballReservation_customerName_idx" ON "PickleballReservation"("customerName");

-- CreateIndex
CREATE INDEX "PickleballOpenPlaySession_court_date_idx" ON "PickleballOpenPlaySession"("court", "date");

-- CreateIndex
CREATE INDEX "PickleballPaddleRental_paddleId_idx" ON "PickleballPaddleRental"("paddleId");

-- CreateIndex
CREATE INDEX "PickleballPaddleRental_customerName_idx" ON "PickleballPaddleRental"("customerName");

-- CreateIndex
CREATE INDEX "PickleballMatch_tournamentId_idx" ON "PickleballMatch"("tournamentId");

-- CreateIndex
CREATE INDEX "PickleballMatch_court_date_idx" ON "PickleballMatch"("court", "date");

-- CreateIndex
CREATE UNIQUE INDEX "PickleballTransaction_reference_key" ON "PickleballTransaction"("reference");

-- CreateIndex
CREATE INDEX "PickleballTransaction_type_idx" ON "PickleballTransaction"("type");

-- CreateIndex
CREATE INDEX "PickleballTransaction_customerName_idx" ON "PickleballTransaction"("customerName");

-- CreateIndex
CREATE INDEX "PickleballCoach_name_idx" ON "PickleballCoach"("name");

-- CreateIndex
CREATE INDEX "PickleballCoachingBooking_coachId_idx" ON "PickleballCoachingBooking"("coachId");

-- CreateIndex
CREATE INDEX "PickleballCoachingBooking_date_idx" ON "PickleballCoachingBooking"("date");

-- CreateIndex
CREATE INDEX "PickleballCoachingBooking_playerName_idx" ON "PickleballCoachingBooking"("playerName");

-- AddForeignKey
ALTER TABLE "PickleballCoachingBooking" ADD CONSTRAINT "PickleballCoachingBooking_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "PickleballCoach"("id") ON DELETE CASCADE ON UPDATE CASCADE;
