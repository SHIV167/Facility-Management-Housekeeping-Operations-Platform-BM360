import { queryOne } from '@/lib/db'
import { generateOtp } from '@/lib/otp'

const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN
const TWILIO_PHONE = process.env.TWILIO_PHONE_NUMBER

const RESEND_API_KEY = process.env.RESEND_API_KEY
const RESEND_FROM = process.env.RESEND_FROM || 'noreply@bm360.com'

const SMTP_HOST = process.env.SMTP_HOST
const SMTP_PORT = process.env.SMTP_PORT || '587'
const SMTP_USER = process.env.SMTP_USER
const SMTP_PASS = process.env.SMTP_PASS
const SMTP_FROM = process.env.SMTP_FROM || 'noreply@bm360.com'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://facility-management-housekeeping-d404.onrender.com'

// Admin copies — every complaint SMS/email is also sent to these contacts.
// Comma-separated for multiple admins. Set on Render env vars.
const ADMIN_EMAILS = String(process.env.ADMIN_NOTIFY_EMAIL || '').split(',').map((s) => s.trim()).filter((s) => s.includes('@'))
const ADMIN_PHONES = String(process.env.ADMIN_NOTIFY_PHONE || process.env.ADMIN_NOTIFY_MOBILE || '').split(',').map((s) => s.replace(/\D/g, '')).filter((s) => s.length >= 10)

export async function sendSms(to: string, body: string): Promise<boolean> {
  const phone = String(to || '').replace(/\D/g, '')
  if (!phone || phone.length < 10 || !TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_PHONE) return false
  try {
    const twilio = await import('twilio')
    const client = twilio.default(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
    await client.messages.create({
      body: body.slice(0, 1500),
      from: TWILIO_PHONE,
      to: phone.startsWith('91') && phone.length === 12 ? `+${phone}` : `+91${phone}`,
    })
    return true
  } catch (e: any) {
    console.error('SMS failed:', e?.message)
    return false
  }
}

export async function sendEmail(to: string, subject: string, text: string, html?: string): Promise<boolean> {
  const addr = String(to || '').trim()
  if (!addr || !addr.includes('@')) return false
  if (RESEND_API_KEY) {
    try {
      const { Resend } = await import('resend')
      const resend = new Resend(RESEND_API_KEY)
      await resend.emails.send({ from: RESEND_FROM, to: addr, subject, text, html: html || text })
      return true
    } catch (e: any) {
      console.error('Resend email failed:', e?.message)
      return false
    }
  }
  if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    try {
      const nodemailer = await import('nodemailer')
      const transporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT),
        secure: SMTP_PORT === '465',
        auth: { user: SMTP_USER, pass: SMTP_PASS },
      })
      await transporter.sendMail({ from: SMTP_FROM, to: addr, subject, text, html: html || text })
      return true
    } catch (e: any) {
      console.error('SMTP email failed:', e?.message)
    }
  }
  return false
}

const esc = (s: any) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

function complaintSummary(c: any): string {
  return [
    `Complaint: ${c.public_id || '#' + c.id}`,
    c.title ? `Title: ${c.title}` : '',
    c.description ? `Details: ${String(c.description).slice(0, 200)}` : '',
    `Location: ${c.zone || '—'}${c.sub_area ? ` / ${c.sub_area}` : ''}`,
    `Service: ${c.service || c.complaint_type || 'General'}`,
    `Priority: ${c.priority || 'MEDIUM'}`,
    c.due_date || c.dueDate ? `Due: ${new Date(c.due_date || c.dueDate).toLocaleString('en-IN')}` : '',
  ].filter(Boolean).join('\n')
}

async function reporterContact(c: any): Promise<{ mobile: string; email: string; name: string }> {
  let mobile = String(c.reporter_mobile || c.mobile || '')
  let email = ''
  let name = String(c.reporter_name || '')
  const digits = mobile.replace(/\D/g, '').slice(-10)
  let staff: any = null
  if (digits.length >= 10) {
    staff = await queryOne<any>(
      `SELECT name, phone, email FROM staff WHERE regexp_replace(coalesce(phone,''),'\\D','','g') LIKE '%' || $1 LIMIT 1`,
      [digits]
    ).catch(() => null)
  }
  if (!staff && c.agency_id && c.reporter_name) {
    staff = await queryOne<any>(
      `SELECT name, phone, email FROM staff WHERE agency_id=$1 AND name ILIKE $2 LIMIT 1`,
      [c.agency_id, `%${String(c.reporter_name).slice(0, 40)}%`]
    ).catch(() => null)
  }
  if (staff) {
    if (!mobile) mobile = staff.phone || ''
    email = staff.email || ''
    if (!name) name = staff.name || ''
  }
  return { mobile, email, name }
}

