'use client'

import { useMemo, useState } from 'react'
import { useLanguage } from '@/lib/LanguageContext'
import { useToast } from '@/components/Toast'

interface RankingWorker {
  id: number
  name: string
  zone: string
  shift: string
  supervisor: string
  resolved: number
  attended: number
  avgTime: number
  pending: number
  score: number
  eligible: boolean
}

const SUMMARY = {
  eligibleWorkers: 12,
  notEligible: 3,
  resolved: 45,
  attended: 48,
  avgTime: 18.5,
  pending: 3,
  exempted: 1,
}

const WORKERS: RankingWorker[] = [
  { id: 1, name: 'Ramesh Kumar', zone: 'Admin Building', shift: 'Morning', supervisor: 'Shiv Kumar', resolved: 8, attended: 8, avgTime: 12.5, pending: 0, score: 120, eligible: true },
  { id: 2, name: 'Suresh Singh', zone: 'Admin Building', shift: 'Morning', supervisor: 'Shiv Kumar', resolved: 7, attended: 8, avgTime: 15.2, pending: 1, score: 108, eligible: true },
  { id: 3, name: 'Mohan Lal', zone: 'Admin Building', shift: 'Evening', supervisor: 'Amit Verma', resolved: 6, attended: 7, avgTime: 18.8, pending: 1, score: 98, eligible: true },
  { id: 4, name: 'Rajesh Yadav', zone: 'Conference Hall', shift: 'Morning', supervisor: 'Shiv Kumar', resolved: 6, attended: 6, avgTime: 22.1, pending: 0, score: 90, eligible: true },
  { id: 5, name: 'Sunil Kumar', zone: 'Conference Hall', shift: 'Evening', supervisor: 'Amit Verma', resolved: 5, attended: 6, avgTime: 25.4, pending: 1, score: 82, eligible: true },
  { id: 6, name: 'Vijay Singh', zone: 'Parking Area', shift: 'Morning', supervisor: 'Shiv Kumar', resolved: 5, attended: 5, avgTime: 28.3, pending: 0, score: 75, eligible: true },
  { id: 7, name: 'Dinesh Kumar', zone: 'Parking Area', shift: 'Evening', supervisor: 'Amit Verma', resolved: 4, attended: 5, avgTime: 31.2, pending: 1, score: 68, eligible: true },
  { id: 8, name: 'Prakash Das', zone: 'Lobby Area', shift: 'Morning', supervisor: 'Shiv Kumar', resolved: 4, attended: 5, avgTime: 19.6, pending: 1, score: 66, eligible: true },
  { id: 9, name: 'Brijesh Kumar', zone: 'Lobby Area', shift: 'Evening', supervisor: 'Amit Verma', resolved: 3, attended: 5, avgTime: 26.8, pending: 2, score: 55, eligible: true },
  { id: 10, name: 'Amit Sharma', zone: 'Restrooms', shift: 'Morning', supervisor: 'Shiv Kumar', resolved: 3, attended: 4, avgTime: 22.4, pending: 1, score: 52, eligible: true },
  { id: 11, name: 'Vikram Singh', zone: 'Restrooms', shift: 'Evening', supervisor: 'Amit Verma', resolved: 2, attended: 4, avgTime: 29.1, pending: 2, score: 45, eligible: true },
  { id: 12, name: 'Deepak Kumar', zone: 'Common Areas', shift: 'Morning', supervisor: 'Shiv Kumar', resolved: 2, attended: 4, avgTime: 34.5, pending: 2, score: 40, eligible: true },
  { id: 13, name: 'Rahul Verma', zone: 'Common Areas', shift: 'Evening', supervisor: 'Amit Verma', resolved: 1, attended: 3, avgTime: 38.2, pending: 2, score: 30, eligible: false },
  { id: 14, name: 'Sanjay Kumar', zone: 'Outdoor Area', shift: 'Morning', supervisor: 'Shiv Kumar', resolved: 1, attended: 2, avgTime: 42.1, pending: 1, score: 25, eligible: false },
  { id: 15, name: 'Vinod Singh', zone: 'Outdoor Area', shift: 'Evening', supervisor: 'Amit Verma', resolved: 0, attended: 2, avgTime: 0, pending: 2, score: 20, eligible: false },
]

function timeColor(avgTime: number) {
  if (avgTime <= 10) return '#22c55e'
  if (avgTime <= 20) return '#3b82f6'
  if (avgTime <= 30) return '#f59e0b'
  return '#ef4444'
}

function timeBonus(avgTime: number) {
  if (avgTime <= 10) return '+5'
  if (avgTime <= 20) return '+3'
  if (avgTime <= 30) return '+1'
  return '+0'
}

