'use client'

import { useEffect, useState } from 'react'
import { useToast } from './Toast'

interface SlaForm {
  urgentMinutes: string
  highMinutes: string
  mediumMinutes: string
  lowMinutes: string
  openHour: string
  closeHour: string
  businessHours: boolean
}

const DEFAULTS: SlaForm = {
  urgentMinutes: '30',
  highMinutes: '30',
  mediumMinutes: '60',
  lowMinutes: '240',
  openHour: '6',
  closeHour: '23',
  businessHours: true,
}

const FIELDS: { key: keyof SlaForm; label: string; hint: string }[] = [
  { key: 'urgentMinutes', label: 'Urgent / Critical (P0, P1-Immediate)', hint: 'Emergencies, safety hazards' },
  { key: 'highMinutes', label: 'High (P1)', hint: 'Urgent Priority complaints' },
  { key: 'mediumMinutes', label: 'Medium (P2 / Standard)', hint: 'Default for unclassified' },
  { key: 'lowMinutes', label: 'Low (P3 / Minor)', hint: 'Non-urgent requests' },
]

export default function SlaSettings() {
  const { toast } = useToast()
  const [form, setForm] = useState<SlaForm>(DEFAULTS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetch('/api/settings?key=sla_config')
      .then((r) => r.json())
      .then((d) => {
        const v = d?.value
        if (v && typeof v === 'object') {
          setForm({
            urgentMinutes: String(v.urgentMinutes ?? DEFAULTS.urgentMinutes),
            highMinutes: String(v.highMinutes ?? DEFAULTS.highMinutes),
            mediumMinutes: String(v.mediumMinutes ?? DEFAULTS.mediumMinutes),
            lowMinutes: String(v.lowMinutes ?? DEFAULTS.lowMinutes),
            openHour: String(v.openHour ?? DEFAULTS.openHour),
            closeHour: String(v.closeHour ?? DEFAULTS.closeHour),
            businessHours: v.businessHours !== false,
          })
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const save = async () => {
    const num = (s: string) => {
      const n = parseInt(s, 10)
      return isNaN(n) || n < 0 ? null : n
    }
    const payload: Record<string, any> = {}
    for (const f of FIELDS) {
      const n = num(form[f.key] as string)
      if (n === null) { toast(`${f.label} must be a valid number of minutes`, 'error'); return }
      payload[f.key] = n
    }
    const open = parseInt(form.openHour, 10)
    const close = parseInt(form.closeHour, 10)
    if (isNaN(open) || open < 0 || open > 23 || isNaN(close) || close < 1 || close > 24) {
      toast('Business hours must be valid IST hours (0–24)', 'error'); return
    }
    if (form.businessHours && close <= open) {
      toast('Close hour must be after open hour', 'error'); return
    }
    payload.openHour = open
    payload.closeHour = close
    payload.businessHours = form.businessHours

    setSaving(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'sla_config', value: payload }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || d.ok === false) { toast(d.error || 'Failed to save SLA settings', 'error'); return }
      toast('SLA configuration saved', 'success')
    } catch { toast('Failed to save SLA settings', 'error') } finally { setSaving(false) }
  }

  if (loading) {
    return <div className="bg-white rounded-xl border border-[#e8edf2] p-6 text-[13px] text-[#6b7280]">Loading SLA configuration…</div>
  }

  const inputCls = 'w-28 h-9 px-3 rounded-lg border border-[#e5e7eb] bg-white text-[13px] text-[#111827] focus:outline-none focus:border-[#0e4c5e]'

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-[#e8edf2] shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-1">Resolution Time Targets (SLA)</h3>
        <p className="text-sm text-[#6b7280] mb-5">
          Minutes allowed to resolve a complaint after it is created. Applies to new complaints immediately; existing complaints keep their original due time.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {FIELDS.map((f) => (
            <div key={f.key} className="bg-[#f8fafc] rounded-lg p-4">
              <p className="text-[12px] font-semibold text-[#374151]">{f.label}</p>
              <p className="text-[11px] text-[#9ca3af] mb-2">{f.hint}</p>
              <div className="flex items-center gap-2">
                <input
                  type="number" min={0} max={10080}
                  value={form[f.key] as string}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  className={inputCls}
                />
                <span className="text-[12px] text-[#6b7280] font-medium">minutes</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-[#e8edf2] shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Business Hours (IST)</h3>
            <p className="text-sm text-[#6b7280]">SLA clock only counts time inside this window. Complaints raised outside it start counting at the next opening.</p>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.businessHours}
              onChange={(e) => setForm({ ...form, businessHours: e.target.checked })}
              className="w-4 h-4 accent-[#0e4c5e]"
            />
            <span className="text-[13px] font-semibold text-[#374151]">Enabled</span>
          </label>
        </div>
        {form.businessHours && (
          <div className="flex items-center gap-3">
            <span className="text-[13px] text-[#6b7280]">From</span>
            <input type="number" min={0} max={23} value={form.openHour} onChange={(e) => setForm({ ...form, openHour: e.target.value })} className={inputCls} />
            <span className="text-[13px] text-[#6b7280]">to</span>
            <input type="number" min={1} max={24} value={form.closeHour} onChange={(e) => setForm({ ...form, closeHour: e.target.value })} className={inputCls} />
            <span className="text-[13px] text-[#6b7280]">IST (24h)</span>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-[#e8edf2] shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-2">Automatic Escalation</h3>
        <p className="text-sm text-[#6b7280] mb-4">
          When a complaint passes its due time without being resolved, the system automatically marks it as SLA-breached, notifies the assigned agency, and records an escalation entry in the complaint timeline. No manual action needed.
        </p>
        <span className="px-3 py-1 rounded-full text-xs font-medium bg-[#e8f8ef] text-[#16a34a]">Active</span>
      </div>

      <div className="flex justify-end">
        <button
          onClick={save}
          disabled={saving}
          className="px-6 py-2.5 bg-[#0e4c5e] text-white rounded-lg text-[13px] font-semibold hover:bg-[#0b3c4a] transition-colors disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save SLA Configuration'}
        </button>
      </div>
    </div>
  )
}
