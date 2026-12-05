import React, { useState, useEffect, useCallback } from 'react'
import {
  View, Text, ScrollView, TouchableOpacity, TextInput, Image,
  RefreshControl, StyleSheet, Alert, Modal,
} from 'react-native'
import * as Location from 'expo-location'
import { DashboardShell } from '../components/DashboardShell'
import { Card, Button, Input, Badge, StatCard, EmptyState, AppModal, Toast, PhotoGallery } from '../components/ui'
import { QRScanner } from '../components/QRScanner'
import { api, photoUrl, uriToDataUrl } from '../lib/api'
import { useServiceOptions } from '../lib/useServices'
import { colors, spacing } from '../lib/theme'
import { useAuth } from '../lib/auth'
import { Ionicons } from '@expo/vector-icons'
import * as ImagePicker from 'expo-image-picker'

type Tab = 'complaints' | 'attendance' | 'profile'
const TABS = [
  { key: 'complaints', label: 'Complaints', icon: 'chatbox-ellipses-outline' as const },
  { key: 'attendance', label: 'Attendance', icon: 'calendar-outline' as const },
  { key: 'profile', label: 'Profile', icon: 'person-outline' as const },
]

const SERVICES = ['Housekeeping', 'Electrical', 'Plumbing', 'HVAC', 'Civil', 'Pest Control', 'Other']
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']

