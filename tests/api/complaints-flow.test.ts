import { describe, it, expect } from '@jest/globals'
import { BASE, describeIfServer, authHeaders, agentToken } from './helpers'

const j = (body: any) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

// "Task management" equivalent for BM360: complaint lifecycle CRUD.
describeIfServer('Complaints — lifecycle (create → update → close → delete)', () => {
  let complaintId = 0
  let publicId = ''
  let token = ''

  it('agency staff can create a complaint (auto-assigns agency by zone)', async () => {
    token = agentToken({ uid: 'test_field1', role: 'Field Staff' })
    const res = await fetch(`${BASE}/api/complaints`, j({
      title: 'API lifecycle test complaint',
      description: 'Created by automated test',
      zone: 'TEST Zone Alpha',
      subArea: 'Test Block',
      service: 'Housekeeping',
      priority: 'MEDIUM',
      source: 'agency',
      name: 'TEST Field One',
      mobile: '9000000303',
    }))
    const d = await res.json()
    expect(res.status).toBe(200)
    expect(d.ok).toBe(true)
    publicId = d.id
    complaintId = d.complaint?.id
    expect(publicId).toMatch(/^CMP-/)
    expect(complaintId).toBeGreaterThan(0)
    // zone 'TEST Zone Alpha' is covered by TEST Agency Alpha → auto-assigned
    expect(d.complaint?.agency_name).toBe('TEST Agency Alpha')
  })

  it('appears in the authenticated complaints list', async () => {
    const res = await fetch(`${BASE}/api/complaints?status=PENDING`, { headers: authHeaders(token) })
    expect(res.status).toBe(200)
    const d = await res.json()
    const found = (d.complaints || d.rows || []).find((c: any) => c.public_id === publicId || c.id === complaintId)
    expect(found).toBeTruthy()
  })

  it('status update: PENDING → IN_PROGRESS → COMPLETED', async () => {
    const patch = (status: string) => fetch(`${BASE}/api/complaints`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify({ id: complaintId, status, actor: 'TEST Field One', role: 'Agency' }),
    })

    let res = await patch('IN_PROGRESS')
    expect(res.status).toBe(200)
    let d = await res.json()
    expect(d.complaint?.status).toBe('IN_PROGRESS')

    res = await patch('COMPLETED')
    expect(res.status).toBe(200)
    d = await res.json()
    expect(d.complaint?.status).toBe('COMPLETED')
    expect(d.complaint?.resolved_at).toBeTruthy()
  })

  it('priority/agency partial update works', async () => {
    const res = await fetch(`${BASE}/api/complaints`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify({ id: complaintId, priority: 'HIGH' }),
    })
    expect(res.status).toBe(200)
    const d = await res.json()
    expect(d.ok).toBe(true)
  })

  it('delete removes the complaint', async () => {
    const res = await fetch(`${BASE}/api/complaints`, {
      method: 'DELETE',
      headers: authHeaders(token),
      body: JSON.stringify({ id: complaintId }),
    })
    expect(res.status).toBe(200)

    const list = await fetch(`${BASE}/api/complaints`, { headers: authHeaders(token) })
    const d = await list.json()
    const stillThere = (d.complaints || d.rows || []).some((c: any) => c.id === complaintId || c.public_id === publicId)
    expect(stillThere).toBe(false)
  })
})
