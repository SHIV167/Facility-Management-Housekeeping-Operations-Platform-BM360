import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { getSession, unauthorized } from '@/lib/auth'

const DDL = `CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT now()
)`

export async function GET(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  await query(DDL).catch(() => {})
  const key = new URL(req.url).searchParams.get('key')
  if (key) {
    const rows = await query('SELECT value, updated_at FROM app_settings WHERE key=$1', [key])
    let value: any = null
    try { value = rows[0]?.value ? JSON.parse(rows[0].value) : null } catch { value = rows[0]?.value ?? null }
    return NextResponse.json({ ok: true, value, updatedAt: rows[0]?.updated_at || null })
  }
  const rows = await query('SELECT key, value, updated_at FROM app_settings ORDER BY key')
  return NextResponse.json({ ok: true, settings: rows })
}

export async function PATCH(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  await query(DDL).catch(() => {})
  const b = await req.json()
  const key = String(b.key || '')
  if (!key) return NextResponse.json({ ok: false, error: 'key required' }, { status: 400 })
  const value = typeof b.value === 'string' ? b.value : JSON.stringify(b.value ?? null)
  await query(
    `INSERT INTO app_settings (key, value, updated_at) VALUES ($1,$2,now())
     ON CONFLICT (key) DO UPDATE SET value=$2, updated_at=now()`,
    [key, value]
  )
  return NextResponse.json({ ok: true })
}
