import crypto from 'crypto'
import { cookies } from 'next/headers'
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

export async function getSession() {
  const store = await cookies()
  const token = store.get(COOKIE)?.value
  if (!token) return null
  const s = verifySessionToken(token)
  if (!s) return null
  const admin = await queryOne('SELECT username, role FROM admins WHERE username=$1', [s.uid]).catch(() => null)
  return { uid: s.uid, role: s.role, type: s.type, staffId: s.staffId, name: admin?.username || s.uid }
}

export async function setSessionCookie(token: string) {
  const store = await cookies()
  store.set(COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: TTL_SEC })
}

export async function clearSessionCookie() {
  const store = await cookies()
  store.delete(COOKIE)
}
