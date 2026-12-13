import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { getSession, unauthorized } from '@/lib/auth'

const DDL = `CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT DEFAULT '',
  status TEXT DEFAULT 'Active' CHECK (status IN ('Active','Inactive')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
)`

export async function GET() {
  await query(DDL).catch(() => {})
  const rows = await query('SELECT * FROM categories ORDER BY id')
  return NextResponse.json({ ok: true, categories: rows })
}

export async function POST(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  await query(DDL).catch(() => {})
  const b = await req.json()
  const rows = await query(
    `INSERT INTO categories (name, description, status) VALUES ($1,$2,$3) RETURNING *`,
    [b.name, b.description || '', b.status || 'Active']
  )
  return NextResponse.json({ ok: true, category: rows[0] })
}

export async function PATCH(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  await query(DDL).catch(() => {})
  const b = await req.json()
  const rows = await query(
    `UPDATE categories SET name=$2, description=$3, status=$4, updated_at=now() WHERE id=$1 RETURNING *`,
    [b.id, b.name, b.description || '', b.status || 'Active']
  )
  return NextResponse.json({ ok: true, category: rows[0] })
}

export async function DELETE(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  await query(DDL).catch(() => {})
  const { id } = await req.json()
  await query('DELETE FROM categories WHERE id=$1', [id])
  return NextResponse.json({ ok: true })
}
