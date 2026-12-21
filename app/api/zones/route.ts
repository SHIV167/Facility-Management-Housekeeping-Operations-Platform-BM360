import { NextRequest, NextResponse } from 'next/server'
import { query, queryOne } from '@/lib/db'
import { getSession, unauthorized } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const status = new URL(req.url).searchParams.get('status')
  const rows = status
    ? await query('SELECT * FROM zones WHERE status=$1 ORDER BY id', [status])
    : await query('SELECT * FROM zones ORDER BY id')
  return NextResponse.json({ ok: true, zones: rows })
}

export async function POST(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  const b = await req.json()
  const rows = await query(
    `INSERT INTO zones (name, area, manager, status, access_mobiles) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [b.name, b.area || '', b.manager || 'Unassigned', b.status || 'Active', b.accessMobile || b.access_mobiles || '']
  )
  return NextResponse.json({ ok: true, zone: rows[0] })
}

// Propagate a zone rename to every place the zone name is stored as text/array.
async function cascadeRename(oldName: string, newName: string) {
  if (!oldName || oldName === newName) return
  const jobs: Promise<any>[] = [
    query(`UPDATE staff SET zones = array_replace(zones, $1, $2) WHERE $1 = ANY(zones)`, [oldName, newName]).catch(() => {}),
    query(`UPDATE agencies SET zones = array_replace(zones, $1, $2) WHERE $1 = ANY(zones)`, [oldName, newName]).catch(async () => {
      // fallback for TEXT-typed zones columns
      await query(`UPDATE agencies SET zones = replace(zones::text, $1, $2) WHERE zones::text LIKE $3`, [oldName, newName, `%${oldName}%`]).catch(() => {})
    }),
    query(`UPDATE itpo_officials SET zones = array_replace(zones, $1, $2) WHERE $1 = ANY(zones)`, [oldName, newName]).catch(async () => {
      await query(`UPDATE itpo_officials SET zones = replace(zones::text, $1, $2) WHERE zones::text LIKE $3`, [oldName, newName, `%${oldName}%`]).catch(() => {})
    }),
    query(`UPDATE complaints SET zone=$2, updated_at=now() WHERE zone=$1`, [oldName, newName]).catch(() => {}),
    query(`UPDATE attendance SET zone=$2 WHERE zone=$1`, [oldName, newName]).catch(() => {}),
    query(`UPDATE qr_codes SET zone=$2, updated_at=now() WHERE zone=$1`, [oldName, newName]).catch(() => {}),
    query(`UPDATE notifications SET zone=$2 WHERE zone=$1`, [oldName, newName]).catch(() => {}),
  ]
  await Promise.all(jobs)
}

export async function PATCH(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  const b = await req.json()
  const prev = await queryOne<{ name: string }>('SELECT name FROM zones WHERE id=$1', [b.id]).catch(() => null)
  const rows = await query(
    `UPDATE zones SET name=$2, area=$3, manager=$4, status=$5, access_mobiles=$6, updated_at=now() WHERE id=$1 RETURNING *`,
    [b.id, b.name, b.area || '', b.manager || 'Unassigned', b.status || 'Active', b.accessMobile || b.access_mobiles || '']
  )
  if (rows[0] && prev?.name && prev.name !== rows[0].name) {
    await cascadeRename(prev.name, rows[0].name)
  }
  return NextResponse.json({ ok: true, zone: rows[0] })
}

export async function DELETE(req: NextRequest) {
  if (!(await getSession())) return unauthorized()
  const { id } = await req.json()
  const zone = await queryOne<{ name: string }>('SELECT name FROM zones WHERE id=$1', [Number(id)]).catch(() => null)
  if (!zone) return NextResponse.json({ ok: false, error: 'Zone not found' }, { status: 404 })

  // Block deletion while the zone is referenced anywhere
  const refs = await queryOne<{ c: number }>(
    `SELECT
      (SELECT count(*) FROM staff WHERE $1 = ANY(zones)) +
      (SELECT count(*) FROM agencies WHERE $1 = ANY(zones)) +
      (SELECT count(*) FROM itpo_officials WHERE $1 = ANY(zones)) +
      (SELECT count(*) FROM complaints WHERE zone=$1) +
      (SELECT count(*) FROM attendance WHERE zone=$1) +
      (SELECT count(*) FROM qr_codes WHERE zone=$1) AS c`,
    [zone.name]
  ).catch(() => null)
  const usedBy = Number(refs?.c || 0)
  if (usedBy > 0) {
    return NextResponse.json({
      ok: false,
      error: `Cannot delete "${zone.name}" — it is still assigned to ${usedBy} record(s) (staff, agencies, complaints, attendance or QR codes). Reassign them first.`,
    }, { status: 409 })
  }

  await query('DELETE FROM zones WHERE id=$1', [Number(id)])
  return NextResponse.json({ ok: true })
}
