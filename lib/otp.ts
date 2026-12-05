import crypto from 'crypto'

const OTP_TTL_MS = 5 * 60 * 1000 // 5 minutes
const OTP_LENGTH = 6

export interface OtpRecord {
  id: string
  identifier: string // mobile or email
  code: string
  type: 'mobile' | 'email'
  expiresAt: number
  attempts: number
}

const store = new Map<string, OtpRecord>()

export function generateOtp(identifier: string, type: 'mobile' | 'email'): string {
  const code = Array.from({ length: OTP_LENGTH }, () => Math.floor(Math.random() * 10)).join('')
  const id = crypto.randomBytes(16).toString('hex')
  const record: OtpRecord = {
    id,
    identifier: identifier.toLowerCase().trim(),
    code,
    type,
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
  }
  store.set(id, record)
  // Also index by identifier for quick lookup
  store.set(`${type}:${identifier}`, record)
  return code
}

export function verifyOtp(identifier: string, code: string): { ok: boolean; error?: string } {
  const key = `mobile:${identifier.toLowerCase().trim()}`
  const emailKey = `email:${identifier.toLowerCase().trim()}`
  const record = store.get(key) || store.get(emailKey)
  if (!record) return { ok: false, error: 'OTP not found or expired' }
  if (Date.now() > record.expiresAt) {
    store.delete(record.id)
    store.delete(`${record.type}:${record.identifier}`)
    return { ok: false, error: 'OTP expired' }
  }
  if (record.attempts >= 3) {
    store.delete(record.id)
    store.delete(`${record.type}:${record.identifier}`)
    return { ok: false, error: 'Too many attempts. Request a new OTP.' }
  }
  if (record.code !== code) {
    record.attempts++
    store.set(record.id, record)
    return { ok: false, error: 'Invalid OTP' }
  }
  // Valid - consume
  store.delete(record.id)
  store.delete(`${record.type}:${record.identifier}`)
  return { ok: true }
}

export function cleanupExpiredOtps() {
  const now = Date.now()
  for (const [k, v] of store.entries()) {
    if (v.expiresAt < now) store.delete(k)
  }
}

// Run cleanup every minute
if (typeof setInterval !== 'undefined') {
  setInterval(cleanupExpiredOtps, 60 * 1000)
}
