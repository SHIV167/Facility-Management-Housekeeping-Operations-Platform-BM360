# BM360 Testing Guide

Complete automation testing setup for the BM360 platform — **web** (`bm360-backend`, Next.js 16 + Postgres on Render) and **app** (`BM360_ANDROID_NATIVE_APP`, Expo SDK 58 / React Native 0.88).

---

## 1. Strategy — test pyramid

```
        ┌──────────────┐
        │  E2E (few)   │  golden user journeys only
        ├──────────────┤
        │ Integration  │  API routes + real test DB
        ├──────────────┤
        │    Unit      │  lib/ helpers, validation, pure logic
        └──────────────┘
```

Rules of thumb:

- **Unit tests** cover pure logic: JWT, OTP rules, zone matching, QR payload building, photo URL resolution, staff matching. Fast, no DB, no network.
- **Integration tests** cover API routes end-to-end against a disposable Postgres database. External services (Twilio, Resend, Cloudinary, camera, GPS) are always mocked.
- **E2E tests** cover only critical journeys (login → mark attendance → raise complaint → resolve). Keep the count small — they are slow and brittle.

---

## 2. Repository layout

| Repo | Path | Stack | Test runner |
|------|------|-------|-------------|
| Backend / web | `E:\bm360-backend` | Next.js 16, React 19, `pg`, Tailwind 4 | Jest + babel-jest (TS) + Playwright (E2E) |
| Mobile app | `E:\360` | Expo SDK 58, RN 0.88, Expo Router | Jest + RNTL (unit) + Maestro (E2E) |

---

## 3. Backend testing (web)

### 3.1 Install

Jest is already configured (`jest.config.mjs` + `babel.config.json`):

```js
// jest.config.mjs
export default {
  testEnvironment: 'node',
  roots: ['<rootDir>/lib', '<rootDir>/tests'],
  testMatch: ['**/__tests__/**/*.test.ts', '**/api/**/*.test.ts'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/$1' },
  transform: { '^.+\\.tsx?$': 'babel-jest' },
}
```

> Note: Jest was chosen over Vitest because this Windows machine's Application Control policy blocks Vitest's native Rollup/Rolldown binaries. Jest is pure JS and works everywhere, including CI.

### 3.2 Commands

```bash
npm test              # jest (unit + integration)
npm run test:watch    # jest watch mode
npx tsc --noEmit      # typecheck (run before every commit)
npm run lint          # next lint
```

### 3.3 Unit tests — `lib/__tests__/`

| File | Covers |
|------|--------|
| `jwt.test.ts` | `signJwt`/`verifyJwt` round-trip, tampered token → `null`, expiry, production secret requirement |
| `zones.test.ts` | `ZONE_NAMES` uniqueness, `defaultZones` All-Campus sentinel (id 0), status values |
| `mediaUrl.test.ts` | `mediaUrl()` resolution: absolute URL passthrough, `/api/photo` passthrough, filename → `/api/photo?f=` |
| `qrcodes.test.ts` | `buildQrPayload()` complaint link with zone/agency params, custom URL passthrough, localStorage guards |
| `otp.test.ts` | `generateOtp`/`verifyOtp` rate limits (1/60s, 5/hour), TTL, attempt counting — `pg` mocked via `jest.mock('@/lib/db')` |
| `notify.test.ts` | `notifyComplaint` — correct SMS/email targets per role, OTP inclusion on create, no duplicate on non-transition |

### 3.4 Integration tests — `tests/api/`

API tests run against a **dedicated test database** — never production.

**Setup (one time):**

```bash
# 1. Create a test database on your Postgres instance (Render dashboard → DB → psql)
CREATE DATABASE bm360_test;

# 2. Apply schema + seed
psql "$TEST_DATABASE_URL" -f db/migrations.sql
psql "$TEST_DATABASE_URL" -f db/seed-test.sql

# 3. Create .env.test (gitignored) — db.ts reads PG* vars
PGHOST=localhost
PGPORT=5432
PGUSER=bm360
PGPASSWORD=test
PGDATABASE=bm360_test
JWT_SECRET=test-secret
OTP_DEV_ECHO=1
TWILIO_ACCOUNT_SID=test
TWILIO_AUTH_TOKEN=test
TWILIO_FROM=+10000000000
RESEND_API_KEY=re_test
SITE_URL=http://localhost:3000
# Do NOT set CLOUDINARY_* — tests exercise the DB fallback path
```