export default function AgencyDashboard() {
  const { session } = useAuth()
  const [tab, setTab] = useState<Tab>('complaints')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [complaints, setComplaints] = useState<any[]>([])
  const [staff, setStaff] = useState<any[]>([])
  const [zones, setZones] = useState<any[]>([])
  const [agencies, setAgencies] = useState<any[]>([])
  const [notifications, setNotifications] = useState<any[]>([])
  const [attendance, setAttendance] = useState<any[]>([])
  const [me, setMe] = useState<any>({ name: session?.name || '', role: 'Agency Manager', agency: '', agencyId: session?.agencyId ?? null, zones: [] as string[] })
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' | 'info' } | null>(null)
  const [detail, setDetail] = useState<any>(null)
  const [showForm, setShowForm] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [myZones, setMyZones] = useState<string[]>([])
  const [currentZone, setCurrentZone] = useState('')
  const [dateFilter, setDateFilter] = useState('Last 7 Days')
  const [zonePicker, setZonePicker] = useState(false)
  const [showQRScanner, setShowQRScanner] = useState(false)
  const [qrScannedZone, setQrScannedZone] = useState('')

  const showToast = (msg: string, type: 'success' | 'error' | 'info' = 'success') => setToast({ msg, type })

  const load = useCallback(async () => {
    try {
      const [c, s, z, a, n, at] = await Promise.all([
        api.get('/api/complaints').catch(() => ({ complaints: [] })),
        api.get('/api/staff').catch(() => ({ staff: [] })),
        api.get('/api/zones').catch(() => ({ zones: [] })),
        api.get('/api/agencies').catch(() => ({ agencies: [] })),
        api.get('/api/notifications').catch(() => ({ notifications: [] })),
        api.get('/api/attendance').catch(() => ({ records: [] })),
      ])
      setComplaints(c.complaints || [])
      setStaff(s.staff || [])
      setZones(z.zones || [])
      setAgencies(a.agencies || [])
      setNotifications(n.notifications || [])
      setAttendance(at.records || [])

      // Resolve logged-in staff profile (manager detection like web)
      const myStaff = (s.staff || []).filter((x: any) =>
        x.username === session?.uid ||
        String(x.phone || '').replace(/\D/g, '').slice(-10) === String(session?.uid || '').replace(/\D/g, '').slice(-10))
      myStaff.sort((a: any, b: any) =>
        ((/manager/i.test(a.role || '') || /manager/i.test(a.designation || '')) ? 0 : /supervisor/i.test(a.role || '') ? 1 : 2) -
        ((/manager/i.test(b.role || '') || /manager/i.test(b.designation || '')) ? 0 : /supervisor/i.test(b.role || '') ? 1 : 2))
      const st = myStaff[0]
      if (st) {
        let isMgr = /manager/i.test(st.designation || '') || /^manager$/i.test(st.role || '')
        if (!isMgr && st.agency_id != null) {
          const ag = (a.agencies || []).find((x: any) => x.id === st.agency_id)
          if (ag?.contact_person && ag.contact_person.trim().toLowerCase() === (st.name || '').trim().toLowerCase()) isMgr = true
        }
        const roleLabel = isMgr ? 'Agency Manager' : /supervisor/i.test(st.role || '') || /supervisor/i.test(st.designation || '') ? 'Agency Supervisor' : 'Field Staff'
        const zList = Array.isArray(st.zones) ? st.zones : String(st.zones || '').split(',').map((x: string) => x.trim()).filter(Boolean)
        setMyZones(zList)
        setMe({
          name: st.name, role: roleLabel, agency: st.agency_name || '', agencyId: st.agency_id ?? null, zones: zList,
        })
        setCurrentZone(zList.length ? zList[0] : 'All Zones')
      }
    } catch {} finally { setLoading(false); setRefreshing(false) }
  }, [session])

  useEffect(() => { load() }, [load])

  // Agency-scoped complaints with zone filtering based on user role
  const userHasAllZones = me.zones.length === 0 || me.zones.includes('All Zones')
  const myComplaints = complaints.filter((c) =>
    (me.agencyId == null || c.agency_id == null || c.agency_id === me.agencyId || (c.agency_name || '') === me.agency) &&
    (userHasAllZones || (c.zone && me.zones.includes(c.zone)))
  )
  const pending = myComplaints.filter((c) => c.status !== 'COMPLETED' && c.status !== 'RESOLVED')
  const completed = myComplaints.filter((c) => c.status === 'COMPLETED' || c.status === 'RESOLVED')
  // Staff: Manager sees all, Supervisor/Field Staff see only staff in their zones
  const myStaff = staff.filter((s) => {
    const inAgency = me.agencyId == null || s.agency_id === me.agencyId || s.agency_name === me.agency
    if (!inAgency) return false
    if (me.role === 'Agency Manager') return true
    // For supervisor/field staff, filter by zones
    const staffZones = Array.isArray(s.zones) ? s.zones : String(s.zones || '').split(',').map((z: string) => z.trim()).filter(Boolean)
    return userHasAllZones || staffZones.some((z: string) => me.zones.includes(z))
  })
  const myNotifications = notifications.filter((n) =>
    (!n.agency_id || me.agencyId == null || n.agency_id === me.agencyId) &&
    (userHasAllZones || !n.zone || me.zones.includes(n.zone)))

  const filteredComplaints = myComplaints.filter((c) => {
    const q = search.toLowerCase()
    const matchQ = !q || (c.title || '').toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q) || (c.zone || '').toLowerCase().includes(q)
    const matchS = statusFilter === 'All' || (statusFilter === 'Pending' ? c.status !== 'COMPLETED' && c.status !== 'RESOLVED' : c.status === statusFilter)
    return matchQ && matchS
  })

  const slaInfo = (c: any) => {
    const iso = c.dueDateIso || c.due_date
    if (!iso) return null
    const diff = new Date(iso).getTime() - Date.now()
    const hrs = Math.floor(Math.abs(diff) / 3600000)
    const mins = Math.floor((Math.abs(diff) % 3600000) / 60000)
    return { breached: diff < 0, label: diff < 0 ? `BREACHED ${hrs}h ${mins}m` : `${hrs}h ${mins}m left` }
  }

  const completeComplaint = async (c: any, photos: any[]) => {
    try {
      if (photos.length) {
        const fd = new FormData()
        fd.append('id', String(c.id))
        photos.forEach((p) => fd.append('addPhotos', p))
        await api.patch('/api/complaints', fd)
      }
      await api.patch('/api/complaints', { id: c.id, status: 'COMPLETED', actor: me.name, role: me.role })
      showToast('Complaint marked completed')
      setDetail(null); load()
    } catch (e: any) { showToast(e.message || 'Update failed', 'error') }
  }

  const markNotificationRead = async (id: number) => {
    await api.patch('/api/notifications', { id, read: true }).catch(() => {})
    setNotifications((p) => p.map((n) => n.id === id ? { ...n, read: true } : n))
  }
  const markAllRead = async () => {
    await api.patch('/api/notifications', { all: true }).catch(() => {})
    setNotifications((p) => p.map((n) => ({ ...n, read: true })))
  }

  const roleLabel = me.role
  const canManage = roleLabel === 'Agency Manager' || session?.role === 'Admin'

  if (loading) {
    return (
      <DashboardShell title="BM360" role={roleLabel} tabs={TABS} activeTab={tab} onTabChange={(k) => setTab(k as Tab)}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicatorView />
        </View>
      </DashboardShell>
    )
  }

  return (
    <DashboardShell
      title="Agency Dashboard"
      subtitle={`${me.agency || 'My Agency'} • ${roleLabel}`}
      role={roleLabel}
      tabs={TABS} activeTab={tab} onTabChange={(k) => setTab(k as Tab)}
      pendingCount={pending.length}
    >
      {toast && <Toast message={toast.msg} type={toast.type} onHide={() => setToast(null)} />}
      <ScrollView
        style={{ flex: 1 }} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 30 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} tintColor={colors.primary} />}
      >
        {/* User card */}
        <Card style={{ marginBottom: spacing.md }}>
          <Text style={styles.greeting}>Good Afternoon</Text>
          <Text style={styles.userName}>{me.name}</Text>
          <Text style={styles.userRole}>{me.role}</Text>
        </Card>

        {/* Zone selector */}
        <Card style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md }}>
          <View>
            <Text style={styles.label}>Operational Zone</Text>
            <Text style={styles.zoneText}>{currentZone}</Text>
            <Text style={styles.zoneStatus}>Active</Text>
          </View>
          <Button title="Change Zone" variant="outline" onPress={() => setZonePicker(true)} style={{ height: 36 }} />
        </Card>

        {/* QR Scan button */}
        <Button title="Scan Zone QR" icon="qr-code-outline" variant="outline" onPress={() => setShowQRScanner(true)} style={{ marginBottom: spacing.md }} />

        {tab === 'complaints' && (
          <>
            {/* Complaint Management section */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md }}>
              <Text style={styles.sectionTitle}>Complaint Management</Text>
              <View style={styles.badge}><Text style={styles.badgeText}>{pending.length}</Text></View>
            </View>

            {/* Complaint Overview */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md }}>
              <Text style={styles.sectionTitle}>Complaint Overview</Text>
              <Button title="+ New Complaint" icon="add" onPress={() => setShowForm(true)} style={{ height: 36 }} />
            </View>

            {/* Date filters */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
              {['Last 7 Days', 'Today', '30 Days', 'Calendar', 'All'].map((f) => (
                <TouchableOpacity key={f} onPress={() => setDateFilter(f)} style={[styles.filterChip, dateFilter === f && styles.filterChipActive]}>
                  <Text style={[styles.filterText, dateFilter === f && { color: '#fff' }]}>{f}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Summary cards */}
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md }}>
              <Card style={{ flex: 1, padding: spacing.md }}>
                <Text style={styles.summaryLabel}>All</Text>
                <Text style={styles.summaryValue}>{myComplaints.length}</Text>
                <Text style={styles.summarySub}>Total Complaints</Text>
              </Card>
              <Card style={{ flex: 1, padding: spacing.md }}>
                <Text style={styles.summaryLabel}>Needs Action</Text>
                <Text style={styles.summaryValue}>{pending.length}</Text>
                <Text style={styles.summarySub}>Pending Complaints</Text>
              </Card>
              <Card style={{ flex: 1, padding: spacing.md }}>
                <Text style={styles.summaryLabel}>Resolved</Text>
                <Text style={styles.summaryValue}>{completed.length}</Text>
                <Text style={styles.summarySub}>Completed Complaints</Text>
              </Card>
            </View>

            {/* All Complaints */}
            <Text style={styles.sectionTitle}>All Complaints</Text>
            <Text style={styles.zoneText}>{currentZone} • Showing {filteredComplaints.length} of {myComplaints.length} complaints</Text>

            <View style={styles.searchRow}>
              <View style={[styles.inputWrap, { flex: 1 }]}>
                <Ionicons name="search" size={16} color={colors.textMuted} />
                <TextInput value={search} onChangeText={setSearch} placeholder="Search complaints by ID, title, location, officer..." placeholderTextColor={colors.textMuted} style={styles.searchInput} />
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
              {['All', 'Pending', 'Completed'].map((f) => (
                <TouchableOpacity key={f} onPress={() => setStatusFilter(f)} style={[styles.filterChip, statusFilter === f && styles.filterChipActive]}>
                  <Text style={[styles.filterText, statusFilter === f && { color: '#fff' }]}>{f}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {filteredComplaints.map((c) => <ComplaintRow key={c.id} c={c} onPress={() => setDetail(c)} sla={slaInfo(c)} />)}
            {!filteredComplaints.length && <EmptyState icon="chatbox-ellipses-outline" title="No complaints found" />}
          </>
        )}

        {tab === 'attendance' && (
          <AttendanceTab staff={staff} me={me} zones={zones} onDone={() => { showToast('Attendance marked'); load() }} showToast={showToast} />
        )}

        {tab === 'profile' && (
          <Card>
            <Text style={styles.sectionTitle}>Profile</Text>
            <DetailRow label="Name" value={me.name} />
            <DetailRow label="Role" value={me.role} />
            <DetailRow label="Agency" value={me.agency} />
            <DetailRow label="Assigned Zones" value={myZones.join(', ') || 'All Zones'} />
            <Button title="Logout" icon="log-out-outline" variant="danger" onPress={() => { /* handle logout via auth */ }} style={{ marginTop: spacing.md }} />
          </Card>
        )}
      </ScrollView>

      {/* Complaint detail modal */}
      <ComplaintDetailModal
        complaint={detail} visible={!!detail} onClose={() => setDetail(null)}
        onComplete={(photos) => detail && completeComplaint(detail, photos)} showToast={showToast}
        onDelete={(id) => {
          setComplaints(complaints.filter((c) => c.id !== id))
          load()
        }}
      />
      {/* New complaint form */}
      <NewComplaintModal
        visible={showForm} onClose={() => setShowForm(false)}
        zones={zones} agencyId={me.agencyId} me={me} myZones={myZones}
        onCreated={() => { setShowForm(false); showToast('Complaint registered'); load() }}
        showToast={showToast}
      />
      {/* Zone picker */}
      <AppModal visible={zonePicker} onClose={() => setZonePicker(false)} title="Select Zone">
        <ScrollView style={{ maxHeight: 400 }}>
          {me.zones.map((z: string) => (
            <TouchableOpacity key={z} onPress={() => { setCurrentZone(z); setZonePicker(false) }} style={styles.zoneRow}>
              <Text style={styles.itemTitle}>{z}</Text>
              {currentZone === z && <Ionicons name="checkmark-circle" size={18} color={colors.primary} />}
            </TouchableOpacity>
          ))}
          {!me.zones.length && <Text style={styles.itemSub}>All Zones</Text>}
        </ScrollView>
      </AppModal>

      {/* QR Scanner Modal */}
      <Modal visible={showQRScanner} animationType="slide" onRequestClose={() => setShowQRScanner(false)}>
        <QRScanner
          onScan={(data) => {
            // QR code contains zone name or URL
            const zoneName = data.includes('zone=') ? data.split('zone=')[1] : data
            setQrScannedZone(zoneName)
            setCurrentZone(zoneName)
            setShowQRScanner(false)
            showToast(`Zone set to ${zoneName}`)
          }}
          onClose={() => setShowQRScanner(false)}
        />
      </Modal>
    </DashboardShell>
  )
}