async function agencyContact(c: any): Promise<{ mobile: string; email: string; name: string }> {
  if (!c.agency_id) return { mobile: '', email: '', name: '' }
  const ag = await queryOne<any>(
    `SELECT name, phone, email, contact_person FROM agencies WHERE id=$1`,
    [c.agency_id]
  ).catch(() => null)
  if (!ag) return { mobile: '', email: '', name: '' }
  return { mobile: ag.phone || '', email: ag.email || '', name: ag.contact_person || ag.name || '' }
}

async function dispatch(mobile: string, email: string, subject: string, smsBody: string, emailText: string, emailHtml: string) {
  const jobs: Promise<boolean>[] = []
  if (mobile) jobs.push(sendSms(mobile, smsBody))
  if (email) jobs.push(sendEmail(email, subject, emailText, emailHtml))
  // Admin gets a copy of every notification on both channels
  for (const p of ADMIN_PHONES) jobs.push(sendSms(p, smsBody))
  for (const e of ADMIN_EMAILS) jobs.push(sendEmail(e, subject, emailText, emailHtml))
  await Promise.all(jobs)
}

// Notifies the complaint creator (and assigned agency contact) about
// registration or resolution. Fire-and-forget — never throws.
export async function notifyComplaint(c: any, kind: 'created' | 'resolved', actor?: string) {
  try {
    const id = c.public_id || `#${c.id}`
    const reporter = await reporterContact(c)
    const agency = await agencyContact(c)

    if (kind === 'created') {
      // Verification OTP is only meaningful for citizen (public) reporters —
      // portal staff (agency/ITPO/admin) already authenticated to file it.
      const isCitizen = String(c.reported_by || 'Citizen') === 'Citizen'
      let otpCode = ''
      try {
        const otpId = isCitizen ? (reporter.email || reporter.mobile) : ''
        if (otpId) {
          const gen = await generateOtp(otpId, reporter.email ? 'email' : 'mobile')
          if (gen.ok) otpCode = gen.code
        }
      } catch {}
      const otpNote = otpCode ? `\nYour verification code: ${otpCode} (valid 5 minutes)` : ''
      const sms = `BM360: Complaint ${id} registered. ${c.title || c.description?.slice(0, 80) || ''} · ${c.zone || '—'} · ${c.service || 'General'} · ${c.priority || 'MEDIUM'}. Reported by ${reporter.name || c.reporter_name || 'Citizen'}.${otpNote} Track: ${SITE_URL}/complaints`
      const emailText = `Dear ${reporter.name || 'User'},\n\nYour complaint has been registered successfully.\n\n${complaintSummary(c)}\nReported by: ${reporter.name || c.reporter_name || 'Citizen'}${otpNote}\n\nYou will be notified once it is resolved.\n\n— BM360 Bharat Mandapam`
      const emailHtml = `<div style="font-family:Arial,sans-serif;max-width:560px"><h2 style="color:#0b3c4a">Complaint Registered — ${esc(id)}</h2><p>Dear ${esc(reporter.name || 'User')},</p><p>Your complaint has been registered successfully.</p><table style="border-collapse:collapse;width:100%;font-size:13px">${[
        ['Complaint', id], ['Title', c.title], ['Details', String(c.description || '').slice(0, 300)],
        ['Location', `${c.zone || '—'}${c.sub_area ? ' / ' + c.sub_area : ''}`],
        ['Service', c.service || c.complaint_type || 'General'], ['Priority', c.priority || 'MEDIUM'],
        ['Due', c.due_date ? new Date(c.due_date).toLocaleString('en-IN') : ''],
        ['Reported By', reporter.name || c.reporter_name || 'Citizen'],
        ...(otpCode ? [['Verification OTP', otpCode + ' (valid 5 min)']] : []),
      ].filter(([, v]) => v).map(([k, v]) => `<tr><td style="border:1px solid #e5e7eb;padding:6px 8px;background:#f8fafc;font-weight:600">${esc(k)}</td><td style="border:1px solid #e5e7eb;padding:6px 8px">${esc(v)}</td></tr>`).join('')}</table><p style="color:#6b7280;font-size:12px">You will be notified once it is resolved.<br>— BM360 Bharat Mandapam</p></div>`
      await dispatch(reporter.mobile, reporter.email, `BM360 Complaint ${id} Registered`, sms, emailText, emailHtml)
      // Agency contact gets an assignment alert too
      if (agency.mobile || agency.email) {
        const aSms = `BM360: New complaint ${id} assigned to ${agency.name || 'your agency'}. ${c.title || ''} · ${c.zone || '—'} · ${c.service || 'General'} · ${c.priority || 'MEDIUM'}. Reporter: ${c.reporter_name || 'Citizen'}.`
        const aText = `Dear ${agency.name || 'Agency'},\n\nA new complaint has been assigned to your agency.\n\n${complaintSummary(c)}\nReporter: ${c.reporter_name || 'Citizen'}\n\nPlease action it at earliest.\n— BM360 Bharat Mandapam`
        const aHtml = `<div style="font-family:Arial,sans-serif;max-width:560px"><h2 style="color:#0b3c4a">New Complaint Assigned — ${esc(id)}</h2><p>Dear ${esc(agency.name || 'Agency')},</p><p>A new complaint has been assigned to your agency.</p><table style="border-collapse:collapse;width:100%;font-size:13px">${[
          ['Complaint', id], ['Title', c.title], ['Details', String(c.description || '').slice(0, 300)],
          ['Location', `${c.zone || '—'}${c.sub_area ? ' / ' + c.sub_area : ''}`],
          ['Service', c.service || c.complaint_type || 'General'], ['Priority', c.priority || 'MEDIUM'],
          ['Due', c.due_date ? new Date(c.due_date).toLocaleString('en-IN') : ''],
          ['Reported By', c.reporter_name || 'Citizen'],
        ].filter(([, v]) => v).map(([k, v]) => `<tr><td style="border:1px solid #e5e7eb;padding:6px 8px;background:#f8fafc;font-weight:600">${esc(k)}</td><td style="border:1px solid #e5e7eb;padding:6px 8px">${esc(v)}</td></tr>`).join('')}</table><p style="color:#6b7280;font-size:12px">Please action it at earliest.<br>— BM360 Bharat Mandapam</p></div>`
        await dispatch(agency.mobile, agency.email, `BM360 Complaint ${id} Assigned`, aSms, aText, aHtml)
      }
    } else {
      const status = c.status === 'RESOLVED' ? 'Resolved' : 'Completed'
      const sms = `BM360: Complaint ${id} ${status.toLowerCase()}. ${c.title || ''} · ${c.zone || '—'}. Resolved by ${actor || c.resolved_by || 'Team'} on ${new Date().toLocaleString('en-IN')}. Thank you.`
      const emailText = `Dear ${reporter.name || 'User'},\n\nYour complaint has been ${status.toLowerCase()}.\n\n${complaintSummary(c)}\nResolved by: ${actor || c.resolved_by || 'Team'}\nResolved on: ${new Date(c.resolved_at || Date.now()).toLocaleString('en-IN')}\n\nThank you for using BM360.\n\n— BM360 Bharat Mandapam`
      const emailHtml = `<div style="font-family:Arial,sans-serif;max-width:560px"><h2 style="color:#16a34a">Complaint ${esc(status)} — ${esc(id)}</h2><p>Dear ${esc(reporter.name || 'User')},</p><p>Your complaint has been <strong>${esc(status.toLowerCase())}</strong>.</p><table style="border-collapse:collapse;width:100%;font-size:13px">${[
        ['Complaint', id], ['Title', c.title], ['Details', String(c.description || '').slice(0, 300)],
        ['Location', `${c.zone || '—'}${c.sub_area ? ' / ' + c.sub_area : ''}`],
        ['Service', c.service || c.complaint_type || 'General'],
        ['Resolved By', actor || c.resolved_by || 'Team'],
        ['Resolved On', new Date(c.resolved_at || Date.now()).toLocaleString('en-IN')],
      ].filter(([, v]) => v).map(([k, v]) => `<tr><td style="border:1px solid #e5e7eb;padding:6px 8px;background:#f8fafc;font-weight:600">${esc(k)}</td><td style="border:1px solid #e5e7eb;padding:6px 8px">${esc(v)}</td></tr>`).join('')}</table><p style="color:#6b7280;font-size:12px">Thank you for using BM360.<br>— BM360 Bharat Mandapam</p></div>`
      await dispatch(reporter.mobile, reporter.email, `BM360 Complaint ${id} ${status}`, sms, emailText, emailHtml)
    }
  } catch (e: any) {
    console.error('Complaint notify failed:', e?.message)
  }
}
