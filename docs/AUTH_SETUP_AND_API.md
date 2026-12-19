# ROL-EMS Resort & Sports Complex — Authentication, RBAC & Profile System Guide

This document covers the architecture, environment configuration, OAuth/SMS setup, migrations, starter seed script, complete API endpoint reference, and verification checklist.

---

## 1. Folder & Architecture Overview

### Backend (`lib/auth/`, `prisma/`, `app/api/`)
- `lib/auth/password.ts` — Argon2id hashing + unique per-password random salt + HMAC `PASSWORD_PEPPER`, constant-time dummy verification, and common/breached password checks.
- `lib/auth/jwt-edge.ts` & `lib/auth/tokens.ts` — Edge-compatible WebCrypto HS256 JWT access tokens (~15m) + rotating SHA-256 hashed HttpOnly refresh cookies (`30d`) with reuse family revocation.
- `lib/auth/auth-service.ts` — Session issuance, cookie helpers, refresh token rotation, `getAuthenticatedUserFromCookies()`, and CSRF `isValidOrigin()` verification.
- `lib/auth/rbac.ts` — Unified `requireApiAuth()` server-side RBAC guard (`401` unauthenticated, `403` wrong role / `MUST_CHANGE_PASSWORD`), role-change token invalidation, and self/last-admin safety checks.
- `lib/auth/oauth.ts` & `lib/auth/oauth-callback.ts` — Google & Facebook OAuth 2.0 with PKCE (`S256`), HMAC-signed `state` (`timingSafeEqual`), server-side token verification, and ownership-verified account linking.
- `lib/auth/sms.ts` & `lib/auth/otp.ts` — Swappable `SmsProvider` (`console` | `semaphore` | `twilio`), E.164 normalization, `crypto.randomInt` 6-digit codes, HMAC-SHA256 hashed storage, 5-minute expiry, 5-attempt lockout, 60s resend cooldown, and 3/15m phone + IP rate limits.
- `lib/auth/db.ts`, `lib/auth/db-admin.ts`, `lib/auth/db-creator.ts` — Prisma PostgreSQL persistence with automatic `.local-db/state-store.json` local fallback when Postgres is unreachable.
- `middleware.ts` — Edge security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS in production, `Cache-Control: no-store` on private APIs), HTTPS enforcement, and page/API RBAC route protection.

### Frontend Design System & Pages (`lib/theme.ts`, `components/`, `app/`)
- `lib/theme.ts` & `components/ui/` — Shared design tokens and reusable components: `ActionButton`, `Input`, `PasswordInput`, `PhoneInput`, `OTPInput`, `Modal`, `Toast`, `SocialLoginButton`, `Loader`, `Badge` (`RoleBadge`, `TitleBadge`, `UserIdentityBadge`), `Avatar`, `Tabs`, `DataTable`.
- Auth & Booking Guard UX:
  - `context/AuthContext.tsx` & `components/auth/WelcomeAuthPopup.tsx` — Transparent frosted-glass Login/Sign-Up popup (with top-right `X`) + `"Please log in to continue"` modal preserving return URL & pending action.
- Pages:
  - `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/otp-verify`, `/force-change-password`
  - `/my-bookings`, `/profile/settings`, `/u/[username]`
  - `/creator`, `/admin/users`, `/admin/titles`

---

## 2. Setup Guide

### Step 1: Environment Variables
Copy `.env.example` to `.env` (never commit `.env`):
```bash
cp .env.example .env
```

Required secrets and settings:
- **Database**: `DATABASE_URL`
- **JWT & Hashing**:
  - `SESSION_SECRET` (64-char random hex)
  - `JWT_ACCESS_SECRET` (64-char random hex)
  - `JWT_REFRESH_SECRET` (64-char random hex)
  - `PASSWORD_PEPPER` (secret pepper string)
  - `NEXT_PUBLIC_SITE_URL` (`http://localhost:3000` in dev, `https://yourdomain.com` in prod)
- **Seeded Starter Accounts** (change defaults before seeding production):
  - `SEED_ADMIN_EMAIL`, `SEED_ADMIN_USERNAME`, `SEED_ADMIN_DISPLAY_NAME`, `SEED_ADMIN_PASSWORD`
  - `SEED_CREATOR1_EMAIL`, `SEED_CREATOR1_USERNAME`, `SEED_CREATOR1_DISPLAY_NAME`, `SEED_CREATOR1_PASSWORD`
  - `SEED_CREATOR2_EMAIL`, `SEED_CREATOR2_USERNAME`, `SEED_CREATOR2_DISPLAY_NAME`, `SEED_CREATOR2_PASSWORD`