function photosOf(c: any): string[] {
  try {
    const p = typeof c.photos === 'string' ? JSON.parse(c.photos) : c.photos
    if (Array.isArray(p) && p.length) return p
  } catch {}
  return c.photo_url ? [c.photo_url] : []
}

function ActivityIndicatorView() {
  return <Text style={{ color: colors.textMuted }}>Loading…</Text>
}

function ComplaintRow({ c, onPress, sla }: { c: any; onPress: () => void; sla?: { breached: boolean; label: string } | null }) {
  const done = c.status === 'COMPLETED' || c.status === 'RESOLVED'
  return (
    <TouchableOpacity onPress={onPress}>
      <Card style={{ borderLeftWidth: 3, borderLeftColor: done ? colors.success : colors.warning }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.itemTitle} numberOfLines={1}>{c.title || c.description?.slice(0, 60) || 'Complaint'}</Text>
            <Text style={styles.itemSub}>{c.zone}{c.sub_area ? ` • ${c.sub_area}` : ''} • {c.service || 'General'}</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
              <Badge text={c.priority || 'MEDIUM'} />
              <Badge text={done ? 'Completed' : 'Pending'} />
              {sla && <Badge text={sla.label} color={sla.breached ? colors.danger : colors.warning} />}
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </View>
      </Card>
    </TouchableOpacity>
  )
}