export default function HousekeepingRanking() {
  const { t } = useLanguage()
  const { toast } = useToast()
  const [showScoringRules, setShowScoringRules] = useState(true)
  const [activeTab, setActiveTab] = useState<'daily' | 'register'>('daily')
  const [viewTab, setViewTab] = useState<'daily' | 'weekly' | 'monthly'>('daily')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [eligibilityFilter, setEligibilityFilter] = useState('eligible')
  const [searchQuery, setSearchQuery] = useState('')

  const filteredWorkers = useMemo(() => WORKERS.filter((w) => {
    const q = searchQuery.trim().toLowerCase()
    const matchesSearch = !q ||
      w.name.toLowerCase().includes(q) ||
      String(w.id).includes(q) ||
      w.zone.toLowerCase().includes(q) ||
      w.shift.toLowerCase().includes(q) ||
      w.supervisor.toLowerCase().includes(q)
    const matchesEligibility = eligibilityFilter === 'all' ||
      (eligibilityFilter === 'eligible' && w.eligible) ||
      (eligibilityFilter === 'notEligible' && !w.eligible)
    return matchesSearch && matchesEligibility
  }), [searchQuery, eligibilityFilter])

  const exportCsv = () => {
    const header = 'Rank,Worker,Zone,Shift,Supervisor,Resolved,Attended,Avg Time (min),Pending,Score,Eligible\n'
    const rows = filteredWorkers.map((w, i) =>
      [w.eligible ? i + 1 : 'NE', w.name, w.zone, w.shift, w.supervisor, w.resolved, w.attended, w.avgTime.toFixed(1), w.pending, w.score, w.eligible ? 'Yes' : 'No'].join(',')
    ).join('\n')
    const blob = new Blob([header + rows], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `housekeeping-ranking-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast('Exported successfully')
  }

  const cardCls = 'bg-white rounded-xl border border-[#e8edf2] shadow-[0_1px_2px_rgba(16,24,40,0.04)]'

  return (
    <div className="pb-10">
      {/* Header */}
      <div className="bg-[#0b3c4a] rounded-xl px-5 py-5 mb-4">
        <h1 className="text-lg font-extrabold text-white">{t('housekeepingWorkerRanking')}</h1>
        <p className="text-[13px] text-white/80 mt-1">Complaint Resolution • Response Time Bonus • Pending Complaint Accountability</p>
        <p className="text-[11px] text-white/60 italic mt-1">(Min. 5 Attended Complaints for Daily Ranking Eligibility)</p>
      </div>

      {/* Action buttons */}
      <div className="flex flex-wrap gap-2 mb-3">
        <button
          onClick={() => setShowScoringRules(!showScoringRules)}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#f0fdf4] border border-[#0e9f6e] text-[#0e9f6e] text-xs font-semibold hover:bg-[#dcfce7] transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={showScoringRules ? 'M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21' : 'M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z'} /></svg>
          {showScoringRules ? 'Hide Scoring Rules' : 'Show Scoring Rules'}
        </button>
        <button
          onClick={() => toast('Data refreshed')}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#f0fdf4] border border-[#0e9f6e] text-[#0e9f6e] text-xs font-semibold hover:bg-[#dcfce7] transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
          Refresh
        </button>
        <button
          onClick={exportCsv}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#f0fdf4] border border-[#0e9f6e] text-[#0e9f6e] text-xs font-semibold hover:bg-[#dcfce7] transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
          Export Daily MIS
        </button>
      </div>

      {/* Tabs */}
      <div className="flex bg-white rounded-xl border border-[#e8edf2] mb-3 overflow-hidden">
        <button
          onClick={() => setActiveTab('daily')}
          className={`flex-1 py-3.5 text-[13px] font-semibold border-b-2 transition-colors ${activeTab === 'daily' ? 'border-[#0e9f6e] text-[#0e9f6e]' : 'border-transparent text-[#6b7280] hover:text-[#374151]'}`}
        >
          Daily Worker Performance Ranking ({SUMMARY.eligibleWorkers})
        </button>
        <button
          onClick={() => setActiveTab('register')}
          className={`flex-1 py-3.5 text-[13px] font-semibold border-b-2 transition-colors ${activeTab === 'register' ? 'border-[#0e9f6e] text-[#0e9f6e]' : 'border-transparent text-[#6b7280] hover:text-[#374151]'}`}
        >
          Complaint Closure Register (0)
        </button>
      </div>

      {activeTab === 'daily' && (
        <>
          {/* View tabs */}
          <div className="flex gap-2 mb-3">
            {(['daily', 'weekly', 'monthly'] as const).map((v) => (
              <button
                key={v}
                onClick={() => setViewTab(v)}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors ${viewTab === v ? 'bg-[#0e9f6e] text-white' : 'bg-[#f3f4f6] text-[#6b7280] hover:bg-[#e5e7eb]'}`}
              >
                {v === 'daily' ? 'Daily Shift View' : v === 'weekly' ? 'Weekly View' : 'Monthly View'}
              </button>
            ))}
          </div>

          {/* Scoring rules */}
          {showScoringRules && (
            <div className="bg-[#fef3c7] border border-[#f59e0b] rounded-xl p-4 mb-3">
              <p className="text-[13px] font-bold text-[#92400e] mb-2">1. ELIGIBILITY &amp; ATTENDANCE THRESHOLD</p>
              <p className="text-xs text-[#78350f] leading-5 mb-2">
                Minimum qualifying requirement: At least 5 attended complaints during the assigned shift/day.
                Workers with fewer than 5 attended complaints are marked &ldquo;Not Eligible&rdquo; and excluded from rank order.
              </p>
              <p className="text-[13px] font-bold text-[#92400e] mb-2 mt-3">2. PER-COMPLAINT SCORING (10 BASE + TIME BONUS)</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                {[
                  ['≤10 min:', '+5 bonus = 15 pts'],
                  ['11-20 min:', '+3 bonus = 13 pts'],
                  ['21-30 min:', '+1 bonus = 11 pts'],
                  ['> 30 min:', '+0 bonus = 10 pts'],
                ].map(([label, value]) => (
                  <div key={label} className="bg-[#fffbeb] rounded-lg p-2.5">
                    <p className="text-[11px] font-semibold text-[#92400e]">{label}</p>
                    <p className="text-[11px] font-bold text-[#b45309]">{value}</p>
                  </div>
                ))}
              </div>
              <p className="text-[13px] font-bold text-[#92400e] mb-2 mt-3">3. PENDING PENALTY &amp; TIE-BREAKERS</p>
              <p className="text-xs text-[#78350f] leading-5 mb-2">
                Formula: Daily Score = Resolved Points - (5 * Worker-Attributable Pending).
                Approved exceptions (Unavailable Materials, Restricted Access, Complainant Unavailability, Supervisor Instructions) carry 0 penalty.
              </p>
              <p className="text-xs text-[#78350f] leading-5">Tie-Breakers: 1) Resolved Count 2) Lowest Avg. Time 3) Lowest Pending.</p>
            </div>
          )}

          {/* Summary cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
            {[
              { label: 'Eligible Ranked Workers', value: String(SUMMARY.eligibleWorkers), sub: `Attended ≥ 5 complaints (${SUMMARY.notEligible} Not Eligible)` },
              { label: 'Resolved / Attended', value: `${SUMMARY.resolved} / ${SUMMARY.attended}`, sub: 'Single-worker verified closure credit' },
              { label: 'Avg. Resolution Time', value: `${SUMMARY.avgTime.toFixed(1)} min`, sub: 'Calculated complaint-by-complaint' },
              { label: 'Pending Accountability', value: `${SUMMARY.pending} (-${SUMMARY.pending * 5} pts)`, sub: `${SUMMARY.exempted} Exempted via Supervisor Exception` },
            ].map((s) => (
              <div key={s.label} className={`${cardCls} p-4`}>
                <p className="text-[11px] font-semibold text-[#6b7280] mb-1">{s.label}</p>
                <p className="text-2xl font-extrabold text-[#1f2937] mb-0.5">{s.value}</p>
                <p className="text-[10px] text-[#9ca3af]">{s.sub}</p>
              </div>
            ))}
          </div>

          {/* Filter card */}
          <div className={`${cardCls} p-4 mb-3`}>
            <p className="text-[15px] font-bold text-[#1f2937] mb-1">Daily Housekeeping Worker Ranking MIS</p>
            <p className="text-xs text-[#9ca3af] mb-4">Filter by shift date, agency, eligibility status (≥5 attended), or worker name/ID</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <div>
                <label className="block text-xs font-semibold text-[#6b7280] mb-1">From</label>
                <input value={fromDate} onChange={(e) => setFromDate(e.target.value)} placeholder="dd-mm-yyyy" className="w-full border border-[#e8edf2] rounded-lg px-3 py-2.5 text-[13px] text-[#1f2937] focus:outline-none focus:ring-2 focus:ring-[#0e9f6e]/20" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#6b7280] mb-1">To</label>
                <input value={toDate} onChange={(e) => setToDate(e.target.value)} placeholder="dd-mm-yyyy" className="w-full border border-[#e8edf2] rounded-lg px-3 py-2.5 text-[13px] text-[#1f2937] focus:outline-none focus:ring-2 focus:ring-[#0e9f6e]/20" />
              </div>
            </div>
            <div className="mb-3">
              <p className="text-xs font-semibold text-[#6b7280] mb-2">Eligibility:</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { key: 'eligible', label: 'Eligible Active Workers (With Complaints)' },
                  { key: 'notEligible', label: 'Not Eligible (<5 Attended)' },
                  { key: 'all', label: 'All Workers' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    onClick={() => setEligibilityFilter(opt.key)}
                    className={`px-3 py-2 rounded-lg border text-[11px] font-semibold transition-colors ${eligibilityFilter === opt.key ? 'bg-[#0e9f6e] border-[#0e9f6e] text-white' : 'bg-[#f3f4f6] border-[#e8edf2] text-[#6b7280] hover:bg-[#e5e7eb]'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center border border-[#e8edf2] rounded-lg px-3 mb-3">
              <svg className="w-4 h-4 text-[#9ca3af]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 10a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search worker name, ID, zone, shift, supervisor..."
                className="flex-1 px-3 py-2.5 text-[13px] text-[#1f2937] focus:outline-none bg-transparent"
              />
            </div>
            <button className="w-full bg-[#0e9f6e] text-white py-2.5 rounded-lg text-[13px] font-bold hover:bg-[#0b8a5f] transition-colors">
              {filteredWorkers.length} workers
            </button>
            <div className="flex flex-wrap gap-4 mt-4">
              {[
                ['#22c55e', '≤10m (+5)'],
                ['#3b82f6', '11-20m (+3)'],
                ['#f59e0b', '21-30m (+1)'],
                ['#ef4444', 'Pending (-5)'],
              ].map(([color, label]) => (
                <div key={label} className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                  <span className="text-[11px] font-semibold text-[#6b7280]">{label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Register */}
          <div className={`${cardCls} p-4`}>
            <p className="text-[15px] font-bold text-[#1f2937] mb-1">Daily Worker Performance Ranking Register</p>
            <p className="text-xs text-[#9ca3af] mb-4">Sorted by Eligibility (≥5 Attended) → Daily Score → Resolved Count → Lowest Avg. Time → Lowest Pending</p>
            {filteredWorkers.length === 0 ? (
              <p className="text-sm text-[#9ca3af] text-center py-8">No workers found</p>
            ) : (
              <div className="divide-y divide-[#f3f4f6]">
                {filteredWorkers.map((w, index) => (
                  <div key={w.id} className="flex flex-col sm:flex-row sm:items-center gap-3 py-3">
                    <div className="flex items-center gap-3 sm:w-56 shrink-0">
                      <span className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-extrabold text-white shrink-0 ${w.eligible ? 'bg-[#0e9f6e]' : 'bg-[#9ca3af]'}`}>
                        {w.eligible ? index + 1 : 'NE'}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13px] font-bold text-[#1f2937] truncate">{w.name}</p>
                        <p className="text-[10px] text-[#9ca3af] truncate">{w.zone} • {w.shift} • {w.supervisor}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 sm:gap-6 flex-wrap">
                      <div className="text-center min-w-[42px]">
                        <p className="text-[10px] font-semibold text-[#9ca3af]">Resolved</p>
                        <p className="text-[13px] font-bold text-[#1f2937]">{w.resolved}</p>
                      </div>
                      <div className="text-center min-w-[42px]">
                        <p className="text-[10px] font-semibold text-[#9ca3af]">Attended</p>
                        <p className="text-[13px] font-bold text-[#1f2937]">{w.attended}</p>
                      </div>
                      <div className="text-center min-w-[42px]">
                        <p className="text-[10px] font-semibold text-[#9ca3af]">Avg Time</p>
                        <p className="text-[13px] font-bold" style={{ color: timeColor(w.avgTime) }}>{w.avgTime.toFixed(1)}m</p>
                      </div>
                      <div className="text-center min-w-[42px]">
                        <p className="text-[10px] font-semibold text-[#9ca3af]">Pending</p>
                        <p className={`text-[13px] font-bold ${w.pending > 0 ? 'text-[#ef4444]' : 'text-[#16a34a]'}`}>{w.pending}</p>
                      </div>
                      <div className="text-center ml-auto sm:ml-0">
                        <p className="text-[10px] font-semibold text-[#9ca3af]">Score</p>
                        <p className="text-lg font-extrabold text-[#0e9f6e]">{w.score}</p>
                        <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold" style={{ backgroundColor: `${timeColor(w.avgTime)}20`, color: timeColor(w.avgTime) }}>
                          {timeBonus(w.avgTime)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === 'register' && (
        <div className={`${cardCls} p-8 text-center`}>
          <p className="text-sm text-[#9ca3af]">Complaint Closure Register — no records for the selected period.</p>
        </div>
      )}
    </div>
  )
}
