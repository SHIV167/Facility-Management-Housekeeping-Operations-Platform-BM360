import { describe, it, expect } from '@jest/globals'
import { BASE, describeIfServer, authHeaders, agentToken, TEST_PNG } from './helpers'

const j = (body: any) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

// File uploads: complaint evidence photos + attendance photo.
describeIfServer('Uploads — image storage & retrieval', () => {
  it('complaint created with photo data-URL stores a retrievable image', async () => {
    const res = await fetch(`${BASE}/api/complaints`, j({
      title: 'API upload test',
      description: 'photo upload test',
      zone: 'TEST Zone Gamma',
      service: 'General',
      source: 'citizen',
      name: 'TEST Upload',
      mobile: '9000000777',
      photos: [TEST_PNG],
    }))
    const d = await res.json()
    expect(res.status).toBe(200)
    expect(d.ok).toBe(true)

    const photos: string[] = d.complaint?.photos || []
    expect(photos.length).toBeGreaterThan(0)
    const first = String(photos[0])
    // local fallback stores /api/photo?file=..., Cloudinary stores https URL
    expect(first.startsWith('/api/photo') || first.startsWith('http')).toBe(true)

    if (first.startsWith('/api/photo')) {
      const img = await fetch(`${BASE}${first}`)
      expect(img.status).toBe(200)
      expect(img.headers.get('content-type') || '').toContain('image')
    }

    // cleanup
    const token = agentToken({ uid: 'test_admin', role: 'Admin', type: 'admin' })
    await fetch(`${BASE}/api/complaints`, {
      method: 'DELETE',
      headers: authHeaders(token),
      body: JSON.stringify({ id: d.complaint.id }),
    })
  })

  it('attendance POST validates required fields (400)', async () => {
    const token = agentToken({ uid: 'test_field1', role: 'Field Staff' })
    const res = await fetch(`${BASE}/api/attendance`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ zone: 'TEST Zone Alpha' }),
    })
    expect(res.status).toBe(400)
  })

  it('attendance POST saves record with photo (200)', async () => {
    const token = agentToken({ uid: 'test_field1', role: 'Field Staff' })
    const res = await fetch(`${BASE}/api/attendance`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        staffId: 1,
        staffName: 'TEST Field One',
        zone: 'TEST Zone Alpha',
        timestamp: new Date().toISOString(),
        gps: '28.6123,77.2295',
        photo: TEST_PNG,
        mobile: '9000000303',
        agency: 'TEST Agency Alpha',
        accuracy: '5',
        remarks: 'API test mark',
      }),
    })
    const d = await res.json().catch(() => ({}))
    expect(res.status).toBe(200)
    expect(d.success).toBe(true)
  })

  it('attendance GET format=json returns the marked record', async () => {
    const token = agentToken({ uid: 'test_field1', role: 'Field Staff' })
    const res = await fetch(`${BASE}/api/attendance?format=json`, { headers: authHeaders(token) })
    expect(res.status).toBe(200)
    const d = await res.json()
    const rows = d.records || d.attendance || d.rows || []
    const found = rows.some((r: any) => String(r.staff_name || r.staffName || '') === 'TEST Field One' || String(r.remarks || '') === 'API test mark')
    expect(found).toBe(true)
  })
})
