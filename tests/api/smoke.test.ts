import { describe, it, expect } from '@jest/globals'

// API smoke tests — run against a seeded TEST database.
// Set TEST_BASE_URL (e.g. http://localhost:3100). Skipped when unset.
const BASE = process.env.TEST_BASE_URL || ''
const run = BASE ? describe : describe.skip

run('API smoke', () => {
  it('GET /api/zones is public and returns zones', async () => {
    const res = await fetch(`${BASE}/api/zones`)
    expect(res.status).toBe(200)
    const d = await res.json()
    expect(d.ok).toBe(true)
    expect(Array.isArray(d.zones)).toBe(true)
  })

  it('GET /api/complaints requires auth', async () => {
    const res = await fetch(`${BASE}/api/complaints`)
    expect(res.status).toBe(401)
  })

  it('GET /api/activity requires auth', async () => {
    const res = await fetch(`${BASE}/api/activity`)
    expect(res.status).toBe(401)
  })

  it('POST /api/zones requires auth', async () => {
    const res = await fetch(`${BASE}/api/zones`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'No Auth Zone' }),
    })
    expect(res.status).toBe(401)
  })

  it('GET /api/staff requires auth', async () => {
    const res = await fetch(`${BASE}/api/staff`)
    expect(res.status).toBe(401)
  })

  it('GET /api/auth/me rejects missing token', async () => {
    const res = await fetch(`${BASE}/api/auth/me`)
    expect([401, 403]).toContain(res.status)
  })

  it('POST /api/complaints citizen flow works without auth', async () => {
    const res = await fetch(`${BASE}/api/complaints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'TEST smoke complaint',
        description: 'Automated smoke test complaint',
        zone: 'TEST Zone Alpha',
        service: 'Housekeeping',
        priority: 'LOW',
        source: 'citizen',
        name: 'TEST Smoke',
        mobile: '9000000999',
        photos: [],
      }),
    })
    const d = await res.json().catch(() => ({}))
    expect(res.status).toBe(200)
    expect(d.ok).toBe(true)
    expect(d.id).toBeTruthy()
  })
})