**Run:**

```bash
# Terminal 1 — boot the app against the test DB
set -a; . ./.env.test; set +a
npm run dev -- -p 3100

# Terminal 2 — run API tests
TEST_BASE_URL=http://localhost:3100 npm test -- tests/api --runInBand
```

`tests/api/` suites (run with `--runInBand` — serial, avoids public_id/OTP races):

| File | Covers |
|------|--------|
| `smoke.test.ts` | Every guarded route returns `401` without a token; public zones + citizen complaint POST |
| `auth.test.ts` | send-otp validation, admin login, OTP wrong/correct, agency-contact auto-provision, `/me` session, role-scoped access |
| `complaints-flow.test.ts` | Complaint lifecycle: create (zone→agency auto-assign), list, status transitions, partial update, delete |
| `uploads.test.ts` | Photo data-URL → stored + retrievable via `/api/photo`; attendance validation + save + JSON read |
| `zones-flow.test.ts` | Zone create, rename cascade to staff, delete guard (409 in-use), unused delete, status filter |
| `live.test.ts` | Opt-in production smoke (`LIVE_BASE_URL`) — site up, zones API, auth guards, input validation |

- Complaint create → agency auto-assignment by zone → notification with OTP
- Status → RESOLVED fires resolution notification exactly once
- Attendance photo mandatory; self-mark vs manager edit permissions; zone/agency scoping
- Zone rename cascades; delete returns `409` with usage counts when in use
- OTP rate limiting enforced at the route level

### 3.5 Seed data — `db/seed-test.sql`

Fixed, deterministic fixtures: all zones, 3 agencies with zone mappings, staff in every role (admin/manager/supervisor/field), ITPO officials, sample complaints in every status, attendance rows. Safe to re-run (`ON CONFLICT DO NOTHING` / `TRUNCATE`-free inserts).

### 3.6 E2E — Playwright

```bash
npm i -D @playwright/test
npx playwright install chromium
```

`playwright.config.ts` starts `next dev` on port 3200 with `.env.test`. Specs in `e2e/`:

| Spec | Journey |
|------|---------|
| `admin-zones.spec.ts` | Login → Zones CRUD → rename cascades → delete guard |
| `complaint-lifecycle.spec.ts` | Register complaint → assign agency → photos → resolve → notification logged |
| `attendance.spec.ts` | Mark attendance (camera via fake media stream) → edit as manager → export |
| `agency-scope.spec.ts` | Agency login → zone switch restricted to assigned zones → scoped complaint list |
| `citizen-qr.spec.ts` | Public `/raise-complaint?zone=…` → submit → OTP verify |

Camera/GPS are faked with Playwright's `permissions: ['camera']` + `--use-fake-device-for-media-stream` and `context.grantPermissions(['geolocation'])`.

---

## 4. App testing (`E:\360`)

### 4.1 Install

```bash
cd E:\360
npx expo install jest-expo jest @testing-library/react-native react-test-renderer @types/jest
```

`jest.config.js` (already created):

```js
// jest.config.js — preset 'jest-expo' + jest.setup.js mocks native modules
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testMatch: ['**/__tests__/**/*.test.ts', '**/__tests__/**/*.test.tsx'],
}
```

`jest.setup.js` mocks `expo-secure-store`, `expo-camera`, `expo-location`, `expo-print`, `expo-sharing`, `expo-file-system`, and the `api` fetch layer so tests never hit the network.

### 4.2 Commands

```bash
npm test              # jest
npx tsc --noEmit      # typecheck
npx expo lint         # lint
```

### 4.3 Unit tests — `src/lib/__tests__/`

| File | Covers |
|------|--------|
| `staff.test.ts` | `staffIdentifierMatch` (username/email/phone/last-10), `pickStaffMatch` priority (Manager→Supervisor→other), `staffZones` Postgres `{a,b}` literal parsing, `resolveStaffRoleLabel` incl. contact-person match |
| `api.test.ts` | `photoUrl()` — http passthrough, `/api/photo` prefixing with `API_BASE`, filename encoding, null handling |

