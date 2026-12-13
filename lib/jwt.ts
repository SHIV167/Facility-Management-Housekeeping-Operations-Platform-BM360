import jwt from 'jsonwebtoken'

function getSecret(): string {
  const secret = process.env.JWT_SECRET || process.env.SESSION_SECRET
  if (secret) return secret
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET or SESSION_SECRET environment variable is required in production')
  }
  return 'bm360-dev-secret-change-me'
}
const TTL_SEC = 8 * 60 * 60 // 8 hours

export interface JwtPayload {
  uid: string
  role: string
  type: 'admin' | 'itpo' | 'agency' | 'citizen'
  staffId?: number
  iat?: number
  exp?: number
}

export function signJwt(payload: Omit<JwtPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, getSecret(), { expiresIn: `${TTL_SEC}s` })
}

export function verifyJwt(token: string): JwtPayload | null {
  try {
    return jwt.verify(token, getSecret()) as JwtPayload
  } catch {
    return null
  }
}
