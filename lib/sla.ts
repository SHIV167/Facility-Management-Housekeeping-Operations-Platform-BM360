import { query, queryOne } from './db'

// Dynamic SLA engine. Config lives in app_settings key 'sla_config' so admins
// can tune it without deploys. All wall-clock math runs in IST (campus tz).

export interface SlaConfig {
  urgentMinutes: number
  highMinutes: number
  mediumMinutes: number
  lowMinutes: number
  openHour: number    // IST, inclusive
  closeHour: number   // IST, exclusive
  businessHours: boolean
}

export const DEFAULT_SLA: SlaConfig = {
  urgentMinutes: 30,
  highMinutes: 30,
  mediumMinutes: 60,
  lowMinutes: 240,
  openHour: 6,
  closeHour: 23,
  businessHours: true,
}

const SETTINGS_KEY = 'sla_config'

export async function getSlaConfig(): Promise<SlaConfig> {
  try {
    const row = await queryOne<{ value: string }>(
      'SELECT value FROM app_settings WHERE key=$1', [SETTINGS_KEY]
    )
    if (!row?.value) return DEFAULT_SLA
    const parsed = JSON.parse(row.value)
    return { ...DEFAULT_SLA, ...(typeof parsed === 'object' && parsed ? parsed : {}) }
  } catch {
    return DEFAULT_SLA
  }
}

export async function saveSlaConfig(cfg: Partial<SlaConfig>): Promise<SlaConfig> {
  const merged = { ...(await getSlaConfig()), ...cfg }
  await query(
    `INSERT INTO app_settings (key, value, updated_at) VALUES ($1,$2,now())
     ON CONFLICT (key) DO UPDATE SET value=$2, updated_at=now()`,
    [SETTINGS_KEY, JSON.stringify(merged)]
  )
  return merged
}

// Normalize any priority label into a configured bucket.
export function slaMinutesFor(priority: string | null | undefined, cfg: SlaConfig = DEFAULT_SLA): number {
  const p = String(priority || '').toLowerCase()
  if (/urgent|critical|p0|immediate|emergency/.test(p)) return cfg.urgentMinutes
  if (/high|p1/.test(p)) return cfg.highMinutes
  if (/low|minor|p3/.test(p)) return cfg.lowMinutes
  return cfg.mediumMinutes // medium / p2 / standard / unknown
}

const IST_OFFSET_MS = 5.5 * 3600 * 1000

function istMinutesOfDay(d: Date): number {
  const t = new Date(d.getTime() + IST_OFFSET_MS)
  return t.getUTCHours() * 60 + t.getUTCMinutes()
}

// Advance `from` by `minutes` of SLA time, counting only minutes inside the
// configured IST business-hours window. Outside the window the clock pauses.
export function addSlaMinutes(from: Date, minutes: number, cfg: SlaConfig = DEFAULT_SLA): Date {
  if (!cfg.businessHours || minutes <= 0) return new Date(from.getTime() + minutes * 60000)
  const open = Math.max(0, Math.min(24 * 60 - 1, cfg.openHour * 60))
  const close = Math.max(open + 1, Math.min(24 * 60, cfg.closeHour * 60))
  let remaining = minutes
  let cur = new Date(from.getTime())
  for (let i = 0; i < 20000 && remaining > 0; i++) {
    const minsIntoDay = istMinutesOfDay(cur)
    if (minsIntoDay < open || minsIntoDay >= close) {
      // Jump to the next window opening (today or tomorrow, IST)
      const target = minsIntoDay < open ? open : 24 * 60 + open
      cur = new Date(cur.getTime() + (target - minsIntoDay) * 60000)
      continue
    }
    const step = Math.min(remaining, close - minsIntoDay)
    cur = new Date(cur.getTime() + step * 60000)
    remaining -= step
  }
  return cur
}

// Lazy escalation: called (fire-and-forget) from complaint reads. Marks each
// overdue open complaint once and notifies the assigned agency + admin feed.
export async function escalateBreachedComplaints(): Promise<void> {
  await query(
    `ALTER TABLE complaints ADD COLUMN IF NOT EXISTS sla_escalated_at TIMESTAMPTZ`
  ).catch(() => {})
  const rows = await query<any>(
    `SELECT id, public_id, title, zone, agency_id, agency_name, priority, due_date
     FROM complaints
     WHERE status NOT IN ('COMPLETED','RESOLVED','CLOSED')
       AND due_date IS NOT NULL AND due_date < now()
       AND sla_escalated_at IS NULL
     ORDER BY due_date ASC LIMIT 50`
  ).catch(() => [] as any[])
  for (const c of rows || []) {
    await query(`UPDATE complaints SET sla_escalated_at=now() WHERE id=$1 AND sla_escalated_at IS NULL`, [c.id]).catch(() => {})
    const mins = c.due_date ? Math.max(0, Math.round((Date.now() - new Date(c.due_date).getTime()) / 60000)) : 0
    await query(
      `INSERT INTO notifications (title, message, type, agency_id, complaint_id, link, zone) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        `SLA Breached — ${c.public_id || '#' + c.id}`,
        `${c.title || 'Complaint'} overdue by ~${mins} min · ${c.zone || 'All Zones'} · Priority: ${c.priority || 'MEDIUM'}`,
        'sla_breach',
        c.agency_id || null,
        c.id,
        '/agency-dashboard',
        c.zone || '',
      ]
    ).catch(() => {})
    await query(
      `INSERT INTO complaint_updates (complaint_id, action, actor, role, details) VALUES ($1,'SLA Breached','System','System',$2)`,
      [c.id, `Complaint exceeded SLA target${c.due_date ? ` (due ${new Date(c.due_date).toLocaleString('en-IN')})` : ''}`]
    ).catch(() => {})
  }
}
