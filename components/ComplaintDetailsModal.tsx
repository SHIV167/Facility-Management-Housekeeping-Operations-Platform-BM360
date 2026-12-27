'use client'

import { useState, useRef, useEffect } from 'react'
import { useToast } from '@/components/Toast'
import { useLanguage } from '@/lib/LanguageContext'

export interface ComplaintData {
  id: number
  date?: string
  title: string
  status: string
  completionTime?: string
  location: string
  campus?: string
  service?: string
  agency?: string
  dueDate?: string
  photo?: string | null
}

interface ComplaintUpdate {
  action: string
  timestamp: string
  by: string
}

interface ComplaintDetailsModalProps {
  open: boolean
  onClose: () => void
  complaint: ComplaintData | null
  history?: ComplaintUpdate[]
  onStatusChange?: (status: 'PENDING' | 'COMPLETED') => void
  canAssignAgency?: boolean
  onAssigned?: (complaint?: any) => void
}

export default function ComplaintDetailsModal({ open, onClose, complaint, history = [], onStatusChange, canAssignAgency = false, onAssigned }: ComplaintDetailsModalProps) {
  const { toast } = useToast()
  const { t } = useLanguage()
  const [selectedPhoto, setSelectedPhoto] = useState(0)
  const [extraPhotos, setExtraPhotos] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [agencies, setAgencies] = useState<{ id: number; name: string }[]>([])
  const [selAgencyId, setSelAgencyId] = useState('')
  const [assigning, setAssigning] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [now, setNow] = useState(Date.now())
  const breachedRef = useRef(false)
  // In-modal camera capture (getUserMedia) — more reliable than input[capture]
  const [camOpen, setCamOpen] = useState(false)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [camError, setCamError] = useState('')
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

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
      .catch(() => { if (!cancelled) setCamError('Camera unavailable — check permission or use Upload Photo instead.') })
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
    canvas.toBlob((blob) => {
      if (!blob) return
      const file = new File([blob], `capture_${Date.now()}.jpg`, { type: 'image/jpeg' })
      closeCamera()
      uploadPhoto([file])
    }, 'image/jpeg', 0.85)
  }

  const dueRaw = (complaint as any)?.dueDateIso || (complaint as any)?.due_date || (complaint as any)?.dueDate || ''
  const dueMs = dueRaw ? new Date(dueRaw).getTime() : NaN
  const hasDue = !isNaN(dueMs)
  const remaining = hasDue ? dueMs - now : null
  const statusDone = complaint?.status === 'COMPLETED' || complaint?.status === 'RESOLVED'
  const breached = hasDue && remaining !== null && remaining <= 0 && !statusDone

  useEffect(() => {
    if (!open) return
    breachedRef.current = false
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [open, complaint?.id])

  useEffect(() => {
    if (breached && !breachedRef.current) {
      breachedRef.current = true
      toast(`${t('slaBreachedPrefix')} ${complaint?.title || t('complaintFallback')} ${t('slaResponseEnded')}`, 'error')
    }
  }, [breached])

  const currentAgencyId = String((complaint as any)?.agencyId ?? (complaint as any)?.agency_id ?? '')

  useEffect(() => {
    if (!open || !canAssignAgency) return
    setSelAgencyId(currentAgencyId)
    fetch('/api/agencies').then((r) => r.json()).then((d) => {
      const list = d.agencies || d.data || (Array.isArray(d) ? d : [])
      setAgencies(list.filter((a: any) => a.status !== 'Inactive').map((a: any) => ({ id: a.id, name: a.name })))
    }).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, canAssignAgency, complaint?.id])

  const saveAgency = async () => {
    if (!complaint) return
    setAssigning(true)
    try {
      const ag = agencies.find((a) => String(a.id) === selAgencyId)
      const res = await fetch('/api/complaints', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: complaint.id, agencyId: selAgencyId ? Number(selAgencyId) : null, agencyName: ag?.name || '' }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || d.ok === false) { toast(d.error || 'Failed to assign agency', 'error'); return }
      toast(ag ? `Assigned to ${ag.name}` : 'Agency unassigned', 'success')
      onAssigned?.(d.complaint)
    } catch { toast('Failed to assign agency', 'error') } finally { setAssigning(false) }
  }

  if (!open || !complaint) return null

  const isCompleted = complaint.status === 'COMPLETED' || complaint.status === 'RESOLVED'
  const isPending = complaint.status === 'PENDING'

  const statusColor = isCompleted
    ? 'bg-[#e8f8ef] text-[#16a34a]'
    : isPending
    ? 'bg-[#fff7ed] text-[#ea580c]'
    : 'bg-[#f3f4f6] text-[#6b7280]'

  // Dedupe by image identity — photo_url is often also present inside the
  // photos array (sometimes as a different URL form for the same file),
  // which previously rendered the same image twice (ITPO + Agency labels).
  const photoKey = (src: any) => {
    const s = String(src || '')
    const fileParam = s.match(/[?&]file=([^&]+)/)?.[1]
    if (fileParam) return decodeURIComponent(fileParam)
    return s.split('?')[0].split('/').filter(Boolean).pop() || s
  }
  const seenPhotos = new Set<string>()
  const dbPhotos: string[] = [
    ...(((complaint as any).photos && Array.isArray((complaint as any).photos) ? (complaint as any).photos : [])),
    ...extraPhotos,
    (complaint as any).photo,
  ].filter(Boolean).filter((src: any) => {
    const k = photoKey(src)
    if (seenPhotos.has(k)) return false
    seenPhotos.add(k)
    return true
  })
  const photos = dbPhotos.length
    ? dbPhotos.map((src, i) => ({ id: i + 1, src, label: i === 0 ? 'ITPO Official (Before)' : 'Agency Evidence', shortLabel: i === 0 ? 'ITPO' : 'AGENCY', filename: String(src).split('file=')[1] || `photo_${i + 1}`, uploadedBy: i === 0 ? 'ITPO Official' : 'Agency Staff', uploadedAt: complaint.date || '—', size: '—' }))
    : [{ id: 1, src: '', label: 'ITPO Official (Before)', shortLabel: 'ITPO', filename: `complaint_${complaint.id}_before.jpg`, uploadedBy: 'Brij Lal (ITPO Official)', uploadedAt: complaint.date || '—', size: '—' }]

  const photo = photos[Math.min(selectedPhoto, photos.length - 1)]

  const uploadPhoto = async (files: FileList | File[] | null) => {
    if (!files?.length) return
    const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'))
    if (!imageFiles.length) { toast(t('selectImages'), 'error'); return }
    if (imageFiles.length > 5 - dbPhotos.length) { toast(`Maximum ${5 - dbPhotos.length} ${t('morePhotosAllowed')}`, 'error'); return }
    for (const file of imageFiles) {
      if (file.size > 5 * 1024 * 1024) { toast(`${file.name} — ${t('imageTooLarge')}`, 'error'); continue }
    }
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('id', String(complaint.id))
      fd.append('actor', 'Agency')
      fd.append('role', 'Agency')
      imageFiles.forEach((f) => fd.append('addPhotos', f))
      const res = await fetch('/api/complaints', { method: 'PATCH', body: fd })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d.ok) { toast(d.error || t('uploadFailed'), 'error'); return }
      setExtraPhotos((prev) => [...prev, ...(d.photos || []).slice(-imageFiles.length)])
      setSelectedPhoto(photos.length)
      toast(`${imageFiles.length} ${t('photosUploaded')}`, 'success')
    } catch { toast(t('uploadFailed'), 'error') } finally { setUploading(false) }
  }

  const markCompleted = () => {
    if (dbPhotos.length === 0) {
      toast(t('photoMandatory'), 'error')
      fileRef.current?.click()
      return
    }
    onStatusChange?.('COMPLETED')
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.25)] w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0b3c4a] text-white px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </span>
            <div className="min-w-0">
              <h2 className="text-[16px] font-bold leading-tight">OPERATIONAL WORK DETAILS</h2>
              <p className="text-[12px] text-[#9ec3d0] mt-0.5">Complaint Register • BM360</p>
            </div>
            <span className="text-[13px] text-[#9ec3d0] ml-2">#{complaint.id}</span>
            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${statusColor} ml-2`}>{complaint.status}</span>
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors shrink-0">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-0">
            {/* Left column: operational details */}
            <div className="p-6 space-y-5 border-r border-[#e8edf2]">
              {/* Title + priority/SLA */}
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <h3 className="text-[20px] font-semibold text-[#111827] leading-snug flex-1 min-w-0">{complaint.title}</h3>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <span className={`inline-flex items-center px-3 py-1.5 rounded-lg border text-[11.5px] font-semibold ${breached ? 'bg-[#fef2f2] border-[#fecaca] text-[#dc2626]' : 'bg-[#fff7ed] border-[#fed7aa] text-[#c2410c]'}`}>
                    {(complaint as any).priority === 'URGENT' ? 'Urgent' : (complaint as any).priority === 'HIGH' ? 'High' : 'Normal'} Priority · {(complaint as any).slaMinutes || 30} Min SLA
                  </span>
                  {hasDue && (
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-bold ${breached ? 'bg-[#dc2626] text-white animate-pulse' : remaining !== null && remaining < 15 * 60000 ? 'bg-[#fff7ed] border border-[#fed7aa] text-[#c2410c]' : 'bg-[#e6f7f4] border border-[#bfe8e2] text-[#0f766e]'}`}>
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                      {breached ? 'SLA BREACHED' : remaining !== null && remaining > 0
                        ? `SLA: ${Math.floor(remaining / 3600000)}h ${Math.floor((remaining % 3600000) / 60000)}m ${Math.floor((remaining % 60000) / 1000)}s left`
                        : 'SLA: —'}
                    </span>
                  )}
                </div>
              </div>

              {/* Work instructions */}
              {(complaint as any).description && (
                <div className="bg-[#fffbeb] border border-[#fde68a] rounded-xl px-5 py-4">
                  <p className="text-[11px] font-semibold tracking-[0.06em] text-[#b45309] uppercase mb-2">WORK INSTRUCTIONS &amp; DETAILS</p>
                  <p className="text-[14px] text-[#78350f] leading-relaxed">{(complaint as any).description}</p>
                </div>
              )}

              {/* Status banner */}
              <div className={`rounded-xl border p-5 ${isCompleted ? 'bg-[#e8f8ef] border-[#b7e4c7]' : 'bg-[#fff7ed] border-[#fed7aa]'}`}>
                <div className="flex items-center gap-3">
                  <div className={`w-4 h-4 rounded-full ${isCompleted ? 'bg-[#16a34a]' : 'bg-[#ea580c]'}`}></div>
                  <span className={`text-[16px] font-semibold ${isCompleted ? 'text-[#15803d]' : 'text-[#c2410c]'}`}>
                    {isCompleted ? 'Completed' : isPending ? 'Pending' : 'In Progress'}
                  </span>
                </div>
                <p className="text-[13px] text-[#6b7280] mt-2 ml-7">
                  Current Workflow State:{' '}
                  <span className={`font-medium ${isCompleted ? 'text-[#16a34a]' : 'text-[#ea580c]'}`}>
                    {isCompleted ? 'Completed' : complaint.status}
                  </span>
                </p>
                {complaint.completionTime && (
                  <p className="text-[13px] text-[#6b7280] mt-1 ml-7">{complaint.completionTime}</p>
                )}
              </div>

              {/* Details list */}
              <div className="space-y-4">
                {[
                  { label: 'ASSIGNED AGENCY', value: complaint.agency && complaint.agency !== '—' ? complaint.agency : 'Unassigned' },
                  { label: 'ASSIGNED ITPO OFFICIAL', value: (complaint as any).official_name || (complaint as any).officialName || 'Unassigned' },
                  { label: 'REPORTED / CREATED BY', value: (complaint as any).reportedBy || 'Brij Lal', sub: (complaint as any).reporterRole || 'ITPO Official' },
                  { label: 'SERVICE CLASSIFICATION', value: complaint.service || 'Housekeeping Operations' },
                  { label: 'FACILITY / CAMPUS', value: complaint.campus || 'Bharat Mandapam' },
                  { label: 'OPERATIONAL LOCATION', value: `${complaint.location}`, sub: (complaint as any).subArea ? `Sub Area: ${(complaint as any).subArea}` : (complaint.campus || 'Bharat Mandapam') },
                  { label: 'ACTIVITY CATALOG ITEM', value: complaint.service || 'Housekeeping Operations' },
                  { label: 'OPERATIONAL SCHEDULE & SLA TARGETS', isSection: true },
                  { label: 'CREATED AT', value: complaint.date || '—', indent: true },
                  { label: 'TARGET DUE TIME', value: complaint.dueDate || '—', indent: true },
                ].map((item) => (
                  item.isSection ? (
                    <div key={item.label} className="bg-[#f8fafc] border border-[#e8edf2] rounded-xl px-5 py-4">
                      <p className="text-[12px] font-semibold tracking-[0.05em] text-[#6b7280] uppercase">{item.label}</p>
                    </div>
                  ) : (
                    <div key={item.label} className={`bg-[#f8fafc] border border-[#e8edf2] rounded-xl px-5 py-4 ${item.indent ? 'ml-6' : ''}`}>
                      <p className="text-[11px] font-semibold tracking-[0.06em] text-[#9ca3af] uppercase">{item.label}</p>
                      <p className="text-[14px] font-semibold text-[#111827] mt-1.5">{item.value}</p>
                      {item.sub && <p className="text-[12px] text-[#9ca3af] mt-1">{item.sub}</p>}
                    </div>
                  )
                ))}
              </div>

              {canAssignAgency && (
                <div className="bg-[#f8fafc] border border-[#e8edf2] rounded-xl px-5 py-4">
                  <p className="text-[11px] font-semibold tracking-[0.06em] text-[#9ca3af] uppercase">ASSIGN AGENCY</p>
                  <div className="flex gap-2 mt-2.5">
                    <select
                      value={selAgencyId}
                      onChange={(e) => setSelAgencyId(e.target.value)}
                      className="flex-1 h-9 px-3 rounded-lg border border-[#e5e7eb] bg-white text-[13px] text-[#111827] focus:outline-none focus:border-[#0e4c5e]"
                    >
                      <option value="">— Unassigned —</option>
                      {agencies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                    <button
                      onClick={saveAgency}
                      disabled={assigning || selAgencyId === currentAgencyId}
                      className="px-4 h-9 rounded-lg bg-[#0e4c5e] hover:bg-[#0b3c4a] text-white text-[12px] font-semibold transition-colors disabled:opacity-50"
                    >
                      {assigning ? 'Saving…' : 'Assign'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Right column: Site Evidence Photos */}
            <div className="p-6 bg-[#f8fafc] xl:sticky xl:top-0 self-start">
              <div className="mb-4">
                <h4 className="text-[13px] font-semibold tracking-[0.05em] text-[#6b7280] uppercase mb-3">SITE EVIDENCE PHOTOS ({photos.length})</h4>
                <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { uploadPhoto(e.target.files); e.target.value = '' }} />
                <div className="flex gap-2">
                  <button
                    onClick={() => setCamOpen(true)}
                    disabled={uploading}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white border border-[#b7e4d4] text-[#0f766e] hover:bg-[#e6f7f4] text-[12px] font-semibold rounded-lg transition-colors disabled:opacity-50"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    Take Photo
                  </button>
                  <button
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#0e4c5e] hover:bg-[#0b3c4a] text-white text-[12px] font-semibold rounded-lg transition-colors disabled:opacity-50"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                    </svg>
                    {uploading ? 'Uploading...' : 'Upload Photo'}
                  </button>
                </div>
              </div>

              {/* Photo viewer with slider */}
              <div className="bg-white border border-[#e8edf2] rounded-xl p-4 mb-4">
                <div className="relative aspect-video bg-[#f3f4f6] rounded-lg flex items-center justify-center border border-[#e8edf2] overflow-hidden mb-3 cursor-zoom-in" onClick={() => photo.src && setLightboxOpen(true)}>
                  {photo.src ? (
                    <img src={photo.src} alt={photo.label} className="w-full h-full object-cover" />
                  ) : (
                    <svg className="w-16 h-16 text-[#d1d5db]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  )}
                  {/* Slider controls */}
                  {photos.length > 1 && (
                    <>
                      <button
                        onClick={() => setSelectedPhoto((prev) => (prev - 1 + photos.length) % photos.length)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70 transition-colors"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                      </button>
                      <button
                        onClick={() => setSelectedPhoto((prev) => (prev + 1) % photos.length)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70 transition-colors"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                      </button>
                      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-1 bg-black/50 text-white text-[11px] rounded-full">
                        {selectedPhoto + 1} / {photos.length}
                      </div>
                    </>
                  )}
                </div>
                <div className="space-y-1">
                  <p className="text-[13px] font-semibold text-[#111827]">{photo.shortLabel} <span className="text-[#9ca3af] font-normal">· {selectedPhoto + 1}/{photos.length}</span></p>
                  <p className="text-[12px] text-[#9ca3af] truncate">{photo.filename} · {photo.uploadedBy} · {photo.uploadedAt}</p>
                </div>
                {photo.src && (
                  <button onClick={() => setLightboxOpen(true)} className="mt-3 inline-flex items-center gap-1 text-[12px] font-semibold text-[#0f766e] hover:underline">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>
                    Open full size
                  </button>
                )}
              </div>

              {/* Thumbnail strip */}
              <div className="flex flex-col gap-2 mb-4">
                {photos.map((p, idx) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedPhoto(idx)}
                    className={`w-full rounded-lg border-2 overflow-hidden text-left transition-colors ${
                      selectedPhoto === idx
                        ? 'border-[#1b8f84] bg-[#e6f7f4]'
                        : 'border-[#e5e7eb] bg-white hover:border-[#cbd5e1]'
                    }`}
                  >
                    <div className="w-full h-16 bg-[#f3f4f6] flex items-center justify-center overflow-hidden">
                      {p.src ? (
                        <img src={p.src} alt={p.label} className="w-full h-full object-cover" />
                      ) : (
                        <svg className="w-8 h-8 text-[#d1d5db]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                      )}
                    </div>
                    <p className={`px-3 py-2 text-[11px] leading-tight ${selectedPhoto === idx ? 'text-[#0f766e] font-semibold' : 'text-[#6b7280]'}`}>{p.shortLabel}</p>
                  </button>
                ))}
              </div>

              {/* Select Photo Preview */}
              <div className="border-t border-[#e8edf2] pt-4">
                <p className="text-[11px] font-semibold tracking-[0.05em] text-[#6b7280] uppercase mb-3">SELECT PHOTO PREVIEW ({photos.length})</p>
                <div className="flex gap-2 overflow-x-auto">
                  {photos.map((p, idx) => (
                    <button
                      key={p.id}
                      onClick={() => setSelectedPhoto(idx)}
                      className={`shrink-0 w-16 h-16 rounded-lg border-2 overflow-hidden transition-colors ${
                        selectedPhoto === idx
                          ? 'border-[#1b8f84] bg-[#e6f7f4]'
                          : 'border-[#e5e7eb] bg-white hover:border-[#cbd5e1]'
                      }`}
                    >
                      <div className="w-full h-full bg-[#f3f4f6] flex items-center justify-center overflow-hidden">
                        {p.src ? (
                          <img src={p.src} alt={p.label} className="w-full h-full object-cover" />
                        ) : (
                          <svg className="w-6 h-6 text-[#d1d5db]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-[#f8fafc] border-t border-[#e8edf2] px-6 py-4 flex items-center justify-between shrink-0">
          <p className="text-[12px] text-[#9ca3af]">Tenant: Bharat Mandapam 360</p>
          <div className="flex items-center gap-3">
            {onStatusChange && !isCompleted && (
              <button
                onClick={markCompleted}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#16a34a] hover:bg-[#15803d] text-white rounded-lg text-[13px] font-semibold transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                Mark Completed
              </button>
            )}
            {onStatusChange && isCompleted && (
              <button
                onClick={() => onStatusChange('PENDING')}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 border border-[#fed7aa] bg-[#fff7ed] text-[#c2410c] rounded-lg text-[13px] font-semibold hover:bg-[#ffedd5] transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
                Reopen
              </button>
            )}
            <button
              onClick={() => { const p = (complaint as any).photo; if (p) { const a = document.createElement('a'); a.href = p; a.download = `complaint_${complaint.id}.jpg`; a.click() } else toast(t('noPhotoAttached')) }}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 border border-[#e5e7eb] bg-white text-[#374151] rounded-lg text-[13px] font-medium hover:bg-[#f3f5f8] transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
              Download Photo
            </button>
            <button
              onClick={onClose}
              className="px-5 py-2.5 bg-[#0e4c5e] hover:bg-[#0b3c4a] text-white rounded-lg text-[13px] font-semibold transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {/* Photo lightbox — fullscreen slider */}
      {lightboxOpen && photo.src && (
        <div className="fixed inset-0 z-[80] bg-black/95 flex flex-col" onClick={() => setLightboxOpen(false)}>
          <div className="flex items-center justify-between px-4 py-3 shrink-0" onClick={(e) => e.stopPropagation()}>
            <p className="text-white text-[13px] font-semibold">{photo.shortLabel} · {selectedPhoto + 1}/{photos.length}</p>
            <button onClick={() => setLightboxOpen(false)} className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors" aria-label="Close">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>
          <div className="relative flex-1 flex items-center justify-center min-h-0 px-4" onClick={(e) => e.stopPropagation()}>
            {photos.length > 1 && (
              <>
                <button
                  onClick={() => setSelectedPhoto((prev) => (prev - 1 + photos.length) % photos.length)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
                  aria-label="Previous photo"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                </button>
                <button
                  onClick={() => setSelectedPhoto((prev) => (prev + 1) % photos.length)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
                  aria-label="Next photo"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                </button>
              </>
            )}
            <img src={photo.src} alt={photo.label} className="max-w-full max-h-full object-contain rounded-lg" />
          </div>
          {photos.length > 1 && (
            <div className="shrink-0 px-4 pb-5 pt-2 flex gap-2 overflow-x-auto justify-center" onClick={(e) => e.stopPropagation()}>
              {photos.map((p, idx) => (
                <button
                  key={p.id}
                  onClick={() => setSelectedPhoto(idx)}
                  className={`shrink-0 w-14 h-14 rounded-lg border-2 overflow-hidden transition-colors ${
                    selectedPhoto === idx ? 'border-[#1b8f84]' : 'border-white/25 hover:border-white/60'
                  }`}
                  aria-label={`Photo ${idx + 1}`}
                >
                  {p.src ? (
                    <img src={p.src} alt={p.label} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-white/10" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* In-modal camera capture */}
      {camOpen && (
        <div className="fixed inset-0 z-[70] bg-black flex flex-col items-center justify-center p-4" onClick={closeCamera}>
          <div className="w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-white text-[15px] font-bold">Take Photo</h3>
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
              Capture Photo
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
