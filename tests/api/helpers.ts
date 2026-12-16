import jwt from 'jsonwebtoken'
import { Client } from 'pg'
import { config } from 'dotenv'
import { describe } from '@jest/globals'

// Load .env.test for local runs (does NOT override vars already set, e.g. CI).
config({ path: '.env.test', quiet: true })

export const BASE = process.env.TEST_BASE_URL || ''
export const describeIfServer = (BASE ? describe : (describe as any).skip) as typeof describe

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret'

// Signs a JWT exactly like lib/auth.createSessionToken so API tests can
// authenticate as any role without going through the OTP flow.
export function agentToken(payload: { uid: string; role: string; type?: string; staffId?: number }) {
  return jwt.sign(
    { uid: payload.uid, role: payload.role, type: payload.type || 'agency', ...(payload.staffId != null ? { staffId: payload.staffId } : {}) },
    JWT_SECRET,
    { expiresIn: '1h' }
  )
}

export function authHeaders(token: string) {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
}

// Reads the latest unconsumed OTP straight from the test DB — works in both
// `next dev` (devOtp echo) and `next start` (production, no echo) modes.
export async function latestOtp(identifier: string): Promise<string | null> {
  const client = new Client({
    host: process.env.PGHOST || 'localhost',
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || 'postgres',
    database: process.env.PGDATABASE || 'bm360_test',
  })
  try {
    await client.connect()
    const r = await client.query(
      `SELECT code FROM otp_codes WHERE identifier=$1 AND NOT consumed ORDER BY id DESC LIMIT 1`,
      [identifier.toLowerCase().trim()]
    )
    return r.rows[0]?.code || null
  } catch {
    return null
  } finally {
    await client.end().catch(() => {})
  }
}

export const TEST_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
