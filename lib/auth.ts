import crypto from 'crypto'
import { cookies, headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { queryOne } from '@/lib/db'
import { signJwt, verifyJwt } from './jwt'

const COOKIE = 'bm360_jwt'
const TTL_SEC = 8 * 60 * 60 // 8 hours

export function createSessionToken(userId: string, role: string, type: 'admin' | 'itpo' | 'agency' | 'citizen' = 'citizen', staffId?: number) {
  return signJwt({ uid: userId, role, type, ...(staffId != null ? { staffId } : {}) })
}

export function verifySessionToken(token: string): { uid: string; role: string; type: string; staffId?: number } | null {
  return verifyJwt(token)
}

// Accepts either an httpOnly session cookie (web) or an
// `Authorization: Bearer <jwt>` header (mobile app).
export async function getSession() {
  let s: ReturnType<typeof verifySessionToken> = null
  const h = await headers()
  const auth = h.get('authorization') || ''
  if (auth.startsWith('Bearer ')) {
    s = verifySessionToken(auth.slice(7).trim())
  }
  if (!s) {
    const store = await cookies()
    const token = store.get(COOKIE)?.value
    if (!token) return null
    s = verifySessionToken(token)
  }
  if (!s) return null
  const admin = await queryOne('SELECT username, role FROM admins WHERE username=$1', [s.uid]).catch(() => null)
  return { uid: s.uid, role: s.role, type: s.type, staffId: s.staffId, name: admin?.username || s.uid }
}

export function unauthorized() {
  return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
}

export async function setSessionCookie(token: string) {
  const store = await cookies()
  store.set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: TTL_SEC })
}

export async function clearSessionCookie() {
  const store = await cookies()
  store.delete(COOKIE)
}
