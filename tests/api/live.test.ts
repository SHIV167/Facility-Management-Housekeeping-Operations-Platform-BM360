import { describe, it, expect } from '@jest/globals'

// Live deployment smoke test — read-only checks against the production URL.
// Opt-in: set LIVE_BASE_URL (defaults to the Render deployment).
//   LIVE_BASE_URL=https://facility-management-housekeeping-d404.onrender.com npm test -- tests/api/live
const LIVE = process.env.LIVE_BASE_URL || ''
const live = LIVE ? describe : describe.skip

live('Live deployment smoke', () => {
  it('site loads (200)', async () => {
    const res = await fetch(LIVE, { redirect: 'follow' })
    expect(res.status).toBe(200)
  }, 30000)

  it('public zones API responds', async () => {
    const res = await fetch(`${LIVE}/api/zones`)
    expect(res.status).toBe(200)
    const d = await res.json()
    expect(d.ok).toBe(true)
    expect(Array.isArray(d.zones)).toBe(true)
  }, 30000)

  it('guarded routes still require auth in production', async () => {
    const res = await fetch(`${LIVE}/api/complaints`)
    expect(res.status).toBe(401)
  }, 30000)

  it('send-otp validates input without side effects', async () => {
    const res = await fetch(`${LIVE}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    expect(res.status).toBe(400)
  }, 30000)
})
