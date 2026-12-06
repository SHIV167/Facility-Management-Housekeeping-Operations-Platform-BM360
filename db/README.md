# Database — BM360 Bharat Mandapam Portal

PostgreSQL schema and migrations for the housekeeping management app.

## Files

| File | Purpose |
|---|---|
| `schema.sql` | Full schema + seed data. Use for a **fresh** database. |
| `migrations.sql` | Incremental changes for **existing** databases. Safe to re-run (`IF NOT EXISTS` throughout). |

## Setup a new database

Requires PostgreSQL **18.4+** (see "pg_attver" note below).

```bash
# Create the database
psql -h localhost -U postgres -c "CREATE DATABASE bm360;"

# Load schema + seed data
psql -h localhost -U postgres -d bm360 -f db/schema.sql

# Apply any pending migrations
psql -h localhost -U postgres -d bm360 -f db/migrations.sql
```

Connection settings live in `.env` (`DATABASE_URL` / `PG*` vars). On Render or another host, substitute the connection string:

```bash
psql "$DATABASE_URL" -f db/schema.sql
psql "$DATABASE_URL" -f db/migrations.sql
```

## Apply migrations to an existing database

`migrations.sql` is idempotent — every statement uses `IF NOT EXISTS` or safe `ALTER`s, so it is safe to run repeatedly:

```bash
psql "$DATABASE_URL" -f db/migrations.sql
```

It covers: `photos`/`updated_at` on complaints, password hashes for staff/officials/admins, `access_mobiles` on zones, extra attendance columns, the `media_files` table, staff profile columns, complaint `priority`/`sla_minutes`, and the `due_date` → `timestamptz` conversion.

## Restoring from a `pg_dump` backup

The bundled dumps (`SONI_HOUSEKEEPING_APP_DB.backup`, `SONI_HOUSEKEEPING_APP_DB.sql`) are **custom-format** dumps created by pg_dump **18.6+**, which emit `ALTER COLUMN ... SET (pg_attver=...)` statements.

- **pg_restore / server older than 18.5** will fail with `unrecognized parameter "pg_attver"` and restore nothing.

Fix — convert to plain SQL, strip `pg_attver` lines, and load with `psql`:

```bash
PGBIN="/e/Program Files/PostgreSQL/18/bin"   # adjust to your install

# 1. Convert custom dump to plain SQL
"$PGBIN/pg_restore.exe" --no-owner --no-privileges \
  -f /tmp/bm360_plain.sql SONI_HOUSEKEEPING_APP_DB.sql

# 2. Remove pg_attver lines (version-tracking metadata, safe to drop)
grep -v "pg_attver" /tmp/bm360_plain.sql > /tmp/bm360_clean.sql

# 3. Recreate the database and load
psql -h localhost -U postgres -c "DROP DATABASE bm360;" -c "CREATE DATABASE bm360;"
psql -h localhost -U postgres -d bm360 -f /tmp/bm360_clean.sql
```

Or simply upgrade the target server/client tools to **PostgreSQL 18.5+** and use `pg_restore` normally.

## Schema overview

```
zones ─────────────┐
agencies ──┬── staff ──┬── attendance
            │          └── reporting_supervisor_id (self-FK)
            └── complaints ──┬── complaint_updates
itpo_officials ──────────────┘
qr_codes, activity_log, sessions, media_files, admins  (standalone)
```

- `complaints.status`: `PENDING | IN_PROGRESS | COMPLETED | RESOLVED`
- `staff.status`: `Active | Pending | Inactive` · `staff.role`: `Supervisor | Field Staff`
- `complaints.priority`: `LOW | MEDIUM | HIGH` · `sla_minutes` drives SLA timers