### 4.4 Component tests

`src/components/__tests__/` and screen-level tests with RNTL:

- `AppModal` — safe-area bottom padding applied (footer-overlap regression test)
- Complaint card — photo thumbnail renders when `photos[]` present
- `AttendanceTab` — marked-today detection, self-mark vs manager edit gating, export buttons hidden for non-admin
- `ComplaintDetailModal` — status-flow buttons per current status, delete admin-only

### 4.5 E2E — Maestro

YAML flows in `.maestro/` run against a dev-client or the release APK:

```bash
maestro test .maestro/login-attendance.yaml
maestro test .maestro/complaint-lifecycle.yaml
maestro test .maestro/admin-crud.yaml
```

Flows cover: login (mobile+OTP), dashboard tabs, self attendance mark, complaint create/detail, admin staff CRUD, QR manager. Run manually or in CI on an emulator (GitHub `reactivecircus/android-emulator-runner` or nightly).

---

## 5. Environment matrix

| Env | Database | OTP | SMS/Email | Cloudinary | Purpose |
|-----|----------|-----|-----------|------------|---------|
| Local dev | dev DB or `bm360_test` | `OTP_DEV_ECHO=1` | mocked/logged | unset (DB fallback) | daily work |
| CI | Postgres service container (`PG*` vars) | dev echo | mocked | unset | every push |
| Staging (optional) | separate Render DB | real | sandbox keys | test preset | Playwright/Maestro |
| Production | prod DB | real | live keys | `bm360/` folder | never tested against |

**Never run tests against production.** `DATABASE_URL` for tests must point at `bm360_test` or a CI container.

---

## 6. Mocking external services

| Service | How it's mocked in tests |
|---------|--------------------------|
| Twilio SMS | `jest.mock('twilio')` / unset creds → `sendSms` returns false gracefully |
| Resend/SMTP email | `jest.mock('resend')`, `nodemailer` transport stub |
| Cloudinary | `CLOUDINARY_*` unset → `lib/media.ts` falls back to `media_files` table |
| GPS / camera (web) | Playwright fake media stream + geolocation permission |
| Camera / location (app) | `jest.setup.js` mocks `expo-camera`, `expo-location` |
| OTP delivery | `OTP_DEV_ECHO=1` returns code in API response for assertions |

---

## 7. CI (GitHub Actions)

`.github/workflows/test.yml` — runs on push/PR:

```yaml
name: test
on: [push, pull_request]
jobs:
  backend:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env: { POSTGRES_PASSWORD: test, POSTGRES_DB: bm360_test }
        ports: ['5432:5432']
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm ci
      - run: psql $DATABASE_URL -f db/migrations.sql && psql $DATABASE_URL -f db/seed-test.sql
      - run: npm test
      - run: npx tsc --noEmit
  app:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm ci
      - run: npm test
      - run: npx tsc --noEmit
```

E2E (Playwright + Maestro) runs nightly or on-demand — emulator jobs are slower and flakier.

---

## 8. Coverage targets

| Layer | Target | Notes |
|-------|--------|-------|
| `lib/` units | ≥ 80% | cheap, high value |
| API routes | all guarded routes return 401; critical flows covered | ~15 routes |
| Components | critical modals only | don't chase % |
| E2E | 5–8 golden paths | login, attendance, complaint lifecycle, zones, QR |

Add coverage reporting later: `jest --coverage` (needs `jest --coverage`) and `jest --coverage`.

---

## 9. Adding a new test — checklist

1. **Pure function?** → `lib/__tests__/*.test.ts` (backend) or `src/lib/__tests__/*.test.ts` (app). No mocks needed.
2. **DB-backed logic?** → mock `@/lib/db` with `jest.mock`, or write an API test in `tests/api/` against `bm360_test`.
3. **Touches Twilio/Resend/Cloudinary?** → mock at module boundary; never send real messages in tests.
4. **UI flow?** → component test first; promote to Playwright/Maestro only if it's a golden path.
5. Run `npm test` + `npx tsc --noEmit` before committing.
