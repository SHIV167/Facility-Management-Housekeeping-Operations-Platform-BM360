-- Run this to ensure attendance table has all required columns
-- Connect to your database and run: psql "$DATABASE_URL" -f run-migrations.sql

ALTER TABLE attendance ADD COLUMN IF NOT EXISTS mobile TEXT DEFAULT '';
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS agency TEXT DEFAULT '';
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS accuracy TEXT DEFAULT '';
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS remarks TEXT DEFAULT '';
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS marked_by TEXT DEFAULT '';

-- Run full migrations if needed
-- \i db/migrations.sql
