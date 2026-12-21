'use client'

import { useState, useEffect } from 'react'

export interface AreaRecord {
  id: number
  name: string
  zone: string
  type: string
  status: 'Active' | 'Inactive'
}

interface AreaFormModalProps {
  open: boolean
  onClose: () => void
  onSave: (area: Omit<AreaRecord, 'id'> & { id?: number }) => void
  area: AreaRecord | null
  zones?: { id: number; name: string }[]
}

const AREA_TYPES = ['Common Area', 'Meeting Space', 'Event Space', 'Dining Area', 'Washroom', 'Lobby', 'Corridor', 'Storage', 'Other']

const inputCls = 'w-full h-10 px-3 bg-white border border-[#e5e7eb] rounded-lg text-[13px] focus:outline-none focus:ring-2 focus:ring-[#1b8f84]/20 focus:border-[#1b8f84]'
const labelCls = 'block text-[12.5px] font-semibold text-[#374151] mb-1.5'

export default function AreaFormModal({ open, onClose, onSave, area, zones = [] }: AreaFormModalProps) {
  const [name, setName] = useState('')
  const [zone, setZone] = useState('')
  const [type, setType] = useState('')
  const [customType, setCustomType] = useState('')
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active')

  useEffect(() => {
    if (open) {
      setName(area?.name ?? '')
      setZone(area?.zone ?? '')
      setType(AREA_TYPES.includes(area?.type || '') ? (area?.type || '') : 'Other')
      setCustomType(AREA_TYPES.includes(area?.type || '') ? '' : (area?.type || ''))
      setStatus(area?.status ?? 'Active')
    }
  }, [open, area])

  if (!open) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const finalType = type === 'Other' ? (customType.trim() || 'Other') : type
    onSave({ id: area?.id, name: name.trim(), zone: zone.trim(), type: finalType, status })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.25)] w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0b3c4a] text-white px-5 py-3.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </span>
            <div>
              <h2 className="text-[15px] font-bold leading-tight">{area ? 'Edit Area' : 'Add New Area'}</h2>
              <p className="text-[11px] text-[#9ec3d0] mt-0.5">Zones &amp; Areas • BM360</p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          <div>
            <label className={labelCls}>Area / Spot Name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Main Entrance, Corridor B" className={inputCls} required />
          </div>
          <div>
            <label className={labelCls}>Parent Zone</label>
            <select value={zone} onChange={(e) => setZone(e.target.value)} className={inputCls} required>
              <option value="">Select zone…</option>
              {zones.map((z) => <option key={z.id} value={z.name}>{z.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Area Type</label>
            <div className="flex flex-wrap gap-2">
              {[...AREA_TYPES.slice(0, -1), 'Other'].map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => setType(tp)}
                  className={`px-3 py-1.5 rounded-full text-[12.5px] font-medium border transition-colors ${
                    type === tp ? 'bg-[#0e4c5e] text-white border-[#0e4c5e]' : 'bg-white text-[#374151] border-[#e5e7eb] hover:bg-[#f8fafc]'
                  }`}
                >
                  {tp}
                </button>
              ))}
            </div>
            {type === 'Other' && (
              <input type="text" value={customType} onChange={(e) => setCustomType(e.target.value)} placeholder="Specify area type" className={`${inputCls} mt-2`} />
            )}
          </div>
          <div>
            <label className={labelCls}>Status</label>
            <div className="flex gap-2">
              {(['Active', 'Inactive'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatus(s)}
                  className={`flex-1 h-10 rounded-lg border text-[13px] font-semibold transition-colors ${
                    status === s
                      ? s === 'Active'
                        ? 'bg-[#e8f8ef] border-[#16a34a] text-[#16a34a]'
                        : 'bg-[#f3f4f6] border-[#9ca3af] text-[#6b7280]'
                      : 'bg-white border-[#e5e7eb] text-[#6b7280] hover:bg-[#f8fafc]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </form>

        <div className="bg-[#f8fafc] border-t border-[#e8edf2] px-5 py-3.5 flex items-center justify-end gap-2 shrink-0">
          <button onClick={onClose} className="px-4 py-2 border border-[#e5e7eb] bg-white text-[#374151] rounded-lg text-[13px] font-medium hover:bg-[#f3f5f8] transition-colors">
            Cancel
          </button>
          <button onClick={handleSubmit} className="px-4 py-2 bg-[#0e4c5e] hover:bg-[#0b3c4a] text-white rounded-lg text-[13px] font-semibold transition-colors">
            {area ? 'Save Changes' : 'Add Area'}
          </button>
        </div>
      </div>
    </div>
  )
}
