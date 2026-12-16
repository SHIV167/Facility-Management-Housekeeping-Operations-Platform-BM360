import { describe, it, expect } from '@jest/globals'
import { BASE, describeIfServer, authHeaders, agentToken } from './helpers'

const j = (body: any) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

// Zones CRUD: create, rename cascade, delete guard.
describeIfServer('Zones — CRUD, rename cascade, delete guard', () => {
  const token = agentToken({ uid: 'test_admin', role: 'Admin', type: 'admin' })
  const H = { headers: authHeaders(token) }
  let tempZoneId = 0

  it('creates a new zone', async () => {
    const res2 = await fetch(`${BASE}/api/zones`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ name: 'TEST Temp Zone', area: '500', manager: 'Test Manager', status: 'Active' }),
    })
    const d = await res2.json()
    expect(res2.status).toBe(200)
    expect(d.ok).toBe(true)
    tempZoneId = d.zone.id
    expect(tempZoneId).toBeGreaterThan(0)
  })

  it('rename cascades to staff zones', async () => {
    // Toggle TEST Zone Gamma ↔ Renamed so the test is re-runnable on the same DB
    const list = await fetch(`${BASE}/api/zones`, H)
    const ld = await list.json()
    const gamma = (ld.zones || []).find((z: any) => z.name === 'TEST Zone Gamma' || z.name === 'TEST Zone Gamma Renamed')
    expect(gamma).toBeTruthy()
    const target = gamma.name === 'TEST Zone Gamma' ? 'TEST Zone Gamma Renamed' : 'TEST Zone Gamma'
    const other = gamma.name === 'TEST Zone Gamma' ? 'TEST Zone Gamma' : 'TEST Zone Gamma Renamed'

    const res = await fetch(`${BASE}/api/zones`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify({ id: gamma.id, name: target, area: gamma.area, manager: gamma.manager, status: gamma.status }),
    })
    const d = await res.json()
    expect(res.status).toBe(200)
    expect(d.zone.name).toBe(target)

    // staff zones should now contain the new name (cascade)
    const staffRes = await fetch(`${BASE}/api/staff`, H)
    const sd = await staffRes.json()
    const field = (sd.staff || []).find((s: any) => s.username === 'test_field1')
    const zones = Array.isArray(field?.zones) ? field.zones : []
    expect(zones).toContain(target)
    expect(zones).not.toContain(other)
  })

  it('delete is blocked (409) while zone is in use', async () => {
    const list = await fetch(`${BASE}/api/zones`, H)
    const ld = await list.json()
    const alpha = (ld.zones || []).find((z: any) => z.name === 'TEST Zone Alpha')
    expect(alpha).toBeTruthy()

    const res = await fetch(`${BASE}/api/zones`, {
      method: 'DELETE',
      headers: authHeaders(token),
      body: JSON.stringify({ id: alpha.id }),
    })
    expect(res.status).toBe(409)
    const d = await res.json()
    expect(d.ok).toBe(false)
    expect(d.error).toMatch(/still assigned|Cannot delete/i)
  })

  it('delete succeeds for an unused zone', async () => {
    expect(tempZoneId).toBeGreaterThan(0)
    const res = await fetch(`${BASE}/api/zones`, {
      method: 'DELETE',
      headers: authHeaders(token),
      body: JSON.stringify({ id: tempZoneId }),
    })
    const d = await res.json()
    expect(res.status).toBe(200)
    expect(d.ok).toBe(true)
  })

  it('inactive zones are excluded via ?status=Active filter', async () => {
    const res = await fetch(`${BASE}/api/zones?status=Active`, H)
    const d = await res.json()
    const names = (d.zones || []).map((z: any) => z.name)
    expect(names).toContain('TEST Zone Alpha')
    expect(names).not.toContain('TEST Zone Beta') // seeded Inactive
  })
})
