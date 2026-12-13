# BM360 — Bharat Mandapam Facility Operations Platform

A housekeeping and facility-operations platform for Bharat Mandapam, consisting of:

- **Web portal** (this repo) — Next.js admin/ITPO/agency dashboards + public citizen complaint page
- **Android app** — Expo / React Native app (`BM360_ANDROID_NATIVE_APP` repo) consuming the same API
- **PostgreSQL database** — single source of truth for all operational data

## Tech Stack

- **Framework**: Next.js (App Router) + TypeScript + Tailwind CSS
- **Database**: PostgreSQL via `pg` Pool (`lib/db.ts`)
- **Auth**: OTP login (SMS via Twilio / email via Resend or SMTP) → JWT session
- **Android app**: Expo SDK 58 / React Native, Expo Router

## Architecture

```
React Native app ──HTTPS──► Next.js API routes ──► PostgreSQL
Web browser     ──HTTPS──►        (app/api/*)        (Render Postgres)
```

- The mobile app and web portal never touch the database directly — all data flows through `/api/*` route handlers.
- API routes use parameterized SQL only (no string interpolation of user input).

## Authentication

### Login flow (agency staff — mobile & web)

1. `POST /api/auth/send-otp` `{ identifier, type: 'mobile' | 'email' }`
   - `identifier` = 10-digit mobile **or** email address
   - Generates a 6-digit OTP stored in the `otp_codes` Postgres table
   - **Rate limits**: 1 OTP per identifier per 60s, max 5 per hour per identifier
   - Sends via Twilio SMS (mobile) or Resend/SMTP email (email)
2. `POST /api/auth/login` `{ identifier, otp }`
   - Verifies OTP (5-min expiry, max 3 attempts, single-use)
   - Finds the staff record: email match for emails, phone-digit match for mobiles
   - Falls back to agency contact phone/email → resolves to that agency's manager staff
   - Returns `{ ok, role, staffId, name, token }` and sets an httpOnly cookie `bm360_jwt` (8h)
3. `GET /api/auth/me` — returns `{ uid, role, type, staffId, name }` from the session

### Session transport (dual)

`getSession()` in `lib/auth.ts` accepts **either**:

- `Authorization: Bearer <jwt>` header — used by the React Native app (token returned by `/api/auth/login`)
- `bm360_jwt` httpOnly cookie — used by the web portal

The JWT payload is `{ uid, role, type, staffId? }`. `staffId` identifies the exact staff record authenticated — the app uses it to resolve role/profile deterministically (fixes supervisor-shown-as-manager bugs).

### Admin / ITPO login

`POST /api/auth/login` `{ username, password }` — bcrypt check against `admins` or `itpo_officials` tables. Also returns a `token`.

## API routes & authorization

Every route under `app/api/` requires a valid session **except**:

| Route | Methods | Why public |
|---|---|---|
| `/api/auth/*` | all | login flow itself |
| `GET /api/zones` | GET | public complaint form needs zone list |
| `GET /api/categories` | GET | public complaint form needs service types |
| `GET /api/areas` | GET | public area lists |
| `POST /api/complaints` | POST | citizen complaint submission (no login) |
| `GET /api/photo` | GET | complaint evidence images |

All other methods require `getSession()` → `401 Unauthorized` otherwise.

### Route map

| Route | Methods | Notes |
|---|---|---|
| `/api/staff` | GET POST PATCH DELETE | staff CRUD; `email` supported on create/update |
| `/api/complaints` | GET POST PATCH DELETE | complaints; PATCH handles status, edits, photo uploads (multipart) |
| `/api/agencies` | GET POST PATCH DELETE | agency CRUD |
| `/api/zones` | GET public; POST PATCH DELETE authed | zone master + `access_mobiles` |
| `/api/categories` | GET public; POST PATCH DELETE authed | complaint service types |
| `/api/areas` | GET public; POST PATCH DELETE authed | sub-areas per zone |
| `/api/attendance` | all authed | field-staff attendance + photos (CSV + DB) |
| `/api/officials` | all authed | ITPO officials CRUD |
| `/api/notifications` | all authed | in-app notifications |
| `/api/qrcodes` | all authed | custom QR codes |
| `/api/settings` | all authed | `app_settings` key-value store |
| `/api/activity` | all authed | activity log |
| `/api/photo` | GET public | serves complaint photos |

## Database

Schema: `db/schema.sql` · Migrations: `db/migrations.sql`

Key tables: `agencies`, `staff` (incl. `email`, `username`, `zones[]`, `reporting_supervisor_id`), `complaints`, `complaint_updates`, `attendance`, `itpo_officials`, `admins`, `zones`, `areas`, `categories`, `notifications`, `qr_codes`, `app_settings`, `activity_log`, `media_files`, `otp_codes`.

The API self-heals missing columns (progressive column-drop retries) but run migrations on schema drift:

```bash
psql "$DATABASE_URL" -f db/migrations.sql
```

`otp_codes` is also auto-created on first use.

## Environment variables

See `.env.example`. Required in production:

| Var | Purpose |
|---|---|
| `DATABASE_URL` or `PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE` | Postgres connection |
| `JWT_SECRET` (or `SESSION_SECRET`) | **Required in production** — app throws without it |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_PHONE_NUMBER` | SMS OTP |
| `RESEND_API_KEY` / `RESEND_FROM` or `SMTP_*` | Email OTP |
| `OTP_DEV_ECHO=1` | optional, non-production only: return OTP in send-otp response for testing |

## Web portals

| Route | Portal |
|---|---|
| `/` | Login |
| `/dashboard` | Admin |
| `/itpo-dashboard` | ITPO |
| `/agency-dashboard` | Agency (manager / supervisor / field staff) |
| `/official-dashboard` | Individual ITPO official |
| `/raise-complaint` | Public citizen complaint form (QR-scannable) |

## Mobile app

Separate repo: `BM360_ANDROID_NATIVE_APP` (Expo SDK 58). Set `extra.apiBase` in `app.json` to this server's URL. Auth token from `/api/auth/login` is stored in SecureStore and sent as `Authorization: Bearer`.

## Scripts

```bash
npm run dev     # next dev
npm run build   # next build
npm run start   # next start
npm run lint    # next lint
npx tsc --noEmit
```

## Deployment

Deployed on Render (web service + managed Postgres). Render auto-deploys on push to `main`. After deploy, run `db/migrations.sql` against the production database if schema changes are pending.
