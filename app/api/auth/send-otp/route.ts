import { NextRequest, NextResponse } from 'next/server'
import { generateOtp } from '@/lib/otp'
import { queryOne } from '@/lib/db'

// Twilio configuration (env vars required for production)
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN
const TWILIO_PHONE = process.env.TWILIO_PHONE_NUMBER

// Email configuration (Resend API or SMTP fallback)
const RESEND_API_KEY = process.env.RESEND_API_KEY
const RESEND_FROM = process.env.RESEND_FROM || 'noreply@bm360.com'

const SMTP_HOST = process.env.SMTP_HOST
const SMTP_PORT = process.env.SMTP_PORT || '587'
const SMTP_USER = process.env.SMTP_USER
const SMTP_PASS = process.env.SMTP_PASS
const SMTP_FROM = process.env.SMTP_FROM || 'noreply@bm360.com'

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}))
  const { identifier, type = 'mobile' } = b // identifier is mobile number or email

  if (!identifier) {
    return NextResponse.json({ ok: false, error: 'Identifier (mobile or email) is required' }, { status: 400 })
  }

  const isEmail = identifier.includes('@')
  const otpType = isEmail ? 'email' : 'mobile'

  // Reject unregistered identifiers up front so users get immediate feedback
  const registered = await (async () => {
    if (isEmail) {
      const staff = await queryOne(
        `SELECT id FROM staff WHERE lower(email)=lower($1) AND status='Active' LIMIT 1`,
        [identifier]
      ).catch(() => null)
      if (staff) return true
      const ag = await queryOne(
        `SELECT id FROM agencies WHERE lower(email)=lower($1) LIMIT 1`,
        [identifier]
      ).catch(() => null)
      return !!ag
    }
    const digits = identifier.replace(/\D/g, '')
    const staff = await queryOne(
      `SELECT id FROM staff WHERE regexp_replace(COALESCE(phone,''),'\\D','','g') LIKE '%' || $1 AND status='Active' LIMIT 1`,
      [digits]
    ).catch(() => null)
    if (staff) return true
    const ag = await queryOne(
      `SELECT id FROM agencies WHERE regexp_replace(COALESCE(phone,''),'\\D','','g') LIKE '%' || $1 LIMIT 1`,
      [digits]
    ).catch(() => null)
    if (ag) return true
    const zoneAccess = await queryOne<{ access_mobiles: string }>(
      `SELECT access_mobiles FROM zones WHERE access_mobiles <> ''`
    ).catch(() => null)
    const allowed = (zoneAccess?.access_mobiles || '').split(',').map((m) => m.trim()).filter(Boolean)
    return allowed.includes(digits)
  })()

  if (!registered) {
    return NextResponse.json(
      { ok: false, error: isEmail ? 'Email not registered. Contact admin.' : 'Mobile number not registered. Contact admin.' },
      { status: 403 }
    )
  }

  if (type === 'mobile' && isEmail) {
    return NextResponse.json({ ok: false, error: 'Invalid mobile number' }, { status: 400 })
  }
  if (type === 'email' && !isEmail) {
    return NextResponse.json({ ok: false, error: 'Invalid email address' }, { status: 400 })
  }

  const otp = await generateOtp(identifier, otpType)
  if (otp.ok === false) {
    return NextResponse.json({ ok: false, error: otp.error }, { status: otp.status })
  }
  const code = otp.code

  // Send SMS via Twilio (if configured)
  if (otpType === 'mobile' && TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN && TWILIO_PHONE) {
    try {
      const twilio = await import('twilio')
      const client = twilio.default(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
      await client.messages.create({
        body: `Your BM360 verification code is ${code}. Valid for 5 minutes. Do not share this code.`,
        from: TWILIO_PHONE,
        to: identifier.startsWith('+') ? identifier : `+91${identifier.replace(/\D/g, '')}`,
      })
    } catch (e: any) {
      console.error('Twilio SMS failed:', e.message)
      // Fallback: don't fail, just log
    }
  }

  // Send Email via Resend API (preferred) or SMTP fallback
  if (otpType === 'email') {
    if (RESEND_API_KEY) {
      try {
        const { Resend } = await import('resend')
        const resend = new Resend(RESEND_API_KEY)
        await resend.emails.send({
          from: RESEND_FROM,
          to: identifier,
          subject: 'BM360 Verification Code',
          text: `Your BM360 verification code is ${code}. Valid for 5 minutes. Do not share this code.`,
          html: `<p>Your BM360 verification code is <strong>${code}</strong>. Valid for 5 minutes. Do not share this code.</p>`,
        })
      } catch (e: any) {
        console.error('Resend email failed:', e.message)
      }
    } else if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
      try {
        const nodemailer = await import('nodemailer')
        const transporter = nodemailer.createTransport({
          host: SMTP_HOST,
          port: Number(SMTP_PORT),
          secure: SMTP_PORT === '465',
          auth: { user: SMTP_USER, pass: SMTP_PASS },
        })
        await transporter.sendMail({
          from: SMTP_FROM,
          to: identifier,
          subject: 'BM360 Verification Code',
          text: `Your BM360 verification code is ${code}. Valid for 5 minutes. Do not share this code.`,
          html: `<p>Your BM360 verification code is <strong>${code}</strong>. Valid for 5 minutes. Do not share this code.</p>`,
        })
      } catch (e: any) {
        console.error('SMTP email failed:', e.message)
      }
    }
  }

  // Development mode: return OTP in response only with explicit opt-in
  const devEcho = process.env.NODE_ENV !== 'production' && process.env.OTP_DEV_ECHO === '1'
  return NextResponse.json({
    ok: true,
    message: devEcho ? `Development mode: OTP is ${code}` : 'OTP sent successfully',
    devOtp: devEcho ? code : undefined,
  })
}