function ComplaintDetailModal({ complaint, visible, onClose, onComplete, showToast, onDelete }: { complaint: any; visible: boolean; onClose: () => void; onComplete: (photos: any[]) => void; showToast: (m: string, t?: 'success' | 'error' | 'info') => void; onDelete?: (id: number) => void }) {
  const [photos, setPhotos] = useState<any[]>([])
  const [uploading, setUploading] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [tab, setTab] = useState<'details' | 'photos' | 'actions'>('details')
  const [editMode, setEditMode] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [editZone, setEditZone] = useState('')
  const [editService, setEditService] = useState('')
  const [editPriority, setEditPriority] = useState('')

  useEffect(() => {
    setPhotos([])
    setTab('details')
    setEditMode(false)
    if (complaint) {
      setEditTitle(complaint.title || '')
      setEditDesc(complaint.description || '')
      setEditZone(complaint.zone || '')
      setEditService(complaint.service || '')
      setEditPriority(complaint.priority || 'MEDIUM')
    }
  }, [complaint?.id])

  const pickPhotos = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.7 })
    if (!res.canceled && res.assets?.length) {
      const room = 5 - photosOf(complaint).length - photos.length
      const accepted = res.assets.slice(0, Math.max(0, room))
      if (res.assets.length > accepted.length) showToast(`Max 5 photos per complaint`, 'info')
      for (const a of accepted) {
        if (a.fileSize && a.fileSize > 5 * 1024 * 1024) { showToast('Image exceeds 5MB', 'error'); continue }
        photos.push({ uri: a.uri, name: a.fileName || 'photo.jpg', type: a.mimeType || 'image/jpeg' })
      }
      setPhotos([...photos])
    }
  }

  const doComplete = async () => {
    const existing = photosOf(complaint).length
    if (!existing && !photos.length) { showToast('Evidence photo required before completion', 'error'); return }
    setCompleting(true)
    if (photos.length) {
      setUploading(true)
      try {
        const fd = new FormData()
        fd.append('id', String(complaint.id))
        photos.forEach((p) => fd.append('addPhotos', p as any))
        await api.patch('/api/complaints', fd)
      } catch (e: any) { showToast(e.message || 'Photo upload failed', 'error'); setUploading(false); setCompleting(false); return }
      setUploading(false)
    }
    await onComplete([])
    setCompleting(false)
  }

  const changeStatus = async (newStatus: string) => {
    try {
      await api.patch('/api/complaints', { id: complaint.id, status: newStatus, actor: 'Agency', role: 'Agency' })
      showToast(`Status changed to ${newStatus}`)
      onClose()
      onComplete([])
    } catch (e: any) { showToast(e.message || 'Failed to update status', 'error') }
  }

  const saveEdit = async () => {
    try {
      await api.patch('/api/complaints', {
        id: complaint.id,
        edit: true,
        title: editTitle,
        description: editDesc,
        zone: editZone,
        service: editService,
        priority: editPriority,
        status: complaint.status || 'PENDING',
        complaintType: complaint.complaint_type || complaint.complaintType || 'General',
        subArea: complaint.sub_area || complaint.subArea || '',
        dueDate: complaint.dueDateIso || complaint.due_date || '',
        slaMinutes: complaint.sla_minutes ?? 60,
        agencyId: complaint.agency_id ?? complaint.agencyId ?? null,
        agencyName: complaint.agency_name || '',
        actor: 'Agency',
        role: 'Agency',
      })
      showToast('Complaint updated')
      setEditMode(false)
      onClose()
      onComplete([])
    } catch (e: any) { showToast(e.message || 'Failed to update complaint', 'error') }
  }

  const handleDelete = () => {
    Alert.alert(
      'Delete Complaint',
      `Are you sure you want to delete complaint ${complaint.public_id || '#' + complaint.id}? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.del('/api/complaints', { id: complaint.id })
              showToast('Complaint deleted', 'info')
              onDelete?.(complaint.id)
              onClose()
            } catch (e: any) { showToast(e.message || 'Failed to delete', 'error') }
          },
        },
      ]
    )
  }

  if (!visible || !complaint) return null
  const done = complaint.status === 'COMPLETED' || complaint.status === 'RESOLVED'
  const allPhotos = [...photosOf(complaint), ...photos.map((p) => p.uri)]

  return (
    <AppModal visible={visible} onClose={onClose} title={complaint.public_id || `#${complaint.id}`}>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: spacing.md }}>
        <Badge text={done ? 'Completed' : 'Pending'} />
        <Badge text={complaint.priority || 'MEDIUM'} />
        <Badge text={complaint.service || 'General'} />
      </View>
      <View style={{ flexDirection: 'row', marginBottom: spacing.md, backgroundColor: '#fff', borderRadius: 10, padding: 4 }}>
        {(['details', 'photos', 'actions'] as const).map((t) => (
          <TouchableOpacity key={t} onPress={() => setTab(t)} style={{ flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: tab === t ? colors.primary : 'transparent', alignItems: 'center' }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: tab === t ? '#fff' : colors.textSecondary }}>{t === 'details' ? 'Details' : t === 'photos' ? 'Photos ' + String(allPhotos.length) : 'Actions'}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === 'details' ? (
        <>
          {editMode ? (
            <>
              <Input label="Title" value={editTitle} onChangeText={setEditTitle} placeholder="Complaint title" />
              <Input label="Description" value={editDesc} onChangeText={setEditDesc} placeholder="Describe the issue..." multiline />
              <Input label="Zone" value={editZone} onChangeText={setEditZone} placeholder="Zone" />
              <Text style={styles.label}>Service</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.md }}>
                {SERVICES.map((s) => (
                  <TouchableOpacity key={s} onPress={() => setEditService(s)} style={[styles.chip, editService === s && styles.chipActive]}>
                    <Text style={[styles.chipText, editService === s && { color: '#fff' }]}>{s}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.label}>Priority</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: spacing.md }}>
                {PRIORITIES.map((p) => (
                  <TouchableOpacity key={p} onPress={() => setEditPriority(p)} style={[styles.chip, editPriority === p && { backgroundColor: p === 'CRITICAL' || p === 'HIGH' ? colors.danger : p === 'MEDIUM' ? colors.warning : colors.info }]}>
                    <Text style={[styles.chipText, editPriority === p && { color: '#fff' }]}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button title="Save" icon="checkmark" onPress={saveEdit} style={{ flex: 1 }} />
                <Button title="Cancel" variant="outline" onPress={() => setEditMode(false)} style={{ flex: 1 }} />
              </View>
            </>
          ) : (
            <>
              <DetailRow label="Title" value={complaint.title} />
              <DetailRow label="Description" value={complaint.description} />
              <DetailRow label="Zone" value={complaint.zone} />
              <DetailRow label="Sub-area" value={complaint.sub_area} />
              <DetailRow label="Service" value={complaint.service} />
              <DetailRow label="Agency" value={complaint.agency_name} />
              <DetailRow label="Reported By" value={complaint.reported_by || complaint.reporter_name} />
              <DetailRow label="Due Date" value={complaint.dueDate} />
              <DetailRow label="Created" value={complaint.created_at ? new Date(complaint.created_at).toLocaleString() : ''} />
              <Button title="Edit Complaint" icon="create-outline" variant="outline" onPress={() => setEditMode(true)} style={{ marginTop: spacing.sm }} />
            </>
          )}
        </>
      ) : tab === 'photos' ? (
        <>
          <PhotoGallery photos={photosOf(complaint)} photoUrl={(f: string) => photoUrl(f) || f} />
          {photos.map((p, i) => <Image key={'new' + i} source={{ uri: p.uri }} style={styles.photo} resizeMode="cover" />)}
          {!done && (
            <Button title="Add Evidence Photos" icon="camera" variant="outline" onPress={pickPhotos} style={{ marginTop: spacing.sm }} />
          )}
          {done && !allPhotos.length && <Text style={styles.itemSub}>No photos attached</Text>}
        </>
      ) : (
        <>
          <Text style={styles.sectionTitle}>Status Actions</Text>
          {!done && (
            <Button title="Mark Completed (photo required)" icon="checkmark-done" loading={completing || uploading} onPress={doComplete} style={{ marginBottom: spacing.sm }} />
          )}
          {done && (
            <Button title="Reopen Complaint" icon="refresh" variant="outline" onPress={() => changeStatus('PENDING')} style={{ marginBottom: spacing.sm }} />
          )}
          <Button title="Mark In Progress" icon="time" variant="outline" onPress={() => changeStatus('IN_PROGRESS')} style={{ marginBottom: spacing.sm }} />
          <Button title="Mark Resolved" icon="checkmark-circle" variant="outline" onPress={() => changeStatus('RESOLVED')} style={{ marginBottom: spacing.sm }} />

          <Text style={[styles.sectionTitle, { marginTop: spacing.lg }]}>Danger Zone</Text>
          <Button title="Delete Complaint" icon="trash" variant="danger" onPress={handleDelete} />
        </>
      )}
    </AppModal>
  )
}

function DetailRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null
  return (
    <View style={{ marginBottom: spacing.sm }}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  )
}

function NewComplaintModal({ visible, onClose, zones, agencyId, me, myZones, onCreated, showToast }: any) {
  const serviceOptions = useServiceOptions(SERVICES)
  const [title, setTitle] = useState('')
  const [desc, setDesc] = useState('')
  const [zone, setZone] = useState('')
  const [service, setService] = useState('Housekeeping')
  const [priority, setPriority] = useState('MEDIUM')
  const [photos, setPhotos] = useState<any[]>([])
  const [saving, setSaving] = useState(false)
  const [zonePicker, setZonePicker] = useState(false)

  useEffect(() => { if (visible) { setTitle(''); setDesc(''); setZone(''); setService('Housekeeping'); setPriority('MEDIUM'); setPhotos([]) } }, [visible])

  // Only show zones the user is assigned to
  const userHasAllZones = me.zones.length === 0 || me.zones.includes('All Zones')
  const allowedZones = userHasAllZones ? zones : zones.filter((z: any) => me.zones.includes(z.name))

  const pickPhotos = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.7 })
    if (!res.canceled) {
      const ok = res.assets.filter((a: any) => !a.fileSize || a.fileSize <= 5 * 1024 * 1024).slice(0, 5 - photos.length)
      setPhotos([...photos, ...ok.map((a: any) => ({ uri: a.uri, name: a.fileName || 'photo.jpg', type: a.mimeType || 'image/jpeg' }))])
    }
  }

  const submit = async () => {
    if (!desc.trim()) { showToast('Complaint details are required', 'error'); return }
    if (!zone && allowedZones.length) { showToast('Please select a zone', 'error'); return }
    setSaving(true)
    try {
      const photoData = (await Promise.all(photos.map((p) => uriToDataUrl(p.uri).catch(() => null)))).filter(Boolean)
      await api.post('/api/complaints', {
        title: title.trim() || desc.trim().slice(0, 60),
        description: desc.trim(),
        zone, service, priority,
        source: 'Agency', reportedBy: 'Agency', name: me.name,
        agencyId: agencyId || undefined,
        photos: photoData,
      })
      onCreated()
    } catch (e: any) { showToast(e.message || 'Failed to register complaint', 'error') }
    setSaving(false)
  }

  if (!visible) return null
  return (
    <AppModal visible={visible} onClose={onClose} title="Register Complaint">
      <Input label="Title (optional)" value={title} onChangeText={setTitle} placeholder="Short summary" />
      <Input label="Complaint Details *" value={desc} onChangeText={setDesc} placeholder="Describe the issue..." multiline />
      <View style={{ marginBottom: spacing.md }}>
        <Text style={styles.label}>Zone {allowedZones.length ? '*' : ''}</Text>
        <TouchableOpacity onPress={() => setZonePicker(true)} style={styles.selectBox}>
          <Text style={{ color: zone ? colors.text : colors.textMuted, fontSize: 14 }}>{zone || 'Select zone'}</Text>
          <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
        </TouchableOpacity>
      </View>
      <Text style={styles.label}>Service</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.md }}>
        {serviceOptions.map((s) => (
          <TouchableOpacity key={s} onPress={() => setService(s)} style={[styles.chip, service === s && styles.chipActive]}>
            <Text style={[styles.chipText, service === s && { color: '#fff' }]}>{s}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={styles.label}>Priority</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: spacing.md }}>
        {PRIORITIES.map((p) => (
          <TouchableOpacity key={p} onPress={() => setPriority(p)} style={[styles.chip, priority === p && { backgroundColor: p === 'CRITICAL' || p === 'HIGH' ? colors.danger : p === 'MEDIUM' ? colors.warning : colors.info }]}>
            <Text style={[styles.chipText, priority === p && { color: '#fff' }]}>{p}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Button title={'Add Photos ' + String(photos.length)} icon="camera" variant="outline" onPress={pickPhotos} style={{ marginBottom: spacing.md }} />
      {photos.map((p, i) => <Image key={i} source={{ uri: p.uri }} style={[styles.photo, { marginBottom: spacing.sm }]} resizeMode="cover" />)}
      <Button title="Submit Complaint" icon="send" loading={saving} onPress={submit} />

      <AppModal visible={zonePicker} onClose={() => setZonePicker(false)} title="Select Zone">
        <ScrollView style={{ maxHeight: 400 }}>
          {allowedZones.map((z: any) => (
            <TouchableOpacity key={z.id || z.name} onPress={() => { setZone(z.name); setZonePicker(false) }} style={styles.zoneRow}>
              <Text style={styles.itemTitle}>{z.name}</Text>
              {zone === z.name && <Ionicons name="checkmark-circle" size={18} color={colors.primary} />}
            </TouchableOpacity>
          ))}
          {!allowedZones.length && <Text style={styles.itemSub}>No zones available</Text>}
        </ScrollView>
      </AppModal>
    </AppModal>
  )
}

function AttendanceTab({ staff, me, zones, onDone, showToast }: any) {
  const [records, setRecords] = useState<any[]>([])
  const [selStaff, setSelStaff] = useState<any>(null)
  const [selZone, setSelZone] = useState('')
  const [remarks, setRemarks] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [photoBase64, setPhotoBase64] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [location, setLocation] = useState<{ lat: number; lng: number; accuracy: number } | null>(null)
  const [locationError, setLocationError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    api.get('/api/attendance').then((d) => setRecords(d.records || [])).catch(() => {})
  }, [])

  const today = new Date().toDateString()
  const todayRecords = records.filter((r) => new Date(r.marked_at || r.dateTime || r.timestamp).toDateString() === today)

  const getCurrentLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync()
      if (status !== 'granted') {
        setLocationError('Location permission denied')
        return null
      }

      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      })

      setLocation({
        lat: loc.coords.latitude,
        lng: loc.coords.longitude,
        accuracy: loc.coords.accuracy || 0,
      })
      setLocationError(null)
      return {
        lat: loc.coords.latitude,
        lng: loc.coords.longitude,
        accuracy: loc.coords.accuracy || 0,
      }
    } catch (e: any) {
      setLocationError(e.message || 'Failed to get location')
      return null
    }
  }

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync()
    if (!perm.granted) { showToast('Camera permission required', 'error'); return }
    const res = await ImagePicker.launchCameraAsync({ quality: 0.6 })
    if (!res.canceled) {
      const a = res.assets[0]
      setPhoto(a.uri)
      try {
        const blob = await (await fetch(a.uri)).blob()
        const reader = new FileReader()
        reader.onloadend = () => setPhotoBase64(reader.result as string)
        reader.readAsDataURL(blob)
      } catch {}
    }
  }

  const mark = async () => {
    // Validation
    if (!selStaff) {
      showToast('Please select a staff member', 'error')
      return
    }

    const zone = selZone || me.zones?.[0] || ''
    if (!zone) {
      showToast('Please enter or select a zone', 'error')
      return
    }

    setSaving(true)
    setLocationError(null)

    try {
      // Get current location
      const loc = await getCurrentLocation()
      const gpsString = loc ? `${loc.lat},${loc.lng}` : ''
      const accuracy = loc ? `${Math.round(loc.accuracy)}m` : ''

      const staffId = selStaff.id || selStaff.dbId
      if (!staffId) {
        showToast('Invalid staff selection', 'error')
        setSaving(false)
        return
      }

      await api.post('/api/attendance', {
        staffId: staffId,
        staffName: selStaff.name,
        zone: zone,
        timestamp: new Date().toISOString(),
        gps: gpsString,
        accuracy: accuracy,
        photo: photoBase64 || undefined,
        mobile: selStaff.phone || '',
        agency: me.agency || '',
        remarks: remarks || 'Daily attendance check-in',
      })

      showToast('Attendance marked successfully')
      setSelStaff(null)
      setSelZone('')
      setRemarks('')
      setPhoto(null)
      setPhotoBase64(null)
      setLocation(null)
      setRetryCount(0)
      onDone()

      const d = await api.get('/api/attendance').catch(() => ({ records: [] }))
      setRecords(d.records || [])
    } catch (e: any) {
      const errorMsg = e.message || 'Failed to mark attendance'
      showToast(errorMsg, 'error')

      // Retry logic (max 3 retries)
      if (retryCount < 3) {
        setRetryCount(retryCount + 1)
        setTimeout(() => {
          showToast(`Retrying... (${retryCount + 1}/3)`, 'info')
          mark()
        }, 2000)
      } else {
        setRetryCount(0)
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Card>
        <Text style={styles.sectionTitle}>Mark Attendance</Text>
        <TouchableOpacity onPress={() => setPickerOpen(true)} style={styles.selectBox}>
          <Text style={{ color: selStaff ? colors.text : colors.textMuted, fontSize: 14 }}>{selStaff ? selStaff.name : 'Select staff member'}</Text>
          <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
        </TouchableOpacity>
        <Input label="Zone" value={selZone} onChangeText={setSelZone} placeholder={me.zones?.[0] || 'e.g. Hall 1'} />
        <Input label="Remarks" value={remarks} onChangeText={setRemarks} placeholder="Optional notes" />
        {locationError && (
          <Text style={{ color: colors.danger, fontSize: 12, marginBottom: spacing.sm }}>
            {locationError}
          </Text>
        )}
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md }}>
          <Button title={photo ? 'Photo added ✓' : 'Capture Photo'} icon="camera" variant="outline" onPress={takePhoto} style={{ flex: 1 }} />
        </View>
        <Button title="Mark Present" icon="checkmark" loading={saving} onPress={mark} />
      </Card>

      <Text style={styles.sectionTitle}>Today's Records ({todayRecords.length})</Text>
      {todayRecords.map((r: any, i: number) => (
        <Card key={r.id || i} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={[styles.avatar, { backgroundColor: colors.successBg }]}><Ionicons name="checkmark" size={16} color={colors.success} /></View>
          <View style={{ flex: 1, marginLeft: spacing.md }}>
            <Text style={styles.itemTitle}>{r.staff_name || r.staffName}</Text>
            <Text style={styles.itemSub}>{r.zone} • {r.marked_at ? new Date(r.marked_at).toLocaleTimeString() : ''}</Text>
          </View>
          {r.photo_url && <Ionicons name="image" size={18} color={colors.primary} />}
        </Card>
      ))}
      {!todayRecords.length && <EmptyState icon="calendar-outline" title="No attendance today" />}

      <AppModal visible={pickerOpen} onClose={() => setPickerOpen(false)} title="Select Staff">
        <ScrollView style={{ maxHeight: 400 }}>
          {staff.map((s: any) => (
            <TouchableOpacity key={s.id} onPress={() => { setSelStaff(s); setPickerOpen(false) }} style={styles.zoneRow}>
              <View>
                <Text style={styles.itemTitle}>{s.name}</Text>
                <Text style={styles.itemSub}>{s.designation || s.role} • {s.phone}</Text>
              </View>
              {selStaff?.id === s.id && <Ionicons name="checkmark-circle" size={18} color={colors.primary} />}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </AppModal>
    </>
  )
}

const styles = StyleSheet.create({
  greeting: { fontSize: 18, fontWeight: '600', color: colors.text },
  userName: { fontSize: 24, fontWeight: '800', color: colors.tealDark, marginTop: 4 },
  userRole: { fontSize: 14, color: colors.textSecondary, marginTop: 2 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.text, marginBottom: spacing.md, marginTop: spacing.sm },
  searchRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md, alignItems: 'center' },
  inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: spacing.md, height: 42 },
  searchInput: { flex: 1, fontSize: 14, color: colors.text, marginLeft: 8 },
  filterChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, marginRight: 8 },
  filterChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  itemTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  itemSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  itemDate: { fontSize: 11, color: colors.textMuted, marginTop: 4 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 16, fontWeight: '800', color: colors.primaryDark },
  unreadDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.primary, marginTop: 4 },
  hint: { fontSize: 12.5, color: colors.textSecondary, backgroundColor: colors.infoBg, padding: 10, borderRadius: 10, marginBottom: spacing.md },
  detailLabel: { fontSize: 11.5, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase', marginBottom: 2 },
  detailValue: { fontSize: 14, color: colors.text, marginBottom: 4 },
  label: { fontSize: 12.5, fontWeight: '600', color: '#374151', marginBottom: 6 },
  zoneText: { fontSize: 16, fontWeight: '700', color: colors.text },
  zoneStatus: { fontSize: 12, color: colors.success, marginTop: 2 },
  badge: { backgroundColor: colors.danger, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  summaryLabel: { fontSize: 12, color: colors.textSecondary, marginBottom: 4 },
  summaryValue: { fontSize: 20, fontWeight: '800', color: colors.text },
  summarySub: { fontSize: 11, color: colors.textMuted },
  selectBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: spacing.md, height: 46, marginBottom: spacing.md },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  zoneRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  photo: { width: 80, height: 80, borderRadius: 10, marginRight: spacing.sm, marginTop: spacing.sm },
})
