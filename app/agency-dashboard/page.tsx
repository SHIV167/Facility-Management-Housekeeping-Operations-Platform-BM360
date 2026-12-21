'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import RegisterComplaintModal from '@/components/RegisterComplaintModal'
import ComplaintDetailsModal from '@/components/ComplaintDetailsModal'
import ZoneSelectModal from '@/components/ZoneSelectModal'
import AttendanceModal, { AttendanceRecord, StaffOption } from '@/components/AttendanceModal'
import AddSupervisorModal, { SupervisorFormData } from '@/components/AddSupervisorModal'
import AddFieldStaffModal, { FieldStaffFormData } from '@/components/AddFieldStaffModal'
import StaffEditModal from '@/components/StaffEditModal'
import { logActivity } from '@/lib/activity'
import { mediaUrl } from '@/lib/mediaUrl'
import { useLanguage } from '@/lib/LanguageContext'
import DocumentTitle from '@/components/DocumentTitle'
import { useToast } from '@/components/Toast'
import { useComplaints, useStaff } from '@/lib/hooks'
import { SkeletonPage } from '@/components/Skeleton'

export default function AgencyDashboardPage() {
  const { toast } = useToast()
  const { language, setLanguage, t } = useLanguage()
  const router = useRouter()
  // React Query hooks
  const { data: dbComplaints = [], isLoading: complaintsLoading, refetch: refetchComplaints } = useComplaints()
  const { data: dbStaff = [], isLoading: staffLoading, refetch: refetchStaff } = useStaff()
  const dataLoading = complaintsLoading || staffLoading

  const [me, setMe] = useState<{ name: string; role: string; agency: string; agencyId: number | null }>({ name: '', role: '', agency: '', agencyId: null })
  const agencyName = me.agency || 'Agency'

  const [searchQuery, setSearchQuery] = useState('')
  const [dateFilter, setDateFilter] = useState('last7Days')
  const [agencyFilter, setAgencyFilter] = useState('All Agencies')
  const [notifications, setNotifications] = useState<any[]>([])
  const [unreadNotifs, setUnreadNotifs] = useState(0)
  const [notifOpen, setNotifOpen] = useState(false)
  const [myZones, setMyZones] = useState<string[]>([])
  const [staffZoneOptions, setStaffZoneOptions] = useState<string[]>([])
  const [headerSearch, setHeaderSearch] = useState('')
  const [operationalZone, setOperationalZone] = useState('All Campus')
  useEffect(() => {
    const z = localStorage.getItem('bm360_assigned_zone')
    if (z) setOperationalZone(z === 'All Campus Zones (Entire Complex)' ? 'All Campus' : z)
  }, [])
  useEffect(() => {
    fetch('/api/auth/me').then((r) => r.json()).then((d) => {
      if (d?.user?.role) setSessionRole(d.user.role)
      const uid = d?.user?.uid || ''
      const phone = localStorage.getItem('mobileNumber') || ''
      fetch('/api/staff').then((r) => r.json()).then(async (sd) => {
        if (sd.ok && sd.staff) {
          // Prefer the staffId embedded in the session token — it identifies the
          // exact record the backend authenticated (email logins especially,
          // where uid is an email that never matches username/phone).
          let s = d?.user?.staffId != null ? sd.staff.find((x: any) => x.id === d.user.staffId) : null
          if (!s) {
            const uidLower = String(uid || '').trim().toLowerCase()
            const matches = sd.staff.filter((x: any) =>
              x.username === uid ||
              (x.email && String(x.email).trim().toLowerCase() === uidLower) ||
              x.phone === uid ||
              String(x.phone || '').replace(/\D/g, '').slice(-10) === String(phone || '').replace(/\D/g, '').slice(-10))
            const rank = (m: any) => {
              if (/manager/i.test(m.role || '') || /manager/i.test(m.designation || '')) return 0
              if (/supervisor/i.test(m.role || '')) return 1
              return 2
            }
            matches.sort((a: any, b: any) => rank(a) - rank(b))
            s = matches[0]
          }
          if (s) {
            let isMgr = /manager/i.test(s.designation || '') || /^manager$/i.test(s.role || '')
            // Agency contact person is the manager even if staff role wasn't set
            if (!isMgr && s.agency_id != null) {
              try {
                const ad = await fetch('/api/agencies').then((r) => r.json())
                const ag = (ad.agencies || []).find((a: any) => a.id === s.agency_id)
                if (ag?.contact_person && ag.contact_person.trim().toLowerCase() === (s.name || '').trim().toLowerCase()) isMgr = true
              } catch {}
            }
            const roleLabel = (() => {
              if (isMgr) return 'Agency Manager'
              if (/supervisor/i.test(s.role || '') || /supervisor/i.test(s.designation || '')) return 'Agency Supervisor'
              return 'Field Staff'
            })()
            setMyZones(Array.isArray(s.zones) ? s.zones : String(s.zones || '').split(',').map((z: string) => z.trim()).filter(Boolean))
            setMe({ name: s.name, role: roleLabel, agency: s.agency_name || '', agencyId: s.agency_id ?? null })
          } else if (d?.user?.name) {
            setMe({ name: d.user.name, role: d.user.role || '', agency: '', agencyId: null })
          }
        }
      }).catch(() => {})
    }).catch(() => {})
  }, [])
  // Zone options for staff assignment: agency's zones, else all active zones
  useEffect(() => {
    fetch('/api/zones').then((r) => r.json()).then((d) => {
      const all = (d.zones || []).filter((z: any) => z.status !== 'Inactive').map((z: any) => z.name).filter(Boolean)
      if (me.agencyId == null) { setStaffZoneOptions(all); return }
      fetch('/api/agencies').then((r) => r.json()).then((ad) => {
        const ag = (ad.agencies || []).find((a: any) => a.id === me.agencyId)
        const az = Array.isArray(ag?.zones) ? ag.zones : String(ag?.zones || '').split(',').map((z: string) => z.trim()).filter(Boolean)
        setStaffZoneOptions(az.length ? az : all)
      }).catch(() => setStaffZoneOptions(all))
    }).catch(() => {})
  }, [me.agencyId])
  // Sync React Query data to local state
  useEffect(() => {
    if (dbComplaints.length) {
      setComplaints(dbComplaints.map((c: any) => ({
        id: c.id, date: new Date(c.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
        title: c.title || (c.description || '').slice(0, 60) || 'Complaint', description: c.description || '',
        status: c.status === 'COMPLETED' || c.status === 'RESOLVED' ? 'COMPLETED' : 'PENDING',
        completionTime: c.resolved_at ? 'Resolved' : undefined,
        location: c.sub_area ? c.zone + ' - ' + c.sub_area : c.zone || '—', subArea: c.sub_area || '',
        campus: 'Bharat Mandapam', service: c.service || c.complaint_type || 'General',
        agency: c.agency_name || me.agency || '—', dueDate: c.dueDate || c.due_date || '—', officialName: c.official_name || '',
        photo: c.photo_url || null,
        photos: (() => {
          try {
            const p = typeof c.photos === 'string' ? JSON.parse(c.photos) : c.photos
            if (Array.isArray(p) && p.length) return p
            if (c.photo_url) return [c.photo_url]
            return []
          } catch {
            return c.photo_url ? [c.photo_url] : []
          }
        })(),
        priority: c.priority || 'HIGH', reportedBy: c.reporter_name || 'Citizen', reporterRole: c.reported_by || 'ITPO Official',
        publicId: c.public_id, agencyId: c.agency_id ?? null, resolvedAt: c.resolved_at, createdAt: c.created_at, zone: c.zone
      })))
    }
  }, [dbComplaints, me.agency])

  useEffect(() => {
    if (dbStaff.length) {
      const mapped = dbStaff.map((m: any) => ({
        id: m.employee_id || 'SFM-'+m.id, dbId: m.id, agencyDbId: m.agency_id ?? null,
        name: m.name, role: m.role, designation: m.designation || m.role, username: m.username || '', phone: m.phone || '', email: m.email || '',
        agency: m.agency_name || agencyName, zones: m.zones || [], shift: m.shift || 'No Shift',
        status: m.status === 'Active' ? 'Active' : 'Pending'
      }))
      setStaffMembers(mapped)
    }
  }, [dbStaff, agencyName])
  const [zoneModalOpen, setZoneModalOpen] = useState(false)
  const [overviewTab, setOverviewTab] = useState<'all' | 'pending' | 'completed'>('all')
  const [showComplaintForm, setShowComplaintForm] = useState(false)
  // selectedComplaintId declared below with complaint history state
const [attendanceOpen, setAttendanceOpen] = useState(false)
const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([])
const [activeView, setActiveView] = useState<'overview' | 'complaints' | 'staff' | 'reports'>('overview')
const [navOpen, setNavOpen] = useState(false)
const [navCollapsed, setNavCollapsed] = useState(false)
const [navTip, setNavTip] = useState<{ label: string; top: number } | null>(null)
const [editingStaff, setEditingStaff] = useState<any>(null)
const [userRole, setUserRole] = useState<'manager' | 'supervisor'>('manager')
const [sessionRole, setSessionRole] = useState('')
const isAdminViewer = sessionRole === 'Admin'
const [staffSearch, setStaffSearch] = useState('')
const [staffRoleFilter, setStaffRoleFilter] = useState<'all' | 'supervisor' | 'fieldStaff'>('all')
const [staffStatusFilter, setStaffStatusFilter] = useState<'all' | 'active' | 'pending'>('all')
const [copiedStaffId, setCopiedStaffId] = useState<string | null>(null)
const [supervisorFormOpen, setSupervisorFormOpen] = useState(false)
const [fieldStaffFormOpen, setFieldStaffFormOpen] = useState(false)

  const handleLogout = () => {
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
    localStorage.removeItem('isLoggedIn')
    localStorage.removeItem('userRole')
    router.push('/')
  }

  const [complaints, setComplaints] = useState<any[]>([])

  const [complaintHistory, setComplaintHistory] = useState<{ [key: number]: { action: string; timestamp: string; by: string }[] }>({})
  const [selectedComplaintId, setSelectedComplaintId] = useState<number | null>(null)

  const handleComplaintStatus = (id: number, status: 'PENDING' | 'COMPLETED') => {
    const now = new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    const by = displayName + ' (' + displayRole + ')'
    const action = status === 'COMPLETED' ? 'Complaint Closed / Completed' : 'Complaint Reopened'
    fetch('/api/complaints', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status, actor: by, role: displayRole }) }).catch(() => {})
    const completionTime = status === 'COMPLETED' ? `Completed on ${now}` : undefined
    setComplaints((prev) => prev.map((c) => (c.id === id ? { ...c, status, completionTime } : c)))
    setComplaintHistory((prev) => ({ ...prev, [id]: [...(prev[id] || []), { action, timestamp: now, by }] }))
    logActivity(displayName, displayRole, action, `Complaint #${id}`)
    toast(`Complaint #${id} ${status === 'COMPLETED' ? t('closedSuccessfully') : t('reopenedSuccessfully')}`, status === 'COMPLETED' ? 'success' : 'info')
  }

  // Agency users see only their own agency's complaints; admin/ITPO see all.
  // When the staff record has no agency_id, fall back to agency-name matching
  // (or unassigned complaints only) so other agencies' complaints never leak.
  let scopedComplaints: any[] = []
  if (me.agencyId != null) {
    scopedComplaints = complaints.filter((c) => c.agencyId === me.agencyId || (c.agencyId == null && c.agency === me.agency))
  } else if (sessionRole === 'Admin') {
    scopedComplaints = complaints
  } else {
    scopedComplaints = complaints.filter((c) => c.agencyId == null || (me.agency && c.agency === me.agency))
  }
  const activeComplaint = selectedComplaintId != null ? scopedComplaints.find((c) => c.id === selectedComplaintId) || null : null

  const filteredComplaints = scopedComplaints.filter((c) => {
    const q = headerSearch.trim().toLowerCase()
    const matchSearch = !q || [c.title, c.description, c.zone, c.service, c.agency, c.reportedBy].some((v) =>
      String(v || '').toLowerCase().includes(q)
    )
    const matchTab = overviewTab === 'all' ? true : overviewTab === 'pending' ? c.status === 'PENDING' : c.status === 'COMPLETED'
    return matchSearch && matchTab
  })

  const pendingBadge = scopedComplaints.filter((c) => c.status !== 'COMPLETED' && c.status !== 'RESOLVED').length
  const navItems = [
    { id: 'overview', label: t('overview'), icon: 'grid' },
    { id: 'complaints', label: t('allComplaintsTitle'), icon: 'clipboard', badge: pendingBadge > 0 ? String(pendingBadge) : undefined },
    { id: 'staff', label: t('fieldStaff'), icon: 'users' },
    { id: 'reports', label: t('reports'), icon: 'chart' },
  ]

  const NavIcon = ({ name }: { name: string }) => {
    const common = 'w-[18px] h-[18px] shrink-0'
    if (name === 'grid') return <svg className={common} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M4 6h6v6H4V6zm10 0h6v6h-6V6zM4 16h6v4H4v-4zm10 0h6v4h-6v-4z" /></svg>
    if (name === 'clipboard') return <svg className={common} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
    if (name === 'users') return <svg className={common} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
    return <svg className={common} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
  }

  const handleMarkAttendance = (record: AttendanceRecord) => {
    setAttendanceRecords((prev) => [record, ...prev.filter((r) => r.staffId !== record.staffId)])
    fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    }).catch(() => {})
    logActivity(displayName, displayRole, 'Attendance Marked', record.staffName + ' · ' + record.timestamp)

    toast(t('attendanceMarked'), 'success')
  }
  const [staffMembers, setStaffMembers] = useState<any[]>([])

  const canManage = me.role === 'Agency Manager' || sessionRole === 'Admin'
  const isManager = canManage && userRole === 'manager'
  const displayName = me.name || 'User'
  const displayRole = me.role || (sessionRole === 'Admin' ? 'Admin' : 'Agency Manager')
  const staffOptions: StaffOption[] = staffMembers.length
    ? [...staffMembers].sort((a, b) => (a.name === me.name ? -1 : b.name === me.name ? 1 : 0)).map((m, i) => ({
        id: m.dbId || i + 1,
        name: m.name,
        zone: m.zones?.[0] || 'All Zones',
        phone: m.phone || '',
        agency: m.agency || agencyName,
      }))
    : []

  // Load today's attendance from DB (survives refresh)
  useEffect(() => {
    fetch('/api/attendance?format=json').then((r) => r.json()).then((d) => {
      if (!d.ok || !d.records) return
      const todayStr = new Date().toDateString()
      const mine = d.records.filter((r: any) => {
        const dt = new Date(r.dateTime)
        if (isNaN(dt.getTime()) || dt.toDateString() !== todayStr) return false
        return !me.name || r.staffName?.toLowerCase() === me.name.toLowerCase()
      })
      setAttendanceRecords(mine.map((r: any, i: number) => ({
        staffId: Number(r.staffId) || i + 1,
        staffName: r.staffName,
        zone: r.zone || '',
        timestamp: r.dateTime,
        gps: r.gps || null,
        photo: mediaUrl(r.photoFile) || null,
      })))
    }).catch(() => {})
  }, [me.agency])

  const handleAddSupervisor = (data: SupervisorFormData) => {
    setStaffMembers((prev) => [{
      id: data.employeeId || `SFM-${Math.floor(1000 + Math.random() * 9000)}`,
      name: data.fullName,
      role: 'Supervisor',
      designation: data.designation,
      username: data.username,
      phone: data.mobile,
      email: data.email || '',
      agency: agencyName,
      zones: [data.zone],
      shift: 'No Shift',
      status: 'Pending',
    }, ...prev])
    logActivity(displayName, displayRole, 'Supervisor Added', `${data.fullName} · ${data.designation} · ${data.zone}`)

    toast(t('supervisorAdded'), 'success')
    fetch('/api/staff', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: data.fullName, role: 'Supervisor', designation: data.designation, username: data.username, phone: data.mobile, email: data.email || '', employeeId: data.employeeId, zones: [data.zone], status: 'Pending', agencyId: me.agencyId ?? 1 }) }).catch(() => {})
  }

  const handleAddFieldStaff = (data: FieldStaffFormData) => {
    setStaffMembers((prev) => [{
      id: data.employeeId || `SFM-${Math.floor(1000 + Math.random() * 9000)}`,
      name: data.fullName,
      role: 'Field Staff',
      designation: data.designation,
      username: data.username,
      phone: data.mobile,
      email: data.email || '',
      agency: agencyName,
      zones: [data.zone],
      shift: 'No Shift',
      status: 'Pending',
    }, ...prev])
    logActivity(displayName, displayRole, 'Field Staff Added', `${data.fullName} · ${data.designation} · ${data.zone}`)

    toast(t('fieldStaffAdded'), 'success')
    fetch('/api/staff', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: data.fullName, role: 'Field Staff', designation: data.designation, username: data.username, phone: data.mobile, email: data.email || '', employeeId: data.employeeId, zones: [data.zone], status: 'Pending', agencyId: 1 }) }).catch(() => {})
  }
  const agencyStaff = staffMembers.filter((m) => me.agencyId == null || m.agencyDbId == null || m.agencyDbId === me.agencyId)
  const isSupervisorRole = (m: any) => /supervisor|manager|head|operations/i.test(`${m.role} ${m.designation}`) && !/field/i.test(m.role)
  const filteredStaff = agencyStaff.filter((m) => {
    const q = staffSearch.trim().toLowerCase()
    const matchQ = !q || [m.name, m.id, m.username, m.designation, m.phone, m.zones.join(' ')].some((v) => v.toLowerCase().includes(q))
    const matchRole = staffRoleFilter === 'all'
      || (staffRoleFilter === 'supervisor' ? isSupervisorRole(m) : !isSupervisorRole(m))
    const matchStatus = staffStatusFilter === 'all' || (staffStatusFilter === 'active' ? m.status === 'Active' : m.status === 'Pending')
    return matchQ && matchRole && matchStatus
  })
  const supCount = agencyStaff.filter(isSupervisorRole).length
  const fieldCount = agencyStaff.length - supCount
  const activeCount = agencyStaff.filter((m) => m.status === 'Active').length
  const pendingCount = agencyStaff.filter((m) => m.status === 'Pending').length

  // Real zone distribution + resolution stats from loaded complaints
  const zoneColorPalette = ['#0e4c5e', '#0f766e', '#1b8f84', '#12786f', '#0d9488', '#14b8a6']
  const zoneCounts = (() => {
    const m = new Map<string, number>()
    filteredComplaints.forEach((c: any) => { const z = c.zone || 'Unassigned'; m.set(z, (m.get(z) || 0) + 1) })
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
      .map(([z, v], i) => ({ zone: z, count: v, color: zoneColorPalette[i % zoneColorPalette.length] }))
  })()
  const zoneMax = Math.max(1, ...zoneCounts.map((z) => z.count))
  const resolvedComplaints = filteredComplaints.filter((c: any) => c.status === 'COMPLETED' || c.status === 'RESOLVED')
  const avgResolutionHours = (() => {
    const times = resolvedComplaints.map((c: any) => {
      const cr = c.createdAt ? new Date(c.createdAt).getTime() : NaN
      const rs = c.resolvedAt ? new Date(c.resolvedAt).getTime() : NaN
      return isFinite(cr) && isFinite(rs) && rs >= cr ? (rs - cr) / 3600000 : NaN
    }).filter((n) => isFinite(n))
    return times.length ? times.reduce((a, b) => a + b, 0) / times.length : null
  })()
  const slaCompliance = (() => {
    let onTime = 0, total = 0
    resolvedComplaints.forEach((c: any) => {
      const due = c.dueDate && c.dueDate !== '—' ? new Date(c.dueDate).getTime() : NaN
      const res = c.resolvedAt ? new Date(c.resolvedAt).getTime() : NaN
      if (isFinite(due) && isFinite(res)) { total++; if (res <= due) onTime++ }
    })
    return total ? Math.round((onTime / total) * 100) : null
  })()
  return (
    
      <div className="admin-shell min-h-screen flex bg-[#f3f5f8]">
      <DocumentTitle title={t('agencyPortal')} />
      {/* Sidebar - same theme as main dashboard */}
      {navOpen && <div className="fixed inset-0 bg-black/40 z-30 md:hidden" onClick={() => setNavOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 w-[270px] bg-[#0b3c4a] text-white flex flex-col transform transition-transform duration-200 ${navOpen ? 'translate-x-0' : '-translate-x-full'} md:sticky md:top-0 md:bottom-auto md:left-auto md:h-screen md:self-start md:translate-x-0 ${navCollapsed ? 'md:w-[96px]' : 'md:w-[248px]'} md:shrink-0`}>
        <div className={`flex items-center gap-1.5 px-3 pt-3.5 pb-2 ${navCollapsed ? 'md:px-1.5 md:justify-center' : ''}`}>
          <div className={`bg-white rounded-lg px-2 py-1.5 shadow-sm ${navCollapsed ? 'md:px-1' : ''}`}>
            <img src="https://vigpl.com/bm360_dark_logo.png" alt="BM360 Bharat Mandapam" className="h-8 w-auto" />
          </div>
          <button onClick={() => setNavCollapsed(!navCollapsed)} className="hidden md:flex p-1 text-[#9ec3d0] hover:text-white shrink-0" title={t('toggleSidebar')}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={navCollapsed ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7'} /></svg>
          </button>
          <button onClick={() => setNavOpen(false)} className="md:hidden ml-auto p-1.5 text-[#9ec3d0] hover:text-white hover:bg-white/10 rounded-lg" title={t('closeMenu')}>
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        <div className="px-3 pt-2">
          <div className="w-full flex items-center gap-2.5 rounded-xl bg-[#0e4c5e] px-2.5 py-2">
            <span className="w-8 h-8 rounded-lg bg-[#14586a] flex items-center justify-center">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
            </span>
            <span className={`flex-1 min-w-0 ${navCollapsed ? 'md:hidden' : ''}`}>
              <span className="block text-[13px] font-semibold leading-tight">{agencyName}</span>
              <span className="block text-[10px] text-[#9ec3d0] leading-tight mt-0.5">BM360 · {t('agencyPortal')}</span>
            </span>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto sidebar-scroll px-3 pt-3 pb-2">
          <p className={`px-2 pb-1.5 text-[10px] font-semibold tracking-[0.14em] text-[#7f9eab] ${navCollapsed ? 'md:hidden' : ''}`}>{t('complaints')}</p>
          <nav className="space-y-0.5">
            {navItems.map((item) => {
              const active = item.id === activeView
              return (
                <button
                  key={item.id}
                  onClick={() => { setActiveView(item.id as 'overview' | 'complaints' | 'staff' | 'reports'); setNavOpen(false) }}
                  onMouseEnter={(e) => { if (navCollapsed) { const r = e.currentTarget.getBoundingClientRect(); setNavTip({ label: item.label, top: r.top + r.height / 2 }) } }}
                  onMouseLeave={() => setNavTip(null)}
                  className={`w-full flex items-center gap-2.5 px-3 py-[9px] rounded-lg text-[13px] text-left ${
                    active ? 'bg-[#1b8f84] text-white font-medium shadow-sm' : 'text-[#d5e6ec] hover:bg-white/5'
                  }`}
                >
                  <NavIcon name={item.icon} />
                  <span className={`flex-1 leading-tight ${navCollapsed ? 'md:hidden' : ''}`}>{item.label}</span>
                  {item.badge && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#e11d48] text-white text-[10px] font-bold flex items-center justify-center">{item.badge}</span>
                  )}
                </button>
              )
            })}
          </nav>
        </div>

        <div className="px-3.5 py-2.5 border-t border-white/10">
          <div className={`flex items-center justify-between ${navCollapsed ? 'md:justify-center' : ''}`}>
            <span className={`text-[11px] text-[#b7d0d8] ${navCollapsed ? 'md:hidden' : ''}`}>{t('language')}</span>
            <div className="flex items-center rounded-full bg-[#082f3b] p-0.5">
              <button onClick={() => setLanguage('en')} className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${language === 'en' ? 'bg-[#22a35a] text-white' : 'text-[#b7d0d8]'}`}>EN</button>
              <button onClick={() => setLanguage('hi')} className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${language === 'hi' ? 'bg-[#22a35a] text-white' : 'text-[#b7d0d8]'}`}>हिंदी</button>
            </div>
          </div>
        </div>

        <div className="px-3.5 pb-2.5 flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-[#14586a] flex items-center justify-center shrink-0">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
          </div>
          <div className={`min-w-0 flex-1 ${navCollapsed ? 'md:hidden' : ''}`}>
            <p className="text-[13px] font-semibold leading-tight truncate">{displayName}</p>
            <p className="text-[11px] text-[#9ec3d0] leading-tight">{displayRole}</p>
          </div>
          <button onClick={handleLogout} className="text-[#9ec3d0] hover:text-white transition-colors" title={t('logoutTitle')}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
          </button>
        </div>

        <div className="relative mx-3 mb-3 rounded-xl border border-[#1b8f84] bg-[#0c4654] px-3 py-2">
          <p className="text-[9px] font-semibold tracking-[0.12em] text-[#8fb4c0]">{t('operationalZone').toUpperCase()}</p>
          <div className="flex items-center justify-between gap-2 mt-0.5">
            <p className="text-[12px] text-white truncate">{operationalZone}</p>
            <button onClick={() => setZoneModalOpen(true)} className="shrink-0 inline-flex items-center gap-0.5 text-[12px] font-medium text-[#5eead4]">
              {t('change')}
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 9l-7 7-7-7" /></svg>
            </button>
          </div>
        </div>
      </aside>

      {navTip && (
        <div className="hidden md:block fixed z-[70] pointer-events-none" style={{ left: 104, top: navTip.top }}>
          <div className="relative -translate-y-1/2">
            <div className="whitespace-nowrap rounded-lg border border-white/15 bg-[#0b3c4a] px-3 py-1.5 text-[12px] font-medium text-white shadow-xl">
              {navTip.label}
            </div>
            <span className="absolute -right-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 border-r border-t border-white/15 bg-[#0b3c4a]" />
          </div>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-[#e8edf2] px-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-[13px] text-[#6b7280] min-w-0">
            <button onClick={() => setNavOpen(true)} className="md:hidden p-1.5 -ml-1.5 text-[#374151] hover:bg-[#f3f5f8] rounded-lg" title={t('menu')}>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            <svg className="w-4 h-4 hidden sm:block" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
            <img src="https://vigpl.com/bm360_dark_logo.png" alt="BM360" className="h-4 w-auto" />
            <svg className="w-3.5 h-3.5 text-[#9ca3af] hidden sm:block" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 5l7 7-7 7" /></svg>
            <span className="text-[#111827] font-semibold truncate">{t('complaintRegister')}</span>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <button onClick={() => { setNotifOpen(!notifOpen); if (me.agencyId != null) fetch(`/api/notifications?agency_id=${me.agencyId}`).then((r) => r.json()).then((d) => {
                if (!d.ok) return
                const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '')
                const allAccess = myZones.some((z) => /all\s*(zone|campus|complex)/i.test(z))
                const zoneOk = (n: any) => {
                  const nz = String(n.zone || '').trim()
                  if (!nz || /all\s*zone/i.test(nz)) return true
                  if (allAccess || !myZones.length) return true
                  const nn = norm(nz)
                  return myZones.some((z) => { const mz = norm(z); return mz === nn || mz.includes(nn) || nn.includes(mz) })
                }
                const filtered = (d.notifications || []).filter(zoneOk)
                setNotifications(filtered)
                setUnreadNotifs(filtered.filter((n: any) => !n.read).length)
              }).catch(() => {}) }} title={t('notifications')} className="relative p-2 text-[#6b7280] hover:bg-[#f3f5f8] rounded-lg transition-colors">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
                {unreadNotifs > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#e11d48] text-white text-[9px] font-bold flex items-center justify-center">{unreadNotifs > 99 ? '99+' : unreadNotifs}</span>}
              </button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 top-11 z-50 w-[320px] max-w-[90vw] bg-white rounded-xl border border-[#e8edf2] shadow-xl overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-[#eef1f4] flex items-center justify-between">
                      <p className="text-[13px] font-semibold text-[#111827]">{t('notifications')}</p>
                      {unreadNotifs > 0 && <button onClick={() => { fetch('/api/notifications', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ all: true, agencyId: me.agencyId }) }).then(() => setUnreadNotifs(0)) }} className="text-[11.5px] font-semibold text-[#0f766e] hover:underline">{t('markAllRead')}</button>}
                    </div>
                    <div className="max-h-[320px] overflow-y-auto">
                      {notifications.map((n) => (
                        <div key={n.id} className={`px-4 py-2.5 border-b border-[#f3f4f6] last:border-0 ${n.read ? '' : 'bg-[#f0fdfa]/50'}`}>
                          <p className="text-[12.5px] font-semibold text-[#111827]">{n.title}</p>
                          <p className="text-[11.5px] text-[#6b7280] mt-0.5">{n.message}</p>
                          <p className="text-[10.5px] text-[#9ca3af] mt-1">{n.created_at ? new Date(n.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</p>
                        </div>
                      ))}
                      {!notifications.length && <p className="px-4 py-6 text-center text-[12px] text-[#9ca3af]">{t('noNotifications')}</p>}
                    </div>
                  </div>
                </>
              )}
            </div>
            <div className="flex items-center rounded-full border border-[#e5e7eb] p-0.5 bg-white">
              <button onClick={() => setLanguage('en')} className={`px-2.5 py-0.5 rounded-full text-[12px] font-semibold ${language === 'en' ? 'bg-[#22a35a] text-white' : 'text-[#6b7280]'}`}>EN</button>
              <button onClick={() => setLanguage('hi')} className={`px-2.5 py-0.5 rounded-full text-[12px] font-semibold ${language === 'hi' ? 'bg-[#22a35a] text-white' : 'text-[#6b7280]'}`}>हिंदी</button>
            </div>
            <div className="relative hidden md:block">
              <svg className="w-4 h-4 text-[#9ca3af] absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
              <input
                type="text"
                value={headerSearch}
                onChange={(e) => setHeaderSearch(e.target.value)}
                placeholder={t('searchComplaints')}
                className="w-[230px] h-9 pl-9 pr-3 rounded-full bg-[#f8fafc] text-[13px]"
              />
            </div>
            <div className="hidden sm:flex items-center gap-2 pl-1">
              <button
                onClick={() => setZoneModalOpen(true)}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[#e6f7f4] border border-[#b7e4d4] text-[12.5px] font-semibold text-[#0f766e] hover:bg-[#d7f0ea] transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                {t('changeZone')}
              </button>
              <div className="w-8 h-8 rounded-full bg-[#e8eefc] text-[#1d4ed8] text-[11px] font-bold flex items-center justify-center">LL</div>
              <div className="leading-tight">
                <p className="text-[12.5px] font-semibold text-[#111827]">{displayName}</p>
                <p className="text-[11px] text-[#6b7280]">{displayRole}</p>
              </div>
              <button onClick={handleLogout} title={t('logoutTitle')} className="ml-1 p-1.5 text-[#dc2626] hover:bg-[#fef2f2] rounded-lg transition-colors">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {dataLoading ? <SkeletonPage /> : (<>
          {activeView === 'staff' ? (
          <div>
            {/* Staff header */}
            <div className="mb-4 flex items-start justify-between gap-4 flex-wrap">
              <div>
                <h1 className="text-[20px] font-semibold text-[#1f2937] leading-tight">{t('agencyStaffTitle')}</h1>
                <p className="text-[13px] text-[#6b7280] mt-1">{isManager ? t('manageStaffZones') : t('viewOnlyAccess')}</p>
              </div>
              <div className="flex items-center gap-2">
                {canManage && (
                <button onClick={() => setUserRole(isManager ? 'supervisor' : 'manager')} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold rounded-lg border transition-colors ${isManager ? 'bg-[#0e4c5e] text-white border-[#0e4c5e]' : 'bg-white text-[#374151] border-[#e5e7eb] hover:bg-[#f8fafc]'}">
                  {isManager ? t('managerAccess') : t('supervisorAccess')}
                </button>
                )}
                {isManager && (
                  <><button className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium text-[#374151] bg-white border border-[#e5e7eb] rounded-lg hover:bg-[#f8fafc]"><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>{t('refresh')}</button>
                  <button className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium text-[#374151] bg-white border border-[#e5e7eb] rounded-lg hover:bg-[#f8fafc]"><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>{t('exportToExcel')}</button></>
                )}
              </div>
            </div>

            {/* Stat cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-3">
              {([
                { label: t('totalStaff').toUpperCase(), value: staffMembers.length, color: 'text-[#111827]' },
                { label: t('supervisors').toUpperCase(), value: supCount, color: 'text-[#4f46e5]' },
                { label: t('fieldStaff').toUpperCase(), value: fieldCount, color: 'text-[#111827]' },
                { label: t('active').toUpperCase(), value: activeCount, color: 'text-[#16a34a]' },
                { label: t('pending').toUpperCase(), value: pendingCount, color: 'text-[#ea580c]' },
              ]).map((c) => (
                <div key={c.label} className="bg-white rounded-xl border border-[#e8edf2] px-4 py-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                  <p className="text-[11px] font-semibold tracking-[0.04em] text-[#6b7280]">{c.label}</p>
                  <p className={`text-[28px] font-semibold leading-none mt-1.5 ${c.color}`}>{c.value}</p>
                </div>
              ))}
            </div>

            {/* Toolbar */}
            <div className="flex items-center gap-2 mb-3 flex-wrap">
              <div className="relative flex-1 min-w-[200px]">
                <svg className="w-4 h-4 text-[#9ca3af] absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                <input type="text" value={staffSearch} onChange={(e) => setStaffSearch(e.target.value)} placeholder={t('searchStaff')} className="w-full h-9 pl-9 pr-3 rounded-lg bg-white border border-[#e5e7eb] text-[13px]" />
              </div>
              <select value={staffRoleFilter} onChange={(e) => setStaffRoleFilter(e.target.value as 'all' | 'supervisor' | 'fieldStaff')} className="h-9 px-3 bg-white border border-[#e5e7eb] rounded-lg text-[13px] text-[#374151]">
                <option value="all">{t('all')}</option>
                <option value="supervisor">{t('supervisor')}</option>
                <option value="fieldStaff">{t('fieldStaff')}</option>
              </select>
              <select value={staffStatusFilter} onChange={(e) => setStaffStatusFilter(e.target.value as 'all' | 'active' | 'pending')} className="h-9 px-3 bg-white border border-[#e5e7eb] rounded-lg text-[13px] text-[#374151]">
                <option value="all">{t('all')}</option>
                <option value="active">{t('active')}</option>
                <option value="pending">{t('pending')}</option>
              </select>
              {isManager && (
                <>
                <button onClick={() => setFieldStaffFormOpen(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-semibold text-white bg-[#0e4c5e] rounded-lg hover:bg-[#0b3c4a] shadow-sm">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                  {t('addFieldStaff')}
                </button>
                <button onClick={() => setSupervisorFormOpen(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-semibold text-[#0f766e] bg-[#e6f7f4] border border-[#b7e4d4] rounded-lg hover:bg-[#d7f0ea]">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                  {t('addSupervisor')}
                </button>
                </>
              )}
            </div>

            {/* Table */}
            <div className="bg-white rounded-xl border border-[#e8edf2] shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-[#eef1f4]">
                      {[t('staffNumber'), t('staff'), t('id'), t('roleDesignation'), t('username'), t('phone'), t('agency'), t('zones'), t('shift'), t('status'), t('actions')].map((h) => (
                        <th key={h} className="px-3 py-3 text-left text-[11px] font-semibold tracking-[0.04em] text-[#9ca3af] whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStaff.map((m, idx) => {
                      const ini = m.name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
                      return (
                        <tr key={m.id + idx} className="border-b border-[#f3f4f6] last:border-0 hover:bg-[#fafbfc]">
                          <td className="px-3 py-3 text-[12px] text-[#9ca3af]">{idx + 1}</td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-[#0e4c5e] text-white text-[10px] font-bold flex items-center justify-center shrink-0">{ini}</div>
                              <div className={"min-w-0"}><p className="text-[13px] font-semibold text-[#111827] truncate max-w-[120px]">{m.name}</p><p className="text-[10.5px] text-[#9ca3af]">{m.role === 'Supervisor' ? t('directAgencyOps') : t('agencyStaffRole')}</p></div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-[12px] font-medium text-[#374151] whitespace-nowrap">{m.id}</td>
                          <td className="px-3 py-3">
                            <p className="text-[12.5px] font-semibold text-[#111827]">{m.role}</p>
                            <p className="text-[11px] text-[#6b7280]">{m.designation}</p>
                          </td>
                          <td className="px-3 py-3 text-[12px] text-[#0f766e] whitespace-nowrap">{m.username}</td>
                          <td className="px-3 py-3 text-[12.5px] text-[#374151] whitespace-nowrap">{m.phone}</td>
                          <td className="px-3 py-3 text-[12.5px] text-[#374151] whitespace-nowrap">{m.agency}</td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap gap-1 max-w-[180px]">
                              {m.zones.slice(0, 2).map((z) => <span key={z} className="px-1.5 py-0.5 rounded bg-[#f3f4f6] text-[10px] font-medium text-[#4b5563] whitespace-nowrap">{z}</span>)}
                              {m.zones.length > 2 && <span className="px-1.5 py-0.5 rounded bg-[#f3f4f6] text-[10px] font-medium text-[#6b7280]">+{m.zones.length - 2} {t('more')}</span>}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-[12px] text-[#6b7280] whitespace-nowrap">{m.shift}</td>
                          <td className="px-3 py-3">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${m.status === 'Active' ? 'bg-[#e8f8ef] text-[#16a34a]' : 'bg-[#fff7ed] text-[#ea580c]'}`}>{m.status}</span>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              {isManager && (
                                <>
                                  <button title={t('editStaffDetails')} onClick={() => setEditingStaff(m)} className="w-7 h-7 inline-flex items-center justify-center rounded-md border border-[#e5e7eb] bg-white text-[#0f766e] hover:bg-[#e6f7f4] transition-colors">
                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                                  </button>
                                  <button title={t('scheduleShifts')} className="w-7 h-7 inline-flex items-center justify-center rounded-md border border-[#e5e7eb] bg-white text-[#d97706] hover:bg-[#fff7ed] transition-colors">
                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                                  </button>
                                  <button title={t('deleteStaffTitle')} onClick={() => { if (window.confirm(`${t('delete')} ${m.name}?`)) fetch('/api/staff', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: m.dbId }) }).then(() => { setStaffMembers((p) => p.filter((x) => x.dbId !== m.dbId)); logActivity(m.username, displayRole, 'Staff Deleted', m.name) }) }} className="w-7 h-7 inline-flex items-center justify-center rounded-md border border-[#fecaca] bg-white text-[#dc2626] hover:bg-[#fef2f2] transition-colors">
                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                  </button>
                                </>
                              )}
                              {isManager && m.status === 'Pending' && <button onClick={() => { fetch('/api/staff', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: m.dbId, name: m.name, role: m.role, designation: m.designation, username: m.username, phone: m.phone, email: m.email, employeeId: m.id, zones: m.zones, shift: m.shift, status: 'Active', agencyId: 1 }) }).then(() => { setStaffMembers((prev) => prev.map((x) => x.dbId === m.dbId ? { ...x, status: 'Active' } : x)); logActivity(m.username, displayRole, 'Staff Activated', m.name) }) }} className="px-2 py-1 text-[11.5px] font-medium text-[#16a34a] bg-[#e8f8ef] rounded-md hover:bg-[#d7f0ea]">{t('activate')}</button>}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                    {filteredStaff.length === 0 && (
                      <tr><td colSpan={11} className="px-4 py-10 text-center text-[13px] text-[#9ca3af]">{t('noStaffMatch')}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              {!isManager && (
                <div className="px-5 py-3 border-t border-[#eef1f4] bg-[#f8fafc]">
                  <p className="text-[12px] text-[#9ca3af]">{t('supervisorViewReadonly')}</p>
                </div>
              )}
            </div>
          </div>
          ) : (
          <>
          {/* Greeting Header */}
          <div className="mb-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5 w-9 h-9 rounded-full bg-white border border-[#e6ebf0] flex items-center justify-center text-[#1f8f86] shrink-0">
                  <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
                </div>
                <div>
                  <h1 className="text-[20px] font-semibold text-[#1f2937] leading-tight">{t('goodAfternoon')}, {displayName}</h1>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#e6f7f4] text-[#0f766e]">{t('agencyManager')}</span>
                    <span className="text-[#9ca3af]">•</span>
                    <span className="text-[12.5px] text-[#6b7280]">{operationalZone}</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-2 items-stretch sm:items-end sm:shrink-0">
                <div className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#f8fafc] border border-[#e8edf2]">
                  <svg className="w-4 h-4 text-[#0f766e]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  <span className="text-[13px] font-semibold text-[#111827]">{t('dailyAttendance')}</span>
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${attendanceRecords.length ? 'bg-[#e8f8ef] text-[#16a34a]' : 'bg-[#fff7ed] text-[#ea580c]'}`}>
                    {attendanceRecords.length ? `${attendanceRecords.length} ${t('markedToday')}` : t('pending')}
                  </span>
                </div>
                {attendanceRecords.some((r) => r.staffName.toLowerCase() === me.name.toLowerCase()) ? (
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-semibold text-[#16a34a] bg-[#e8f8ef] border border-[#b7e8c8] rounded-lg">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                    {t('attendanceMarked')}
                  </div>
                ) : (
                  <button
                    onClick={() => setAttendanceOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-semibold text-[#0f766e] bg-[#e6f7f4] border border-[#b7e4d4] rounded-lg hover:bg-[#d7f0ea] shadow-sm"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 4v16m8-8H4" /></svg>
                    {t('markAttendance')}
                  </button>
                )}
                <button
                  onClick={() => setShowComplaintForm(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-semibold text-white bg-[#0e4c5e] rounded-lg hover:bg-[#0b3c4a] shadow-sm"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                  {t('newComplaint')}
                </button>
              </div>
            </div>
          </div>

          {attendanceRecords.length > 0 && (
            <div className="mb-4 bg-white rounded-xl border border-[#e8edf2] shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-4">
              <div className="flex items-center gap-2 mb-3">
                <svg className="w-4 h-4 text-[#16a34a]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                <h3 className="text-[13.5px] font-semibold text-[#111827]">{t('dailyAttendance')}</h3>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#e8f8ef] text-[#16a34a]">{attendanceRecords.length} {t('markedToday')}</span>
              </div>
              <div className="space-y-2">
                {attendanceRecords.slice(0, 5).map((r) => {
                  const ini = r.staffName.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
                  return (
                    <div key={r.staffId} className="flex items-center gap-3 px-3 py-2 rounded-lg bg-[#f8fafc] border border-[#e8edf2]">
                      <div className="w-8 h-8 rounded-full bg-[#0e4c5e] text-white text-[10px] font-bold flex items-center justify-center shrink-0">{ini}</div>
                      <div className={"min-w-0 flex-1"}>
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-[12.5px] font-semibold text-[#111827]">{r.staffName}</p>
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#e8f8ef] text-[#16a34a]">{t('markedToday')}</span>
                        </div>
                        <p className="text-[11px] text-[#6b7280] mt-0.5">{r.timestamp}{r.gps ? ` · ${r.gps}` : ''}</p>
                      </div>
                      {r.photo && <img src={r.photo} alt="Attendance" className="w-9 h-9 rounded-lg object-cover border border-[#e8edf2] shrink-0" />}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {activeView === 'overview' && (
          <div className="mb-3">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[15px] font-semibold text-[#111827]">{t('complaintOverview')}</h2>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-0.5 bg-white border border-[#e5e7eb] rounded-lg p-0.5">
                  {(['last7Days', 'today', 'days30', 'allTime'] as const).map((filter) => (
                    <button
                      key={filter}
                      onClick={() => setDateFilter(filter)}
                      className={`px-2.5 py-1 text-[12px] font-medium rounded-md ${
                        dateFilter === filter
                          ? 'bg-[#0e4c5e] text-white'
                          : 'text-[#6b7280] hover:bg-[#f3f5f8]'
                      }`}
                    >
                      {t(filter)}
                    </button>
                  ))}
                </div>
                <button className="p-2 text-[#6b7280] hover:bg-white border border-[#e5e7eb] rounded-lg bg-white">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
                </button>
              </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div onClick={() => setOverviewTab('all')} role="button" className={`bg-white rounded-xl border px-4 py-3.5 flex items-center justify-between shadow-[0_1px_2px_rgba(16,24,40,0.04)] cursor-pointer transition-all ${overviewTab === 'all' ? 'border-[#1b8f84] ring-2 ring-[#1b8f84]/30' : 'border-[#e8edf2] hover:shadow-md'}`}>
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.04em] text-[#6b7280]">{t('totalComplaints').toUpperCase()}</p>
                  <p className="text-[28px] font-semibold text-[#111827] leading-none mt-1.5">{scopedComplaints.length}</p>
                </div>
                <div className="w-10 h-10 rounded-full bg-[#eef2ff] text-[#4f46e5] flex items-center justify-center">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
                </div>
              </div>
              <div onClick={() => setOverviewTab((prev) => (prev === 'pending' ? 'all' : 'pending'))} role="button" className={`bg-white rounded-xl border px-4 py-3.5 flex items-center justify-between shadow-[0_1px_2px_rgba(16,24,40,0.04)] cursor-pointer transition-all ${overviewTab === 'pending' ? 'border-[#1b8f84] ring-2 ring-[#1b8f84]/30' : 'border-[#e8edf2] hover:shadow-md'}`}>
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.04em] text-[#6b7280]">{t('pendingComplaints').toUpperCase()}</p>
                  <p className="text-[28px] font-semibold text-[#ea580c] leading-none mt-1.5">{scopedComplaints.filter((c) => c.status === 'PENDING').length}</p>
                  <p className="text-[11px] text-[#e11d48] mt-1">{t('pastSla')}</p>
                </div>
                <div className="w-10 h-10 rounded-full bg-[#fff7ed] text-[#ea580c] flex items-center justify-center">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                </div>
              </div>
              <div onClick={() => setOverviewTab((prev) => (prev === 'completed' ? 'all' : 'completed'))} role="button" className={`bg-white rounded-xl border px-4 py-3.5 flex items-center justify-between shadow-[0_1px_2px_rgba(16,24,40,0.04)] cursor-pointer transition-all ${overviewTab === 'completed' ? 'border-[#1b8f84] ring-2 ring-[#1b8f84]/30' : 'border-[#e8edf2] hover:shadow-md'}`}>
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.04em] text-[#6b7280]">{t('completedComplaints').toUpperCase()}</p>
                  <p className="text-[28px] font-semibold text-[#16a34a] leading-none mt-1.5">{scopedComplaints.filter((c) => c.status === 'COMPLETED').length}</p>
                  <p className="text-[11px] text-[#9ca3af] mt-1">{t('resolved')}</p>
                </div>
                <div className="w-10 h-10 rounded-full bg-[#e8f8ef] text-[#16a34a] flex items-center justify-center">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                </div>
              </div>
            </div>
          </div>

          )}

          {(activeView === 'overview' || activeView === 'complaints') && (
          <>
          {activeView === 'complaints' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
              {[
                { label: t('totalComplaints').toUpperCase(), value: scopedComplaints.length, cls: 'text-[#111827]' },
                { label: t('pending').toUpperCase(), value: scopedComplaints.filter((c) => c.status === 'PENDING').length, cls: 'text-[#ea580c]' },
                { label: t('completed'), value: scopedComplaints.filter((c) => c.status === 'COMPLETED').length, cls: 'text-[#16a34a]' },
              ].map((s) => (
                <div key={s.label} className="bg-white rounded-xl border border-[#e8edf2] px-4 py-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                  <p className="text-[11px] font-semibold tracking-[0.04em] text-[#6b7280]">{s.label}</p>
                  <p className={`text-[26px] font-bold mt-1 ${s.cls}`}>{s.value}</p>
                </div>
              ))}
            </div>
          )}
          <div className="bg-white rounded-xl border border-[#e8edf2] shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#eef1f4] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-[15px] font-semibold text-[#111827]">{t('allComplaints')}</h3>
                <p className="text-[12px] text-[#9ca3af] mt-0.5">{t('showingComplaints')} {filteredComplaints.length} {t('complaintsCount')}</p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <svg className="w-4 h-4 text-[#9ca3af] absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                  <input
                    type="text"
                    placeholder={t('searchComplaints')}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-64 h-9 pl-9 pr-3 rounded-lg bg-white border border-[#e5e7eb] text-[13px]"
                  />
                </div>
                <select
                  value={agencyFilter}
                  onChange={(e) => setAgencyFilter(e.target.value)}
                  className="h-9 px-3 bg-white border border-[#e5e7eb] rounded-lg text-[13px] text-[#374151]"
                >
                  <option>{t('allAgencies')}</option>
                  <option>{agencyName}</option>
                  <option>BLUSPRING ENTERPRISES LTD.</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-[#eef1f4]">
                    {[t('photo'), t('idDate'), t('complaint'), t('location'), t('service'), t('status'), t('priority'), t('assignedAgency'), t('dueDate'), t('action')].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-[11px] font-semibold tracking-[0.04em] text-[#9ca3af] whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredComplaints.map((complaint) => (
                    <tr
                      key={complaint.id}
                      className="border-b border-[#f3f4f6] last:border-0 hover:bg-[#fafbfc] cursor-pointer"
                      onClick={() => setSelectedComplaintId(complaint.id)}
                    >
                      <td className="px-4 py-3.5">
                        {(complaint.photos && complaint.photos.length > 0) ? (
                          <div className="flex items-center">
                            {complaint.photos.slice(0, 4).map((p: string, i: number) => (
                              <a key={i} href={p} target="_blank" rel="noreferrer" title={`Photo ${i + 1} of ${complaint.photos.length}`} onClick={(e) => e.stopPropagation()} className={`relative ${i > 0 ? '-ml-2' : ''}`} style={{ zIndex: 4 - i }}>
                                <img src={p} alt={`Evidence ${i + 1}`} className="w-11 h-11 rounded-lg object-cover border-2 border-white shadow-sm" />
                                <span className={`absolute bottom-0 left-0 right-0 text-center text-[8px] font-bold text-white py-px rounded-b-md ${i === 0 ? 'bg-[#0e4c5e]' : 'bg-[#7c3aed]'}`}>
                                  {i === 0 ? 'ITPO' : String(complaint.agency || complaint.reportedBy || 'AGENCY').slice(0, 6).toUpperCase()}
                                </span>
                              </a>
                            ))}
                            {complaint.photos.length > 4 && <span className="ml-1.5 text-[11px] font-semibold text-[#6b7280]">+{complaint.photos.length - 4}</span>}
                          </div>
                        ) : (
                          <div className="w-11 h-11 bg-[#f3f4f6] rounded-lg flex items-center justify-center border border-[#e8edf2]">
                            <svg className="w-5 h-5 text-[#9ca3af]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-[13.5px] font-semibold text-[#111827]">#{complaint.id}</p>
                        <p className="text-[11.5px] text-[#9ca3af]">{complaint.date}</p>
                      </td>
                      <td className="px-4 py-3.5 max-w-xs">
                        <p className="text-[13px] text-[#111827] mb-1.5">{complaint.title}</p>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          complaint.status === 'COMPLETED' ? 'bg-[#e8f8ef] text-[#16a34a]' :
                          complaint.status === 'PENDING' ? 'bg-[#fff7ed] text-[#ea580c]' :
                          'bg-[#f3f4f6] text-[#6b7280]'
                        }`}>
                          {complaint.status}
                        </span>
                        {complaint.completionTime && (
                          <p className="text-[11px] text-[#9ca3af] mt-1">{complaint.completionTime}</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-[13px] text-[#374151]">{complaint.location}</p>
                        <p className="text-[11.5px] text-[#9ca3af]">{complaint.campus}</p>
                      </td>
                      <td className="px-4 py-3.5 text-[13px] text-[#374151]">{complaint.service}</td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${complaint.status === 'COMPLETED' ? 'bg-[#e8f8ef] text-[#16a34a]' : 'bg-[#fff7ed] text-[#ea580c]'}`}>{complaint.status}</span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${complaint.priority === 'URGENT' ? 'bg-[#fef2f2] text-[#dc2626]' : complaint.priority === 'HIGH' ? 'bg-[#fff7ed] text-[#ea580c]' : 'bg-[#f3f4f6] text-[#6b7280]'}`}>{complaint.priority || 'HIGH'}</span>
                      </td>
                      <td className="px-4 py-3.5 text-[13px] text-[#374151]">{complaint.agency && complaint.agency && complaint.agency !== '—' ? complaint.agency : agencyName}</td>
                      <td className="px-4 py-3.5 text-[13px] text-[#374151]">{complaint.dueDate && complaint.dueDate !== '—' ? complaint.dueDate : '—'}</td>
                      <td className="px-4 py-3.5">
                        <button onClick={(e) => { e.stopPropagation(); setSelectedComplaintId(complaint.id) }} className="inline-flex items-center gap-1 px-2.5 py-1 text-[12px] font-semibold text-white bg-[#0e4c5e] rounded-md hover:bg-[#0b3c4a]">
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                          {t('inspect')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="px-5 py-3 border-t border-[#eef1f4] flex flex-wrap items-center justify-between gap-2">
              <p className="text-[12.5px] text-[#9ca3af]">{t('showingComplaints')} 1–{filteredComplaints.length} / {scopedComplaints.length} {t('complaintsCount')}</p>
              <div className="flex items-center gap-3">
                <select className="h-8 px-2 bg-white border border-[#e5e7eb] rounded-lg text-[12.5px] text-[#374151]">
                  <option>10</option>
                  <option>25</option>
                  <option>50</option>
                </select>
                <span className="text-[12.5px] text-[#9ca3af]">{t('complaintsPerPage')}</span>
                <div className="flex items-center gap-1">
                  <button className="p-1.5 rounded hover:bg-[#f3f5f8] text-[#9ca3af]">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 19l-7-7 7-7" /></svg>
                  </button>
                  {[1, 2, 3, 4, 5].map((page) => (
                    <button
                      key={page}
                      className={`w-7 h-7 rounded-md text-[12.5px] font-medium ${
                        page === 1 ? 'bg-[#0e4c5e] text-white' : 'text-[#6b7280] hover:bg-[#f3f5f8]'
                      }`}
                    >
                      {page}
                    </button>
                  ))}
                  <button className="p-1.5 rounded hover:bg-[#f3f5f8] text-[#9ca3af]">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 5l7 7-7 7" /></svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
          </>
          )}

          {activeView === 'reports' && (
          <div>
            <div className="mb-4">
              <h1 className="text-[20px] font-semibold text-[#1f2937] leading-tight">{t('reportsAnalytics')}</h1>
              <p className="text-[13px] text-[#6b7280] mt-1">{t('complaintStaffPerformance')}</p>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
              {[{ l: t('totalComplaints'), v: String(filteredComplaints.length), c: 'text-[#111827]' }, { l: t('resolved'), v: String(resolvedComplaints.length), c: 'text-[#16a34a]' }, { l: t('avgResolution'), v: avgResolutionHours != null ? `${avgResolutionHours.toFixed(1)}h` : '—', c: 'text-[#111827]' }, { l: t('slaCompliance'), v: slaCompliance != null ? `${slaCompliance}%` : '—', c: 'text-[#0f766e]' }].map((c) => (
                <div key={c.l} className="bg-white rounded-xl border border-[#e8edf2] px-4 py-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                  <p className="text-[11px] font-semibold tracking-[0.04em] text-[#6b7280]">{c.l}</p>
                  <p className={`text-[28px] font-semibold leading-none mt-1.5 ${c.c}`}>{c.v}</p>
                </div>
              ))}
            </div>
            <div className="grid lg:grid-cols-2 gap-3">
              <div className="bg-white rounded-xl border border-[#e8edf2] shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-5">
                <h3 className="text-[14px] font-semibold text-[#111827] mb-4">{t('complaintsByZone')}</h3>
                {zoneCounts.length ? zoneCounts.map(({ zone: z, count: v, color: col }) => (
                  <div key={z} className="mb-3">
                    <div className="flex justify-between text-[12px] mb-1"><span className="text-[#374151] font-medium">{z}</span><span className="text-[#6b7280]">{v}</span></div>
                    <div className="h-2 rounded-full bg-[#f3f4f6]"><div className="h-2 rounded-full" style={{ width: `${(v / zoneMax) * 100}%`, background: col }} /></div>
                  </div>
                )) : <p className="text-[12.5px] text-[#9ca3af] text-center py-6">No complaints yet</p>}
              </div>
              <div className="bg-white rounded-xl border border-[#e8edf2] shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-5">
                <h3 className="text-[14px] font-semibold text-[#111827] mb-4">{t('staffSummary')}</h3>
                {[{l: t('activeSupervisors'), v: supCount, col: '#4f46e5'}, {l: t('fieldStaff'), v: fieldCount, col: '#0e4c5e'}, {l: t('pendingActivation'), v: pendingCount, col: '#ea580c'}, {l: t('zonesCovered'), v: new Set(staffMembers.flatMap((m) => m.zones)).size, col: '#16a34a'}].map((item) => (
                  <div key={item.l} className="flex items-center justify-between py-2.5 border-b border-[#f3f4f6] last:border-0">
                    <span className="text-[13px] text-[#374151]">{item.l}</span>
                    <span className="text-[15px] font-semibold" style={{ color: item.col }}>{item.v}</span>
                  </div>
                ))}
                <div className="mt-4 pt-4 border-t border-[#eef1f4]">
                  <p className='text-[12px] text-[#9ca3af]'>{t('reportsNote')}</p>
                </div>
              </div>
            </div>
          </div>
          )}
          </>
          )}
          </>)}
        </main>
      </div>
      <RegisterComplaintModal open={showComplaintForm} onClose={() => setShowComplaintForm(false)} source="agency" agencyId={me.agencyId} reporterName={me.name || t('agencyStaffRole')} />
      <ComplaintDetailsModal
        open={activeComplaint != null}
        complaint={activeComplaint}
        history={activeComplaint ? complaintHistory[activeComplaint.id] || [] : []}
        onStatusChange={activeComplaint ? (status) => handleComplaintStatus(activeComplaint.id, status) : undefined}
        onClose={() => setSelectedComplaintId(null)}
      />
      <ZoneSelectModal
        open={zoneModalOpen}
        onClose={() => setZoneModalOpen(false)}
        currentZone={operationalZone}
        allowedZones={myZones}
        onConfirm={(zone) => { const z = zone === 'All Campus Zones (Entire Complex)' ? 'All Campus' : zone; setOperationalZone(z); setZoneModalOpen(false); logActivity(displayName, displayRole, 'Zone Switched', z); toast(t('zoneSwitchedTo') + ' ' + z, 'info') }}
      />
      <AddSupervisorModal
        open={supervisorFormOpen}
        onClose={() => setSupervisorFormOpen(false)}
        agencyName={agencyName}
        onSubmit={handleAddSupervisor}
      />
      <AddFieldStaffModal
        open={fieldStaffFormOpen}
        onClose={() => setFieldStaffFormOpen(false)}
        agencyName={agencyName}
        supervisors={staffMembers.filter((m) => m.role === 'Supervisor').map((m) => ({ name: m.name, username: m.username }))}
        onSubmit={handleAddFieldStaff}
      />
      <AttendanceModal
        open={attendanceOpen}
        onClose={() => setAttendanceOpen(false)}
        staff={staffOptions.filter((s) => s.name.toLowerCase() === me.name.toLowerCase())}
        markedIds={attendanceRecords.map((r) => r.staffId)}
        onMark={handleMarkAttendance}
      />
      <StaffEditModal
        open={editingStaff != null}
        staff={editingStaff ? { id: editingStaff.dbId, name: editingStaff.name, role: editingStaff.role, designation: editingStaff.designation, phone: editingStaff.phone, email: editingStaff.email, username: editingStaff.username, zones: editingStaff.zones, shift: editingStaff.shift, status: editingStaff.status, agencyId: me.agencyId } : null}
        zones={staffZoneOptions}
        onClose={() => setEditingStaff(null)}
        onSaved={() => window.location.reload()}
      />
    </div>
  )
}
