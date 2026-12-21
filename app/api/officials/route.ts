import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { query, queryOne } from '@/lib/db'
import { getSession, unauthorized } from '@/lib/auth'

const COLS = 'id, name, username, employee_id, designation, phone, email, zones, status, created_at, updated_at'

// A zone may be tagged to only ONE active ITPO official. "All Zones"
// counts as every zone, so it conflicts with any other assignment.
const normZoneList = (z: any): string[] =>
  (Array.isArray(z) ? z : String(z || '').split(','))
    .map((s: string) => String(s).trim().toLowerCase())
    .filter(Boolean)

const zonesOverlap = (a: string[], b: string[]): string | null => {
  if (!a.length || !b.length) return null
  const aAll = a.some((z) => z.includes('all zone') || z === 'all')
  const bAll = b.some((z) => z.includes('all zone') || z === 'all')
  if (aAll || bAll) return aAll ? b[0] : a[0]
  return a.find((z) => b.includes(z)) || null
}

async function zoneConflict(zones: any, excludeId?: number) {
  const mine = normZoneList(zones)
  if (!mine.length) return null
  const rows = await query<{ id: number; name: string; zones: any; status: string }>(
    `SELECT id, name, zones, status FROM itpo_officials WHERE status='Active'${excludeId ? ' AND id<>$1' : ''}`,
    excludeId ? [excludeId] : []
  )
  for (const o of rows) {
    const hit = zonesOverlap(mine, normZoneList(o.zones))
    if (hit) return `Zone "${hit}" is already assigned to ITPO Official "${o.name}". Each zone can be mapped to only one official.`
  }
  return null
}

export async function GET(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  const id = new URL(req.url).searchParams.get('id')
  if (id) {
    const row = await queryOne(`SELECT ${COLS} FROM itpo_officials WHERE id=$1`, [id])
    return NextResponse.json({ ok: true, official: row })
  }
  const rows = await query(`SELECT ${COLS} FROM itpo_officials ORDER BY id`)
  return NextResponse.json({ ok: true, officials: rows })
}

export async function POST(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  const b = await req.json()
  const conflict = await zoneConflict(b.zones)
  if (conflict) return NextResponse.json({ ok: false, error: conflict }, { status: 409 })
  const hash = b.password ? await bcrypt.hash(String(b.password), 10) : null
  const rows = await query(
    `INSERT INTO itpo_officials (name, username, employee_id, designation, phone, email, zones, status, password_hash)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING ${COLS}`,
    [b.name, b.username || '', b.employeeId || b.employee_id || '', b.designation || '', b.phone || '', b.email || '', b.zones || [], b.status || 'Active', hash]
  )
  return NextResponse.json({ ok: true, official: rows[0] })
}

export async function PATCH(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  const b = await req.json()
  // Only re-validate zone ownership when the zone set actually changes,
  // so status toggles on legacy overlapping data don't get blocked.
  const current = await queryOne<{ zones: any }>('SELECT zones FROM itpo_officials WHERE id=$1', [b.id]).catch(() => null)
  const zonesChanged = !current || JSON.stringify(normZoneList(current.zones).sort()) !== JSON.stringify(normZoneList(b.zones).sort())
  if (zonesChanged) {
    const conflict = await zoneConflict(b.zones, b.id)
    if (conflict) return NextResponse.json({ ok: false, error: conflict }, { status: 409 })
  }
  if (b.password) {
    const hash = await bcrypt.hash(String(b.password), 10)
    const rows = await query(
      `UPDATE itpo_officials SET name=$2, username=$3, employee_id=$4, designation=$5, phone=$6, email=$7, zones=$8, status=$9, password_hash=$10, updated_at=now() WHERE id=$1 RETURNING ${COLS}`,
      [b.id, b.name, b.username || '', b.employeeId || b.employee_id || '', b.designation || '', b.phone || '', b.email || '', b.zones || [], b.status || 'Active', hash]
    )
    return NextResponse.json({ ok: true, official: rows[0] })
  }
  const rows = await query(
    `UPDATE itpo_officials SET name=$2, username=$3, employee_id=$4, designation=$5, phone=$6, email=$7, zones=$8, status=$9, updated_at=now() WHERE id=$1 RETURNING ${COLS}`,
    [b.id, b.name, b.username || '', b.employeeId || b.employee_id || '', b.designation || '', b.phone || '', b.email || '', b.zones || [], b.status || 'Active']
  )
  return NextResponse.json({ ok: true, official: rows[0] })
}

export async function DELETE(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  const { id } = await req.json()
  await query('DELETE FROM itpo_officials WHERE id=$1', [id])
  return NextResponse.json({ ok: true })
}
