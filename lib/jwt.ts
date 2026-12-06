import jwt from 'jsonwebtoken'

const SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET || 'bm360-dev-secret-change-me'
const TTL_SEC = 8 * 60 * 60 // 8 hours

export interface JwtPayload {
  uid: string
  role: string
  type: 'admin' | 'itpo' | 'agency' | 'citizen'
  iat?: number
  exp?: number
}

export function signJwt(payload: Omit<JwtPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, SECRET, { expiresIn: `${TTL_SEC}s` })
}

export function verifyJwt(token: string): { uid: string; role: string; type: string; exp?: number } | null {
  try {
    return jwt.verify(token, SECRET) as JwtPayload
  } catch {
    return null
  }
}