### Step 2: Database Migrations & Starter Seed
```bash
# Apply Prisma schema & SQL migration
npx prisma generate
npx prisma db push
# (Or run prisma/migrations/001_auth_rbac_profiles.sql directly on PostgreSQL / Supabase)

# Seed 1 Admin ("Founder") + 2 Creators ("Verified Creator") idempotently
npm run seed:auth
```
All seeded starter accounts start with `mustChangePassword = true` and are forced onto `/force-change-password` on first login.

### Step 3: Google & Facebook OAuth 2.0 Apps
1. **Google Cloud Console**:
   - Create an OAuth 2.0 Web Client ID.
   - Authorized Redirect URI: `${NEXT_PUBLIC_SITE_URL}/api/auth/oauth/google/callback`
   - Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` in `.env`.
2. **Meta / Facebook Developers**:
   - Create a Facebook App -> Add **Facebook Login**.
   - Valid OAuth Redirect URI: `${NEXT_PUBLIC_SITE_URL}/api/auth/oauth/facebook/callback`
   - Set `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET`, and `FACEBOOK_REDIRECT_URI` in `.env`.

### Step 4: SMS OTP Provider
Set `SMS_PROVIDER` in `.env`:
- `"console"`: Development mode — logs OTP cleanly on server and returns `devOtpCode` in non-production JSON for local QA.
- `"semaphore"` (Philippines `+63` recommended): Set `SEMAPHORE_API_KEY` and `SEMAPHORE_SENDER_NAME`.
- `"twilio"`: Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_PHONE_NUMBER`.

---

## 3. API Endpoint Reference

### Authentication & Sessions
| Endpoint | Method | Role | Description & Example |
| :--- | :--- | :--- | :--- |
| `/api/auth/signup` | `POST` | Guest | Body `{ email, password, displayName, username }` -> `201` `{ ok, user, emailVerificationSent }` |
| `/api/auth/login` | `POST` | Guest | Body `{ email, password }` -> `200` `{ ok, mustChangePassword, user }` (429 after 5+ failures) |
| `/api/auth/verify-email` | `GET` | Public | Query `?token=...` -> verifies email (single-use) |
| `/api/auth/refresh` | `POST` | Cookie | Rotates refresh token & issues new 15m JWT access token (`401` on reuse) |
| `/api/auth/logout` | `POST` | Auth | Revokes current refresh session & clears cookies |
| `/api/auth/logout-all` | `POST` | Auth | Revokes all device refresh tokens + increments `tokenVersion` |
| `/api/auth/forgot-password` | `POST` | Guest | Body `{ email }` -> generic `200` anti-enumeration message + 30m reset token |
| `/api/auth/reset-password` | `POST` | Guest | Body `{ token, password }` -> single-use reset + invalidates all sessions |
| `/api/auth/change-password` | `POST` | Auth | Body `{ currentPassword, newPassword }` -> clears `mustChangePassword` |
| `/api/auth/me` | `GET` | Auth | Returns `200 { ok, user }` or `401` |

### OAuth & Account Providers
| Endpoint | Method | Role | Description |
| :--- | :--- | :--- | :--- |
| `/api/auth/oauth/google` | `GET` | Public/Auth | Starts PKCE (`S256`) + signed `state` Google OAuth redirect |
| `/api/auth/oauth/google/callback` | `GET` | Public/Auth | Verifies state, PKCE, token server-side; redirects to `/login?linkPending=1` if email already exists |
| `/api/auth/oauth/facebook` | `GET` | Public/Auth | Starts PKCE (`S256`) + signed `state` Facebook OAuth redirect |
| `/api/auth/oauth/facebook/callback` | `GET` | Public/Auth | Verifies state, PKCE, `debug_token` + `appsecret_proof`; ownership check on email collision |
| `/api/auth/oauth/confirm-link` | `POST` | Pending Cookie | Body `{ password }` -> verifies existing account password & links social provider |
| `/api/account/providers` | `GET` | Auth | Returns linked providers, `hasPassword`, `loginMethodCount`, `canUnlink` |
| `/api/account/providers/[provider]` | `DELETE` | Auth | Unlinks `google`, `facebook`, or `phone` (blocks if `loginMethodCount <= 1`) |

### Phone OTP
| Endpoint | Method | Role | Description |
| :--- | :--- | :--- | :--- |
| `/api/auth/otp/send` | `POST` | Public / Auth (`verify_phone`) | Body `{ phone, purpose }` -> sends 6-digit code (`429` cooldown/3-per-15m/IP limits) |
| `/api/auth/otp/verify` | `POST` | Public / Auth (`verify_phone`) | Body `{ phone, code, purpose }` -> verifies code (`423` on 5th wrong attempt), creates/logs in user or links phone |

