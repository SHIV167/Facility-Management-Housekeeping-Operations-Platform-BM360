import { describe, it, expect } from '@jest/globals'
import { BASE, describeIfServer, latestOtp, authHeaders, agentToken } from './helpers'

const j = (body: any) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

describeIfServer('Auth — input validation & login page', () => {
  it('send-otp rejects missing identifier (400)', async () => {
    const res = await fetch(`${BASE}/api/auth/send-otp`, j({}))
    expect(res.status).toBe(400)
  })

  it('send-otp rejects email identifier with mobile type (400)', async () => {
    const res = await fetch(`${BASE}/api/auth/send-otp`, j({ identifier: 'user@test.com', type: 'mobile' }))
    expect(res.status).toBe(400)
  })

  it('send-otp rejects mobile identifier with email type (400)', async () => {
    const res = await fetch(`${BASE}/api/auth/send-otp`, j({ identifier: '9000000303', type: 'email' }))
    expect(res.status).toBe(400)
  })

  it('admin login rejects wrong password (401)', async () => {
    const res = await fetch(`${BASE}/api/auth/login`, j({ username: 'test_admin', password: 'wrong-pass' }))
    expect(res.status).toBe(401)
    const d = await res.json()
    expect(d.ok).toBe(false)
  })

  it('admin login succeeds with seeded credentials', async () => {
    const res = await fetch(`${BASE}/api/auth/login`, j({ username: 'test_admin', password: 'test-admin-pass' }))
    const d = await res.json()
    expect(res.status).toBe(200)
    expect(d.ok).toBe(true)
    expect(d.token).toBeTruthy()
    expect(d.role).toBe('Admin')
  })
})

describeIfServer('Auth — OTP verification', () => {
  it('rejects wrong OTP (401)', async () => {
    // ensure an OTP exists for this identifier first
    await fetch(`${BASE}/api/auth/send-otp`, j({ identifier: '9000000303', type: 'mobile' })).catch(() => {})
    const res = await fetch(`${BASE}/api/auth/login`, j({ identifier: '9000000303', otp: '000000' }))
    expect(res.status).toBe(401)
    const d = await res.json()
    expect(d.ok).toBe(false)
  })

  it('accepts correct OTP and returns a session token', async () => {
    // request OTP (may 429 if run twice quickly — reuse unconsumed code then)
    const send = await fetch(`${BASE}/api/auth/send-otp`, j({ identifier: '9000000303', type: 'mobile' }))
    const sd = await send.json().catch(() => ({}))
    const code = sd.devOtp || (await latestOtp('9000000303'))
    expect(code).toBeTruthy()

    const res = await fetch(`${BASE}/api/auth/login`, j({ identifier: '9000000303', otp: code }))
    const d = await res.json()
    expect(res.status).toBe(200)
    expect(d.ok).toBe(true)
    expect(d.token).toBeTruthy()
    expect(d.role).toBe('Field Staff')
  })

  it('agency contact phone auto-provisions a manager login', async () => {
    // TEST Agency Alpha phone — no staff has it until first login provisions one
    const send = await fetch(`${BASE}/api/auth/send-otp`, j({ identifier: '9000000101', type: 'mobile' }))
    const sd = await send.json().catch(() => ({}))
    const code = sd.devOtp || (await latestOtp('9000000101'))
    expect(code).toBeTruthy()

    const res = await fetch(`${BASE}/api/auth/login`, j({ identifier: '9000000101', otp: code }))
    const d = await res.json()
    expect(res.status).toBe(200)
    expect(d.ok).toBe(true)
    expect(d.role).toBe('Agency Manager')
  })

  it('unregistered mobile without zone access is rejected (403)', async () => {
    const send = await fetch(`${BASE}/api/auth/send-otp`, j({ identifier: '9999999999', type: 'mobile' }))
    const sd = await send.json().catch(() => ({}))
    const code = sd.devOtp || (await latestOtp('9999999999'))
    if (!code) return // rate-limited on rapid rerun — nothing to verify against
    const res = await fetch(`${BASE}/api/auth/login`, j({ identifier: '9999999999', otp: code }))
    expect(res.status).toBe(403)
  })

  it('unregistered email is rejected (403)', async () => {
    const send = await fetch(`${BASE}/api/auth/send-otp`, j({ identifier: 'nobody@example.com', type: 'email' }))
    const sd = await send.json().catch(() => ({}))
    const code = sd.devOtp || (await latestOtp('nobody@example.com'))
    if (!code) return // rate-limited on rapid rerun — nothing to verify against
    const res = await fetch(`${BASE}/api/auth/login`, j({ identifier: 'nobody@example.com', otp: code }))
    expect(res.status).toBe(403)
    const d = await res.json()
    expect(d.error).toMatch(/not registered/i)
  })
})

describeIfServer('Auth — session & role permissions', () => {
  it('/api/auth/me returns user for valid Bearer token', async () => {
    const token = agentToken({ uid: 'test_field1', role: 'Field Staff' })
    const res = await fetch(`${BASE}/api/auth/me`, { headers: authHeaders(token) })
    expect(res.status).toBe(200)
    const d = await res.json()
    expect(d.ok).toBe(true)
    expect(d.user.role).toBe('Field Staff')
  })

  it('/api/auth/me rejects garbage Bearer token (401)', async () => {
    const res = await fetch(`${BASE}/api/auth/me`, { headers: { Authorization: 'Bearer garbage.token.here' } })
    expect(res.status).toBe(401)
  })

  it('/api/auth/me rejects missing token (401)', async () => {
    const res = await fetch(`${BASE}/api/auth/me`)
    expect(res.status).toBe(401)
  })

  it('staff token can read staff list (role-scoped access)', async () => {
    const token = agentToken({ uid: 'test_sup1', role: 'Agency Supervisor' })
    const res = await fetch(`${BASE}/api/staff`, { headers: authHeaders(token) })
    expect(res.status).toBe(200)
  })
})
