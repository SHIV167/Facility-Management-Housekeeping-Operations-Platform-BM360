import crypto from 'crypto'
import { query, queryOne } from '@/lib/db'

const OTP_TTL_MS = 5 * 60 * 1000 // 5 minutes
const OTP_LENGTH = 6
const RESEND_COOLDOWN_MS = 60 * 1000 // 1 OTP per identifier per minute
const MAX_OTP_PER_HOUR = 5

const DDL = `CREATE TABLE IF NOT EXISTS otp_codes (
  id SERIAL PRIMARY KEY,
  identifier TEXT NOT NULL,
  type TEXT NOT NULL,
  code TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INT DEFAULT 0,
  consumed BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_otp_codes_identifier ON otp_codes(identifier)`

let ensured = false
async function ensure() {
  if (ensured) return
  await query(DDL).catch(() => {})
  ensured = true
}

export type GenerateResult =
  | { ok: true; code: string }
  | { ok: false; error: string; status: number }

// Generates a 6-digit OTP persisted in Postgres (survives restarts/redeploys)
// and enforces resend rate limits per identifier.
export async function generateOtp(identifier: string, type: 'mobile' | 'email'): Promise<GenerateResult> {
  await ensure()
  const id = identifier.toLowerCase().trim()

  const recent = await queryOne<{ created_at: string }>(
    `SELECT created_at FROM otp_codes WHERE identifier=$1 ORDER BY id DESC LIMIT 1`,
    [id]
  ).catch(() => null)
  if (recent?.created_at) {
    const waitMs = RESEND_COOLDOWN_MS - (Date.now() - new Date(recent.created_at).getTime())
    if (waitMs > 0) {
      return { ok: false, status: 429, error: `Please wait ${Math.ceil(waitMs / 1000)}s before requesting a new OTP` }
    }
  }

  const cnt = await queryOne<{ c: number }>(
    `SELECT count(*)::int AS c FROM otp_codes WHERE identifier=$1 AND created_at > now() - interval '1 hour'`,
    [id]
  ).catch(() => null)
  if (Number(cnt?.c || 0) >= MAX_OTP_PER_HOUR) {
    return { ok: false, status: 429, error: 'Too many OTP requests. Please try again later.' }
  }

  const code = Array.from({ length: OTP_LENGTH }, () => crypto.randomInt(0, 10)).join('')
  await query(
    `INSERT INTO otp_codes (identifier, type, code, expires_at) VALUES ($1,$2,$3,$4)`,
    [id, type, code, new Date(Date.now() + OTP_TTL_MS).toISOString()]
  )
  // opportunistic cleanup of old rows
  await query(`DELETE FROM otp_codes WHERE created_at < now() - interval '1 day'`).catch(() => {})
  return { ok: true, code }
}

export async function verifyOtp(identifier: string, code: string): Promise<{ ok: boolean; error?: string }> {
  await ensure()
  const id = identifier.toLowerCase().trim()
  const rec = await queryOne<{ id: number; code: string; expires_at: string; attempts: number }>(
    `SELECT id, code, expires_at, attempts FROM otp_codes WHERE identifier=$1 AND NOT consumed ORDER BY id DESC LIMIT 1`,
    [id]
  ).catch(() => null)
  if (!rec) return { ok: false, error: 'OTP not found or expired' }
  if (new Date(rec.expires_at).getTime() < Date.now()) {
    await query('DELETE FROM otp_codes WHERE id=$1', [rec.id]).catch(() => {})
    return { ok: false, error: 'OTP expired' }
  }
  if (rec.attempts >= 3) {
    await query('DELETE FROM otp_codes WHERE id=$1', [rec.id]).catch(() => {})
    return { ok: false, error: 'Too many attempts. Request a new OTP.' }
  }
  if (rec.code !== String(code).trim()) {
    await query('UPDATE otp_codes SET attempts=attempts+1 WHERE id=$1', [rec.id]).catch(() => {})
    return { ok: false, error: 'Invalid OTP' }
  }
  await query('DELETE FROM otp_codes WHERE id=$1', [rec.id]).catch(() => {})
  return { ok: true }
}
