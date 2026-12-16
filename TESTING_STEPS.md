# BM360 — Step-by-Step Testing Guide

Exact commands to run every test in this project. Works on Windows (PowerShell/Git Bash) and Linux/macOS.

---

## Part 1 — Backend unit tests (web)

**Location:** `E:\bm360-backend`

```bash
cd E:\bm360-backend
npm ci          # first time only — installs jest + babel
npm test        # runs all unit tests
```

Expected output:

```
Test Suites: 1 skipped, 7 passed, 7 of 8 total
Tests:       7 skipped, 43 passed, 50 total
```

The 7 skipped tests are the API smoke tests — they need a running server (Part 2).

Watch mode while developing:

```bash
npm run test:watch
```

Typecheck (always run before committing):

```bash
npx tsc --noEmit
```

---

## Part 2 — Backend API integration tests

These test the real Next.js API routes against a **real test database** — never production.

### Step 1 — Create the test database

On your Render Postgres (dashboard → your DB → Connect → external psql string), or any local Postgres:

```sql
CREATE DATABASE bm360_test;
```

### Step 2 — Apply schema and seed

```bash
cd E:\bm360-backend
psql "postgres://USER:PASSWORD@HOST:PORT/bm360_test" -f db/schema.sql
psql "postgres://USER:PASSWORD@HOST:PORT/bm360_test" -f db/migrations.sql
psql "postgres://USER:PASSWORD@HOST:PORT/bm360_test" -f db/seed-test.sql
```

For Render, use the **external** connection string from the dashboard.

### Step 3 — Create `.env.test`

```bash
cd E:\bm360-backend
copy .env.example .env.test    # Windows  (macOS/Linux: cp .env.example .env.test)
```

Edit `.env.test` — set the PG* vars to point at `bm360_test`:

```
PGHOST=<your-db-host>
PGPORT=5432
PGUSER=<your-db-user>
PGPASSWORD=<your-db-password>
PGDATABASE=bm360_test

JWT_SECRET=test-secret
OTP_DEV_ECHO=1
TWILIO_ACCOUNT_SID=test
TWILIO_AUTH_TOKEN=test
TWILIO_PHONE_NUMBER=+10000000000
RESEND_API_KEY=re_test
NEXT_PUBLIC_SITE_URL=http://localhost:3100

# Leave CLOUDINARY_* EMPTY — tests use the DB fallback path
CLOUDINARY_ENABLED=false
```

### Step 4 — Start the server against the test DB

Git Bash:

```bash
set -a; source .env.test; set +a
npx next dev -p 3100
```

PowerShell:

```powershell
Get-Content .env.test | ForEach-Object { if ($_ -match '^\s*([^#=]+)=(.*)$') { [Environment]::SetEnvironmentVariable($matches[1].Trim(), $matches[2].Trim(), 'Process') } }
npx next dev -p 3100
```

Leave it running. Verify: open `http://localhost:3100/api/zones` — should return `{"ok":true,"zones":[...]}`.

### Step 5 — Run the API tests

New terminal:

```bash
cd E:\bm360-backend
TEST_BASE_URL=http://localhost:3100 npm test -- tests/api --runInBand
```

Git Bash on Windows. PowerShell equivalent:

```powershell
$env:TEST_BASE_URL='http://localhost:3100'; npm test -- tests/api --runInBand
```

Expected: `Tests: 7 passed` — verifies auth guards return 401, zones are public, and the citizen complaint POST works end-to-end (writes a `CMP-xxxx` row into `bm360_test`).

### What the smoke tests check

| Test | Verifies |
|------|----------|
| `GET /api/zones` | Public access, returns zone list |
| `GET /api/complaints` | 401 without token |
| `GET /api/activity` | 401 without token |
| `POST /api/zones` | 401 without token |
| `GET /api/staff` | 401 without token |
| `GET /api/auth/me` | Rejects missing token |
| `POST /api/complaints` (citizen) | Full create flow works without auth |

---

## Part 3 — App unit tests (Expo)

**Location:** `E:\360`

```bash
cd E:\360
npm ci          # first time only
npm test        # runs all unit tests
```

Expected:

```
Test Suites: 2 passed, 2 total
Tests:       25 passed, 25 total
```

Typecheck:

```bash
npx tsc --noEmit
npx expo lint
```

What's covered: staff login matching (username/email/phone/last-10 digits), manager→supervisor→field priority, Postgres `{zone}` array parsing, role label resolution, `photoUrl()` resolution, `ApiError`.

Native modules (camera, GPS, secure-store, print, share) are auto-mocked in `jest.setup.js` — no device needed.

---

## Part 4 — Component tests (app, next step)

Component tests use `@testing-library/react-native` (already installed). Example pattern:

```ts
// src/components/__tests__/AppModal.test.tsx
import { render, screen } from '@testing-library/react-native'
import AppModal from '../ui'

it('applies bottom safe-area padding', () => {
  render(<AppModal visible onClose={() => {}}><></></AppModal>)
  // assert paddingBottom > 0
})
```

Run the same way: `npm test`.

---

## Part 5 — E2E tests

### Web — Playwright (setup when ready)

```bash
cd E:\bm360-backend
npm i -D @playwright/test
npx playwright install chromium
npx playwright test
```

Requires `.env.test` server running (Part 2, Step 4) on port 3100, or a staging deploy. Camera/GPS are faked via browser permissions — no real device needed.

### App — Maestro (setup when ready)

```bash
# Install Maestro: https://maestro.mobile.dev
maestro test .maestro/login-attendance.yaml
```

Runs against the APK (`E:\360\bm360-release.apk`) or a dev build on an emulator/device.

---

## Part 6 — CI (automatic on every push)

Both repos have `.github/workflows/test.yml` — they run automatically on push/PR to `main`:

- **Backend:** `tsc --noEmit` + `jest` (unit job); Postgres service + migrations + seed + `next build` + API smoke tests (api job)
- **App:** `tsc --noEmit` + `jest`

Check results: GitHub repo → **Actions** tab.

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `Cannot find module 'expo-modules-core'` | Already handled via `modulePaths` in `jest.config.js`. If it recurs: `npm i -D expo-modules-core@~58.2.1` |
| API tests all skip | `TEST_BASE_URL` not set, or server not running on that port |
| API tests return connection refused | Server not started, or wrong port — check Step 4 |
| `relation does not exist` in API tests | Ran `schema.sql`/`migrations.sql`/`seed-test.sql` against the wrong DB — verify `PGDATABASE=bm360_test` |
| Jest hangs on Windows | Close other node processes; jest 30 + jest-expo is stable but first run is slow (~5s) |
| tsc errors about `describe`/`expect` | Test files must `import { describe, it, expect } from '@jest/globals'` (already done in all test files) |

---

## Quick reference

```bash
# Backend
cd E:\bm360-backend && npm test && npx tsc --noEmit

# Backend API tests (needs test DB + server on :3100)
TEST_BASE_URL=http://localhost:3100 npm test -- tests/api --runInBand

# App
cd E:\360 && npm test && npx tsc --noEmit
```
