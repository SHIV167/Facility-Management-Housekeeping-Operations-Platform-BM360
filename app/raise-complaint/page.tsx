'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useLanguage } from '@/lib/LanguageContext'

const COMPLAINT_TYPES = ['Housekeeping', 'Electrical', 'Plumbing', 'HVAC', 'Waste Management', 'Other']

function RaiseComplaintForm() {
  const { t } = useLanguage()
  const params = useSearchParams()
  const [complaintType, setComplaintType] = useState(params.get('service') || 'Housekeeping')
  const [zone, setZone] = useState(params.get('zone') || '')
  const [subArea, setSubArea] = useState(params.get('area') || params.get('location') || '')
  const agencyIdParam = params.get('agencyId') || ''
  const agencyParam = params.get('agency') || ''
  const [description, setDescription] = useState('')
  const [name, setName] = useState('')
  const [mobile, setMobile] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [photos, setPhotos] = useState<string[]>([])
  const fileRef = useRef<HTMLInputElement>(null)
  const [camOpen, setCamOpen] = useState(false)
  const [camError, setCamError] = useState('')
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [submitted, setSubmitted] = useState<{ id: string } | null>(null)
  const [error, setError] = useState('')
  const [zoneNames, setZoneNames] = useState<string[]>([])
  const [complaintTypes, setComplaintTypes] = useState<string[]>(COMPLAINT_TYPES)
  useEffect(() => {
    fetch('/api/zones').then((r) => r.json()).then((d) => {
      const names = (d.zones || []).filter((z: any) => z.status !== 'Inactive').map((z: any) => z.name)
      setZoneNames(names)
      // Canonicalize the QR ?zone= param to an exact zone name so the
      // dropdown selection, agency auto-assign and zone filters all match.
      setZone((prev) => {
        if (!prev || names.includes(prev)) return prev
        const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
        const np = norm(prev)
        const m = names.find((n) => norm(n) === np) || names.find((n) => { const nn = norm(n); return nn.includes(np) || np.includes(nn) })
        return m || prev
      })
    }).catch(() => {})
    fetch('/api/categories').then((r) => r.json()).then((d) => { const names = (d.categories || []).map((c: any) => c.name).filter(Boolean); if (names.length) setComplaintTypes(names) }).catch(() => {})
  }, [])

  const canSubmit = name.trim() && mobile.trim().length >= 10 && description.trim()

  const handleSubmit = async () => {
    if (!canSubmit || submitting) return
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/complaints', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ complaintType, zone, subArea, description, reportedBy: 'Citizen', name, mobile, photos, agencyId: agencyIdParam ? Number(agencyIdParam) : undefined, agencyName: agencyParam || undefined }),
      })
      const data = await res.json()
      if (data.ok) setSubmitted({ id: data.id })
      else setError(data.error || t('failedSubmit'))
    } catch {
      setError(t('networkError'))
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-[#f3f5f8] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-[#e8edf2] shadow-lg max-w-sm w-full p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-[#e8f8ef] flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-[#16a34a]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
          </div>
          <h1 className="text-[18px] font-semibold text-[#111827]">{t('complaintRegistered')}</h1>
          <p className="text-[13px] text-[#6b7280] mt-2">{t('yourComplaint')} <span className="font-semibold text-[#0e4c5e]">{submitted.id}</span> {t('submittedSuccessfully')}</p>
          <p className="text-[12px] text-[#9ca3af] mt-1">{t('reviewResolveSoon')}</p>
          <button onClick={() => { setSubmitted(null); setDescription('') }} className="mt-5 w-full py-2.5 text-[13px] font-semibold text-white bg-[#0e4c5e] rounded-lg hover:bg-[#0b3c4a]">
            {t('registerAnotherComplaint')}
          </button>
        </div>
      </div>
    )
  }

  const inputCls = 'w-full h-11 px-3.5 rounded-xl border border-[#e5e7eb] text-[14px] text-[#111827] bg-white focus:outline-none focus:ring-2 focus:ring-[#1b8f84]/40 focus:border-[#1b8f84]'
  const labelCls = 'block text-[12.5px] font-semibold text-[#374151] mb-1.5'

  // In-modal camera capture via getUserMedia — the capture= file input
  // opens a folder picker on many browsers, so we use a real camera view.
  useEffect(() => {
    if (!camOpen) return
    let cancelled = false
    setCamError('')
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((stream) => {
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return }
        streamRef.current = stream
        if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play().catch(() => {}) }
      })
      .catch(() => { if (!cancelled) setCamError('Camera unavailable — please allow camera access or use Upload instead.') })
    return () => {
      cancelled = true
      streamRef.current?.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
  }, [camOpen])

  const closeCamera = () => { setCamOpen(false); setCamError('') }

  const snapPhoto = () => {
    const video = videoRef.current
    if (!video || !video.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d')?.drawImage(video, 0, 0)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
    closeCamera()
    setPhotos((prev) => [...prev, dataUrl].slice(0, 6))
  }

  return (
    <div className="min-h-screen bg-[#f3f5f8]">
      {/* Header */}
      <header className="bg-[#0b3c4a] px-5 py-4">
        <div className="max-w-md mx-auto flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
            <svg className="w-5 h-5 text-[#7fd4c1]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
          </div>
          <div>
            <h1 className="text-[16px] font-semibold text-white">BM360 Bharat Mandapam</h1>
            <p className="text-[11.5px] text-[#9ec3d0]">{t('raiseServiceComplaint')}</p>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-5 pb-10">
        {zone && (
          <div className="mb-4 flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#e6f7f4] border border-[#b7e4d4]">
            <svg className="w-4 h-4 text-[#0f766e] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
            <p className="text-[12.5px] text-[#0f766e] font-medium">{t('scannedLocation')} <span className="font-semibold">{zone}{subArea ? ` — ${subArea}` : ''}</span></p>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-[#e8edf2] shadow-sm p-5 space-y-4">
          <div>
            <label className={labelCls}>{t('complaintTypeLabel')} <span className="text-[#dc2626]">*</span></label>
            <div className="flex flex-wrap gap-2">
              {complaintTypes.map((t) => (
                <button key={t} onClick={() => setComplaintType(t)} className={`px-3 py-1.5 rounded-full text-[12.5px] font-medium border transition-colors ${complaintType === t ? 'bg-[#0e4c5e] text-white border-[#0e4c5e]' : 'bg-white text-[#374151] border-[#e5e7eb] hover:bg-[#f8fafc]'}`}>{t}</button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{t('zone')}</label>
              <select value={zone} onChange={(e) => setZone(e.target.value)} className={inputCls}>
                <option value="">{t('selectZone')}</option>
                {zoneNames.map((z) => <option key={z} value={z}>{z}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>{t('subAreaSpot')}</label>
              <input value={subArea} onChange={(e) => setSubArea(e.target.value)} placeholder={t('subAreaPlaceholder')} className={inputCls} />
            </div>
          </div>

          <div>
            <label className={labelCls}>{t('describeIssue')} <span className="text-[#dc2626]">*</span></label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} placeholder={t('describeIssuePlaceholder')} className={`${inputCls} h-auto py-2.5 resize-none`} />
          </div>

          <div>
            <label className={labelCls}>{t('attachPhotosOptional')}</label>
            <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => {
              const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/') && f.size <= 5 * 1024 * 1024).slice(0, 6 - photos.length)
              files.forEach((f) => {
                const reader = new FileReader()
                reader.onload = () => setPhotos((p) => [...p, String(reader.result)].slice(0, 6))
                reader.readAsDataURL(f)
              })
              e.target.value = ''
            }} />
            <div className="flex gap-2">
              <button type="button" onClick={() => setCamOpen(true)} className="flex-1 py-2.5 text-[13px] font-semibold text-[#0f766e] bg-[#e6f7f4] border border-[#b7e4d4] rounded-xl hover:bg-[#d7f0ea] flex items-center justify-center gap-1.5">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                {t('takePhoto')}
              </button>
              <button type="button" onClick={() => fileRef.current?.click()} className="flex-1 py-2.5 text-[13px] font-semibold text-[#374151] bg-white border border-[#e5e7eb] rounded-xl hover:bg-[#f8fafc] flex items-center justify-center gap-1.5">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                {t('upload')}
              </button>
            </div>
            {photos.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {photos.map((p, i) => (
                  <div key={i} className="relative">
                    <img src={p} alt={`${t('attachment')} ${i + 1}`} className="w-16 h-16 rounded-lg object-cover border border-[#e8edf2]" />
                    <button type="button" onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))} className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#dc2626] text-white text-[10px] font-bold flex items-center justify-center">×</button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{t('yourName')} <span className="text-[#dc2626]">*</span></label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('fullNamePlaceholder')} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>{t('mobileNumberLabel')} <span className="text-[#dc2626]">*</span></label>
              <input value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder={t('mobilePlaceholder')} inputMode="numeric" className={inputCls} />
            </div>
          </div>

          {error && <p className="text-[12.5px] text-[#dc2626] font-medium">{error}</p>}

          <button onClick={handleSubmit} disabled={!canSubmit || submitting} className="w-full py-3 text-[14px] font-semibold text-white bg-[#0e4c5e] rounded-xl hover:bg-[#0b3c4a] disabled:opacity-50 disabled:cursor-not-allowed shadow-sm">
            {submitting ? t('submittingText') : t('submitComplaint')}
          </button>
          <p className="text-[11px] text-[#9ca3af] text-center">{t('footerNote')}</p>
        </div>
      </main>

      {/* Camera Capture Modal */}
      {camOpen && (
        <div className="fixed inset-0 z-[80] bg-black flex flex-col items-center justify-center p-4" onClick={closeCamera}>
          <div className="w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-white text-[15px] font-bold">{t('takePhoto')}</h3>
              <button onClick={closeCamera} className="text-white/80 hover:text-white text-[13px] font-semibold px-3 py-1.5 rounded-lg bg-white/10">Cancel</button>
            </div>
            <div className="relative bg-[#111] rounded-2xl overflow-hidden aspect-[4/3]">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              {camError && (
                <div className="absolute inset-0 flex items-center justify-center text-white/90 text-[13px] px-6 text-center bg-black/60">{camError}</div>
              )}
            </div>
            <button
              onClick={snapPhoto}
              disabled={!!camError}
              className="mt-4 w-full py-3 bg-[#0e9f6e] hover:bg-[#0b8a5f] disabled:opacity-50 text-white rounded-xl text-[14px] font-bold transition-colors"
            >
              {t('capturePhoto')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function RaiseComplaintPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f3f5f8]" />}>
      <RaiseComplaintForm />
    </Suspense>
  )
}
