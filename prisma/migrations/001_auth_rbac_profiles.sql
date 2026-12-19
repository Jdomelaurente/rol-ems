-- Additive Migration: Complete Auth, RBAC, User Profiles, Titles, OTP, Sessions & Audit Logs
-- Safe to run on existing databases (no existing tables dropped or renamed).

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

CREATE INDEX IF NOT EXISTS "users_role_idx" ON "users" ("role");
CREATE INDEX IF NOT EXISTS "users_status_idx" ON "users" ("status");
CREATE INDEX IF NOT EXISTS "users_deleted_at_idx" ON "users" ("deleted_at");

CREATE TABLE IF NOT EXISTS "auth_providers" (
  "id" VARCHAR(64) PRIMARY KEY,
  "user_id" VARCHAR(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "provider" VARCHAR(30) NOT NULL,
  "provider_user_id" VARCHAR(255) NOT NULL,
  "email" VARCHAR(255),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("provider", "provider_user_id")
);

CREATE INDEX IF NOT EXISTS "auth_providers_user_id_idx" ON "auth_providers" ("user_id");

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

CREATE INDEX IF NOT EXISTS "otp_codes_phone_created_idx" ON "otp_codes" ("phone", "created_at");
CREATE INDEX IF NOT EXISTS "otp_codes_ip_created_idx" ON "otp_codes" ("ip_address", "created_at");
CREATE INDEX IF NOT EXISTS "otp_codes_user_id_idx" ON "otp_codes" ("user_id");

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

CREATE INDEX IF NOT EXISTS "refresh_tokens_user_id_idx" ON "refresh_tokens" ("user_id");
CREATE INDEX IF NOT EXISTS "refresh_tokens_family_id_idx" ON "refresh_tokens" ("family_id");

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

CREATE INDEX IF NOT EXISTS "password_reset_tokens_user_id_idx" ON "password_reset_tokens" ("user_id");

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

CREATE INDEX IF NOT EXISTS "login_attempts_identifier_created_idx" ON "login_attempts" ("identifier", "created_at");
CREATE INDEX IF NOT EXISTS "login_attempts_ip_created_idx" ON "login_attempts" ("ip_address", "created_at");
CREATE INDEX IF NOT EXISTS "login_attempts_user_id_created_idx" ON "login_attempts" ("user_id", "created_at");

CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" VARCHAR(64) PRIMARY KEY,
  "actor_user_id" VARCHAR(64) REFERENCES "users"("id") ON DELETE SET NULL,
  "target_user_id" VARCHAR(64) REFERENCES "users"("id") ON DELETE SET NULL,
  "action" VARCHAR(80) NOT NULL,
  "details" JSONB,
  "ip_address" VARCHAR(80),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "audit_logs_actor_user_id_idx" ON "audit_logs" ("actor_user_id");
CREATE INDEX IF NOT EXISTS "audit_logs_target_user_id_idx" ON "audit_logs" ("target_user_id");
CREATE INDEX IF NOT EXISTS "audit_logs_action_created_idx" ON "audit_logs" ("action", "created_at");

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

CREATE INDEX IF NOT EXISTS "user_titles_user_id_idx" ON "user_titles" ("user_id");
CREATE INDEX IF NOT EXISTS "user_titles_title_id_idx" ON "user_titles" ("title_id");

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

CREATE INDEX IF NOT EXISTS "user_profiles_active_title_id_idx" ON "user_profiles" ("active_title_id");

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

CREATE INDEX IF NOT EXISTS "creator_applications_user_id_idx" ON "creator_applications" ("user_id");
CREATE INDEX IF NOT EXISTS "creator_applications_status_idx" ON "creator_applications" ("status");

CREATE TABLE IF NOT EXISTS "system_settings" (
  "key" VARCHAR(100) PRIMARY KEY,
  "value" JSONB NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
