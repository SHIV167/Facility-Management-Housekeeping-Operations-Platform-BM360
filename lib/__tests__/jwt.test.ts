import { describe, it, expect } from '@jest/globals'
import jwt from 'jsonwebtoken'
import { signJwt, verifyJwt } from '../jwt'

describe('jwt', () => {
  it('signs and verifies a token round-trip', () => {
    const token = signJwt({ uid: 'user1', role: 'Admin', type: 'admin', staffId: 7 })
    const payload = verifyJwt(token)
    expect(payload).not.toBeNull()
    expect(payload!.uid).toBe('user1')
    expect(payload!.role).toBe('Admin')
    expect(payload!.type).toBe('admin')
    expect(payload!.staffId).toBe(7)
    expect(payload!.exp).toBeGreaterThan(payload!.iat!)
  })

  it('returns null for a tampered token', () => {
    const token = signJwt({ uid: 'user1', role: 'Admin', type: 'admin' })
    const tampered = token.slice(0, -5) + 'XXXXX'
    expect(verifyJwt(tampered)).toBeNull()
  })

  it('returns null for a token signed with a different secret', () => {
    const foreign = jwt.sign({ uid: 'x', role: 'Admin', type: 'admin' }, 'other-secret')
    expect(verifyJwt(foreign)).toBeNull()
  })

  it('returns null for an expired token', () => {
    const expired = jwt.sign(
      { uid: 'x', role: 'Admin', type: 'admin' },
      process.env.JWT_SECRET || 'test-secret',
      { expiresIn: '-1s' }
    )
    expect(verifyJwt(expired)).toBeNull()
  })

  it('returns null for garbage input', () => {
    expect(verifyJwt('not.a.jwt')).toBeNull()
    expect(verifyJwt('')).toBeNull()
  })
})
