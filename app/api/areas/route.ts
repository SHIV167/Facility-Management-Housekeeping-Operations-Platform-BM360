import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { getSession, unauthorized } from '@/lib/auth'

const DDL = `CREATE TABLE IF NOT EXISTS areas (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  zone TEXT DEFAULT '',
  type TEXT DEFAULT '',
  status TEXT DEFAULT 'Active' CHECK (status IN ('Active','Inactive')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
)`

export async function GET() {
  await query(DDL).catch(() => {})
  const rows = await query('SELECT * FROM areas ORDER BY id')
  return NextResponse.json({ ok: true, areas: rows })
}

export async function POST(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  await query(DDL).catch(() => {})
  const b = await req.json()
  const rows = await query(
    `INSERT INTO areas (name, zone, type, status) VALUES ($1,$2,$3,$4) RETURNING *`,
    [b.name, b.zone || '', b.type || '', b.status || 'Active']
  )
  return NextResponse.json({ ok: true, area: rows[0] })
}

export async function PATCH(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  await query(DDL).catch(() => {})
  const b = await req.json()
  const rows = await query(
    `UPDATE areas SET name=$2, zone=$3, type=$4, status=$5, updated_at=now() WHERE id=$1 RETURNING *`,
    [b.id, b.name, b.zone || '', b.type || '', b.status || 'Active']
  )
  return NextResponse.json({ ok: true, area: rows[0] })
}

export async function DELETE(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  await query(DDL).catch(() => {})
  const { id } = await req.json()
  await query('DELETE FROM areas WHERE id=$1', [id])
  return NextResponse.json({ ok: true })
}
