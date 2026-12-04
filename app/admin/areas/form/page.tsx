'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { translations, Language } from '@/lib/translations'
import { logActivity } from '@/lib/activity'
import { useToast } from '@/components/Toast'

export default function AreaFormPage() {
  const { toast } = useToast()
  const router = useRouter()
  const [language, setLanguage] = useState<Language>('en')
  const t = translations[language]

  const [formData, setFormData] = useState({
    name: '',
    zone: '',
    type: '',
    status: 'Active'
  })
  const [zones, setZones] = useState<any[]>([])
  useEffect(() => {
    fetch('/api/zones').then((r) => r.json()).then((d) => setZones(d.zones || [])).catch(() => {})
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const res = await fetch('/api/areas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(formData) }).catch(() => null)
    const d = res ? await res.json().catch(() => ({})) : {}
    if (!res?.ok || d.ok === false) { toast('Failed to save area', 'error'); return }
    logActivity('System Admin', 'Admin', 'Area Saved', formData.name)
    toast(t.successfullySaved)
    router.push('/admin')
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm">
            <button onClick={() => router.push('/admin')} className="text-gray-500 hover:text-gray-700">{t.bm360}</button>
            <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
            <span className="text-gray-900 font-medium">{t.areas}</span>
            <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
            <span className="text-gray-900 font-medium">{t.addNewArea}</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1">
              <button onClick={() => setLanguage('en')} className={`px-3 py-1.5 text-sm font-medium rounded-md ${language === 'en' ? 'text-blue-600 bg-blue-50' : 'text-gray-600 hover:bg-gray-50'}`}>EN</button>
              <button onClick={() => setLanguage('hi')} className={`px-3 py-1.5 text-sm font-medium rounded-md ${language === 'hi' ? 'text-blue-600 bg-blue-50' : 'text-gray-600 hover:bg-gray-50'}`}>हिन्दी</button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto p-6">
        <div className="bg-white rounded-lg border border-gray-200 p-8">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">{t.addNewArea}</h1>
          <p className="text-gray-600 mb-6">{t.areasDescription}</p>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t.areaName} *</label>
                <input type="text" required value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder={language === 'en' ? 'Enter area name' : 'क्षेत्र का नाम दर्ज करें'} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t.zone} *</label>
                <select required value={formData.zone} onChange={(e) => setFormData({ ...formData, zone: e.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">{t.selectZone}</option>
                  {zones.map((z: any) => <option key={z.id} value={z.name}>{z.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t.type} *</label>
                <select required value={formData.type} onChange={(e) => setFormData({ ...formData, type: e.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">{t.selectType}</option>
                  <option value="Common Area">Common Area</option>
                  <option value="Meeting Space">Meeting Space</option>
                  <option value="Event Space">Event Space</option>
                  <option value="Dining Area">Dining Area</option>
                  <option value="Office Space">Office Space</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t.status} *</label>
                <select required value={formData.status} onChange={(e) => setFormData({ ...formData, status: e.target.value })} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="Active">{t.active}</option>
                  <option value="Inactive">{t.inactive}</option>
                </select>
              </div>
            </div>
            <div className="flex items-center gap-4 pt-6 border-t border-gray-200">
              <button type="submit" className="px-6 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700">{t.save}</button>
              <button type="button" onClick={() => router.push('/admin')} className="px-6 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50">{t.cancel}</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