### Bookings & User Profiles
| Endpoint | Method | Role | Description |
| :--- | :--- | :--- | :--- |
| `/api/bookings`, `/api/checkout`, `/api/pickleball/{reservations,paddles,shop,coaching,open-play}` | `POST` | Auth (`user`/`creator`/`admin`) | Booking & order creation requires login (`401` if guest) |
| `/api/bookings/my` | `GET` | Auth | Lists signed-in user's bookings, court reservations, and shop orders |
| `/api/profile` | `GET`/`PATCH` | Auth | Read/update displayName, username, bio, activeTitleId, preferences, privacy; lists sessions & login activity |
| `/api/profile/change-email` | `POST` | Auth | Body `{ newEmail, currentPassword }` -> updates email, resets verified flag, sends re-verification link |
| `/api/profile/avatar` | `POST`/`DELETE` | Auth | Validates image bytes with `sharp`, strips EXIF, resizes WebP (`256×256` avatar / `1200×360` banner) |
| `/api/profile/sessions` & `/api/profile/sessions/[id]` | `GET`/`DELETE` | Auth | List active devices & log out individual device |
| `/api/profile/2fa` | `POST` | Auth | Actions: `setup_totp`, `verify_totp`, `enable_otp`, `disable` |
| `/api/profile/delete-account` | `POST` | Auth | Password/OTP confirmed soft delete with 14-day grace period (`purgeAfter`) |
| `/api/users/[username]` | `GET` | Public/Auth | Public profile obeying `profileVisibility` (`public`/`members`/`private`) and `showEmail`/`showPhone` |

### Creator Dashboard & Admin Governance
| Endpoint | Method | Role | Description |
| :--- | :--- | :--- | :--- |
| `/api/creator/apply` | `GET`/`POST` | Auth (`user`) | Check toggle & submit Creator application |
| `/api/creator/overview` | `GET` | `creator` or `admin` | Creator stats (`totalListings`, `publishedListings`, `totalBookings`, `totalRevenue`), listings & bookings |
| `/api/creator/listings` | `GET`/`POST`/`PATCH`/`DELETE` | `creator` or `admin` | Manage creator-owned sessions/clinics (`403` across owners unless admin) |
| `/api/admin/members` | `GET` | `admin` | Paginated, searchable, filterable users list + `totalAdmins` + titles |
| `/api/admin/members/[id]/role` | `PATCH` | `admin` | Promote/demote user (blocks self-demotion & last-admin removal; invalidates tokens immediately) |
| `/api/admin/members/[id]/status` | `PATCH` | `admin` | Suspend or reactivate user (blocks self-suspend & last active admin) |
| `/api/admin/titles` | `GET`/`POST` | `admin` | List & create custom titles (`name`, `color`, `icon`, `rarity`) |
| `/api/admin/titles/assign` | `POST`/`DELETE` | `admin` | Assign or remove title on user |
| `/api/admin/creator-applications` | `GET`/`PATCH`/`POST` | `admin` | List apps, toggle `allowCreatorApplications`, approve/reject applications |
| `/api/admin/audit-logs` | `GET` | `admin` | Paginated, filterable security & governance audit logs |

---

## 4. Verification Test Checklist

- [x] Guest browsing works freely across `/home`, `/cottage`, `/badminton`, `/events`, `/pickleball/*`
- [x] Clicking any booking/reserve/checkout action as guest shows `"Please log in to continue"` modal and returns to exact page/action after login
- [x] Server-side middleware & API routes return `401` when logged out and `403` when role is forbidden
- [x] Email+Password signup, strength meter, common password rejection, email verification, and 30m single-use password reset
- [x] Google & Facebook OAuth 2.0 with PKCE (`S256`), signed `state`, ownership verification on existing email collision, and last-login-method unlink guard
- [x] Phone OTP with PH (`+63`) default, E.164 format, 6-digit crypto code, SHA-256 hashed storage, 5m expiry, 5-attempt lockout, 60s countdown, 3/15m phone & IP rate limits
- [x] Seeded Admin (`Founder`) & 2 Creators (`Verified Creator`) run idempotently and enforce `mustChangePassword` on first login
- [x] Normal user blocked (`403`) from `/admin/*` & `/api/admin/*` and `/creator`
- [x] Admin promotes/demotes (with immediate token invalidation), protects self & last admin, suspends/reactivates, creates/assigns/removes titles, toggles/approves creator apps, inspects audit logs
- [x] Profile Settings (6 tabs + `sharp` avatar/banner upload, active title picker, active sessions, TOTP/SMS 2FA, 14-day soft delete) & `/u/[username]` public profile privacy controls
