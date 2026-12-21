'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import ComplaintDetailsModal from '@/components/ComplaintDetailsModal'

function ComplaintDetails() {
  const router = useRouter()
  const params = useSearchParams()
  const id = params.get('id')
  const [complaint, setComplaint] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!id) { setLoading(false); return }
    fetch('/api/complaints').then((r) => r.json()).then((d) => {
      const c = (d.complaints || []).find((x: any) => String(x.id) === String(id) || x.public_id === id)
      if (c) {
        setComplaint({
          id: c.id,
          title: c.title || (c.description || '').slice(0, 60) || 'Complaint',
          description: c.description || '',
          status: c.status === 'COMPLETED' || c.status === 'RESOLVED' ? 'COMPLETED' : 'PENDING',
          completionTime: c.resolved_at ? `Resolved ${new Date(c.resolved_at).toLocaleString('en-IN')}` : undefined,
          location: c.sub_area ? `${c.zone} - ${c.sub_area}` : c.zone || '—',
          subArea: c.sub_area || '',
          campus: 'Bharat Mandapam',
          service: c.service || c.complaint_type || 'General',
          agency: c.agency_name || 'Unassigned',
          officialName: c.official_name || '',
          dueDate: c.due_date || c.dueDate || '—',
          date: c.created_at ? new Date(c.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—',
          photo: c.photo_url || null,
          photos: (() => { try { const p = typeof c.photos === 'string' ? JSON.parse(c.photos) : c.photos; return Array.isArray(p) && p.length ? p : (c.photo_url ? [c.photo_url] : []) } catch { return c.photo_url ? [c.photo_url] : [] } })(),
          priority: c.priority || 'MEDIUM',
          reportedBy: c.reporter_name || 'Citizen',
          publicId: c.public_id,
        })
      }
      setLoading(false)
    }).catch(() => setLoading(false))
  }, [id])

  if (loading) return <div className="min-h-screen bg-[#f3f5f8] flex items-center justify-center text-[14px] text-[#6b7280]">Loading complaint…</div>
  if (!complaint) return <div className="min-h-screen bg-[#f3f5f8] flex items-center justify-center text-[14px] text-[#6b7280]">Complaint not found.</div>

  return <ComplaintDetailsModal open={true} complaint={complaint} onClose={() => router.push('/agency-dashboard')} />
}

export default function ComplaintDetailsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f3f5f8] flex items-center justify-center text-[14px] text-[#6b7280]">Loading…</div>}>
      <ComplaintDetails />
    </Suspense>
  )
}
