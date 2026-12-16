// Provisions the bm360_test database: creates it (if missing) and applies
// schema + migrations + test seed. Idempotent — safe to re-run.
//
// Usage:
//   node --env-file=../360/.env scripts/setup-test-db.mjs        # uses PG* env
//   PGHOST=... PGUSER=... PGPASSWORD=... node scripts/setup-test-db.mjs
//
// The script connects to the 'postgres' maintenance DB to CREATE DATABASE,
// then applies SQL files to bm360_test. Reads PGHOST/PGPORT/PGUSER/PGPASSWORD
// from the environment; PGDATABASE is ignored (always bm360_test).

import { Client } from 'pg'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const TEST_DB = 'bm360_test'

const base = {
  host: process.env.PGHOST || 'localhost',
  port: Number(process.env.PGPORT || 5432),
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || 'postgres',
}

const admin = new Client({ ...base, database: 'postgres' })
await admin.connect()
try {
  await admin.query(`CREATE DATABASE ${TEST_DB}`)
  console.log(`Created database ${TEST_DB}`)
} catch (e) {
  if (/already exists/i.test(e.message)) console.log(`Database ${TEST_DB} already exists`)
  else throw e
}
await admin.end()

const db = new Client({ ...base, database: TEST_DB })
await db.connect()
for (const f of ['db/schema.sql', 'db/migrations.sql', 'db/seed-test.sql']) {
  const sql = fs.readFileSync(path.join(root, f), 'utf8')
  await db.query(sql)
  console.log(`Applied ${f}`)
}
await db.end()
console.log('bm360_test ready')
