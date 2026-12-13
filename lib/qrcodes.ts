export type QrType = 'complaint' | 'custom'

export interface QrRecord {
  id: string
  title: string
  type: QrType
  zone?: string
  url?: string
  agencyId?: number | null
  agencyName?: string
  fgColor: string
  bgColor: string
  size: number
  status: 'Active' | 'Inactive'
  createdAt: string
}

export const QR_SIZE_OPTIONS = [128, 180, 220, 300]

export function buildQrPayload(record: Pick<QrRecord, 'type' | 'zone' | 'url' | 'agencyId' | 'agencyName'>, origin: string): string {
  if (record.type === 'complaint') {
    const params = new URLSearchParams()
    if (record.zone) params.set('zone', record.zone)
    if (record.agencyId) params.set('agencyId', String(record.agencyId))
    if (record.agencyName) params.set('agency', record.agencyName)
    const qs = params.toString()
    return `${origin}/raise-complaint${qs ? `?${qs}` : ''}`
  }
  return record.url || `${origin}/raise-complaint`
}

const STORAGE_KEY = 'bm360_qr_records'

export function loadQrRecords(): QrRecord[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as QrRecord[]) : []
  } catch {
    return []
  }
}

export function saveQrRecords(records: QrRecord[]) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
  } catch {}
}
