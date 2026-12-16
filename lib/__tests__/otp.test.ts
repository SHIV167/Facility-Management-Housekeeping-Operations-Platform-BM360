import { describe, it, expect, jest, beforeEach } from '@jest/globals'

jest.mock('../db', () => ({
  query: jest.fn(),
  queryOne: jest.fn(),
}))

import { query, queryOne } from '../db'
import { generateOtp, verifyOtp } from '../otp'

const mockQuery = query as jest.MockedFunction<typeof query>
const mockQueryOne = queryOne as jest.MockedFunction<typeof queryOne>

beforeEach(() => {
  mockQuery.mockReset().mockResolvedValue([])
  mockQueryOne.mockReset().mockResolvedValue(null)
})

describe('generateOtp', () => {
  it('generates a 6-digit code and stores it', async () => {
    const res = await generateOtp('Test@Example.com', 'email')
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.code).toMatch(/^\d{6}$/)
    }
    const insertCall = mockQuery.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO otp_codes'))
    expect(insertCall?.[1]?.[0]).toBe('test@example.com')
  })

  it('rejects resend within 60s cooldown', async () => {
    mockQueryOne.mockImplementation((sql: string) => {
      if (String(sql).includes('created_at FROM otp_codes')) {
        return Promise.resolve({ created_at: new Date().toISOString() } as any)
      }
      return Promise.resolve(null)
    })
    const res = await generateOtp('user@test.com', 'email')
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect((res as any).status).toBe(429)
      expect((res as any).error).toMatch(/wait/i)
    }
  })

  it('rejects after 5 OTPs per hour', async () => {
    mockQueryOne.mockImplementation((sql: string) => {
      if (String(sql).includes('created_at FROM otp_codes')) {
        return Promise.resolve({ created_at: new Date(Date.now() - 120_000).toISOString() } as any)
      }
      if (String(sql).includes('count(*)')) {
        return Promise.resolve({ c: 5 } as any)
      }
      return Promise.resolve(null)
    })
    const res = await generateOtp('user@test.com', 'email')
    expect(res.ok).toBe(false)
    if (!res.ok) expect((res as any).status).toBe(429)
  })
})

describe('verifyOtp', () => {
  const future = new Date(Date.now() + 60_000).toISOString()

  it('fails when no OTP exists', async () => {
    const res = await verifyOtp('nobody@test.com', '123456')
    expect(res.ok).toBe(false)
    expect((res as any).error).toMatch(/not found|expired/i)
  })

  it('fails on expired OTP and deletes it', async () => {
    mockQueryOne.mockResolvedValue({
      id: 1,
      code: '123456',
      expires_at: new Date(Date.now() - 1000).toISOString(),
      attempts: 0,
    } as any)
    const res = await verifyOtp('user@test.com', '123456')
    expect(res.ok).toBe(false)
    expect((res as any).error).toMatch(/expired/i)
    expect(mockQuery).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM otp_codes'), [1])
  })

  it('fails after 3 attempts', async () => {
    mockQueryOne.mockResolvedValue({ id: 2, code: '123456', expires_at: future, attempts: 3 } as any)
    const res = await verifyOtp('user@test.com', '123456')
    expect(res.ok).toBe(false)
    expect((res as any).error).toMatch(/too many/i)
  })

  it('wrong code increments attempts', async () => {
    mockQueryOne.mockResolvedValue({ id: 3, code: '123456', expires_at: future, attempts: 0 } as any)
    const res = await verifyOtp('user@test.com', '000000')
    expect(res.ok).toBe(false)
    expect((res as any).error).toMatch(/invalid/i)
    expect(mockQuery).toHaveBeenCalledWith(expect.stringContaining('attempts=attempts+1'), [3])
  })

  it('correct code consumes the OTP', async () => {
    mockQueryOne.mockResolvedValue({ id: 4, code: '123456', expires_at: future, attempts: 0 } as any)
    const res = await verifyOtp('user@test.com', '123456')
    expect(res.ok).toBe(true)
    expect(mockQuery).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM otp_codes'), [4])
  })
})
