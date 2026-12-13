import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { getSession, unauthorized } from '@/lib/auth'

let ensured = false
async function ensureColumns() {
  if (ensured) return
  ensured = true
  await query(`ALTER TABLE qr_codes ADD COLUMN IF NOT EXISTS agency_id INT, ADD COLUMN IF NOT EXISTS agency_name TEXT DEFAULT ''`).catch(() => {})
}

export async function GET() {
  if (!(await getSession())) return unauthorized()
  await ensureColumns()
  const rows = await query('SELECT * FROM qr_codes ORDER BY id')
  return NextResponse.json({ ok: true, codes: rows })
}

export async function POST(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  await ensureColumns()
  const b = await req.json()
  const agencyId = b.agencyId ?? b.agency_id ?? null
  const agencyName = b.agencyName ?? b.agency_name ?? ''
  if (b.id) {
    const rows = await query(
      `UPDATE qr_codes SET title=$2, type=$3, zone=$4, url=$5, agency_id=$6, agency_name=$7, fg_color=$8, bg_color=$9, size=$10, status=$11, updated_at=now() WHERE id=$1 RETURNING *`,
      [b.id, b.title, b.type || 'complaint', b.zone || null, b.url || null, agencyId, agencyName, b.fgColor || b.fg_color || '#0b3c4a', b.bgColor || b.bg_color || '#ffffff', b.size || 220, b.status || 'Active']
    )
    return NextResponse.json({ ok: true, code: rows[0] })
  }
  const rows = await query(
    `INSERT INTO qr_codes (title, type, zone, url, agency_id, agency_name, fg_color, bg_color, size, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [b.title, b.type || 'complaint', b.zone || null, b.url || null, agencyId, agencyName, b.fgColor || b.fg_color || '#0b3c4a', b.bgColor || b.bg_color || '#ffffff', b.size || 220, b.status || 'Active']
  )
  return NextResponse.json({ ok: true, code: rows[0] })
}

export async function DELETE(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  const { id } = await req.json()
  await query('DELETE FROM qr_codes WHERE id=$1', [Number(id)])
  return NextResponse.json({ ok: true })
}
