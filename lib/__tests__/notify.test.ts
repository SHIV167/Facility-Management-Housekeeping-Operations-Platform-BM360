import { describe, it, expect, jest, beforeAll, beforeEach } from '@jest/globals'

jest.mock('../db', () => ({
  queryOne: jest.fn(),
  query: jest.fn(),
}))
jest.mock('../otp', () => ({
  generateOtp: jest.fn(),
}))
jest.mock('twilio', () => ({
  __esModule: true,
  default: jest.fn(() => ({ messages: { create: jest.fn() } })),
}))
jest.mock('resend', () => ({
  Resend: jest.fn(() => ({ emails: { send: jest.fn() } })),
}))

import { queryOne } from '../db'
import { generateOtp } from '../otp'
import twilio from 'twilio'
import { Resend } from 'resend'

const mockQueryOne = queryOne as jest.MockedFunction<typeof queryOne>
const mockGenerateOtp = generateOtp as jest.MockedFunction<typeof generateOtp>
const mockTwilio = twilio as jest.MockedFunction<typeof twilio>
const mockResend = Resend as unknown as jest.Mock

// Grab the inner mocks created by the factories
const smsCreate = () => (mockTwilio.mock.results[0]?.value as any)?.messages?.create
const resendSend = () => {
  const inst = mockResend.mock.results[0]?.value as any
  return inst?.emails?.send
}

// notify.ts reads env at module load — set before requiring it
process.env.TWILIO_ACCOUNT_SID = 'ACtest'
process.env.TWILIO_AUTH_TOKEN = 'token'
process.env.TWILIO_PHONE_NUMBER = '+10000000000'
process.env.RESEND_API_KEY = 're_test'

let notify: typeof import('../notify')

const complaint = {
  id: 1,
  public_id: 'CMP-0001',
  title: 'Broken tap',
  description: 'Tap leaking in washroom',
  zone: 'Female Washroom',
  service: 'Plumbing',
  priority: 'HIGH',
  reporter_name: 'Ravi Kumar',
  reporter_mobile: '9876543210',
  agency_id: 5,
}

beforeAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  notify = require('../notify')
})

beforeEach(() => {
  jest.clearAllMocks()
  mockQueryOne.mockImplementation((sql: string) => {
    if (String(sql).includes('FROM staff')) {
      return Promise.resolve({ name: 'Ravi Kumar', phone: '9876543210', email: 'ravi@test.com' } as any)
    }
    if (String(sql).includes('FROM agencies')) {
      return Promise.resolve({ name: 'Sharma Corp', phone: '9000000001', email: 'ops@sharma.com', contact_person: 'Boss' } as any)
    }
    return Promise.resolve(null)
  })
  mockGenerateOtp.mockResolvedValue({ ok: true, code: '654321' })
})

describe('sendSms', () => {
  it('returns false for invalid phone without calling Twilio', async () => {
    const create = jest.fn().mockImplementation(() => Promise.resolve({ sid: 'x' }))
    mockTwilio.mockReturnValue({ messages: { create } } as any)
    expect(await notify.sendSms('123', 'hi')).toBe(false)
    expect(create).not.toHaveBeenCalled()
  })

  it('sends SMS with +91 prefix for 10-digit numbers', async () => {
    const create = jest.fn().mockImplementation(() => Promise.resolve({ sid: 'SM1' }))
    mockTwilio.mockReturnValue({ messages: { create } } as any)
    expect(await notify.sendSms('98765 43210', 'hello')).toBe(true)
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ to: '+919876543210', body: 'hello' })
    )
  })
})

describe('sendEmail', () => {
  it('returns false for invalid address', async () => {
    const send = jest.fn()
    mockResend.mockReturnValue({ emails: { send } })
    expect(await notify.sendEmail('not-an-email', 's', 't')).toBe(false)
    expect(send).not.toHaveBeenCalled()
  })

  it('sends via Resend when configured', async () => {
    const send = jest.fn().mockImplementation(() => Promise.resolve({ id: 'e1' }))
    mockResend.mockReturnValue({ emails: { send } })
    expect(await notify.sendEmail('user@test.com', 'Subject', 'Body text')).toBe(true)
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'user@test.com', subject: 'Subject' })
    )
  })
})

describe('notifyComplaint', () => {
  function smsBodies() {
    return mockTwilio.mock.results
      .flatMap((r) => {
        const create = (r.value as any)?.messages?.create
        return create?.mock?.calls?.map((c: any[]) => String(c[0]?.body || '')) || []
      })
  }
  function emailSubjects() {
    return mockResend.mock.results
      .flatMap((r) => {
        const send = (r.value as any)?.emails?.send
        return send?.mock?.calls?.map((c: any[]) => String(c[0]?.subject || '')) || []
      })
  }

  it('created: notifies reporter with OTP and agency contact', async () => {
    const smsCreate = jest.fn().mockImplementation(() => Promise.resolve({ sid: 'x' }))
    const emailSend = jest.fn().mockImplementation(() => Promise.resolve({ id: 'x' }))
    mockTwilio.mockReturnValue({ messages: { create: smsCreate } } as any)
    mockResend.mockReturnValue({ emails: { send: emailSend } })

    await notify.notifyComplaint(complaint, 'created')

    const bodies = smsCreate.mock.calls.map((c: any) => String(c[0]?.body || ''))
    expect(bodies.some((b) => b.includes('CMP-0001') && b.includes('654321'))).toBe(true)
    expect(bodies.some((b) => b.includes('assigned to'))).toBe(true)

    expect(emailSend.mock.calls.length).toBeGreaterThanOrEqual(2)
    const subjects = emailSend.mock.calls.map((c: any) => String(c[0]?.subject || ''))
    expect(subjects.some((s) => s.includes('Registered'))).toBe(true)
    expect(subjects.some((s) => s.includes('Assigned'))).toBe(true)
  })

  it('created: staff reporters get no OTP and agency email never contains one', async () => {
    const smsCreate = jest.fn().mockImplementation(() => Promise.resolve({ sid: 'x' }))
    const emailSend = jest.fn().mockImplementation(() => Promise.resolve({ id: 'x' }))
    mockTwilio.mockReturnValue({ messages: { create: smsCreate } } as any)
    mockResend.mockReturnValue({ emails: { send: emailSend } })

    await notify.notifyComplaint({ ...complaint, reported_by: 'Agency' }, 'created')

    expect(mockGenerateOtp).not.toHaveBeenCalled()
    for (const call of emailSend.mock.calls) {
      expect(JSON.stringify(call[0])).not.toContain('654321')
      expect(JSON.stringify(call[0])).not.toContain('Verification OTP')
    }
  })

  it('resolved: notifies reporter of resolution', async () => {
    const smsCreate = jest.fn().mockImplementation(() => Promise.resolve({ sid: 'x' }))
    const emailSend = jest.fn().mockImplementation(() => Promise.resolve({ id: 'x' }))
    mockTwilio.mockReturnValue({ messages: { create: smsCreate } } as any)
    mockResend.mockReturnValue({ emails: { send: emailSend } })

    await notify.notifyComplaint({ ...complaint, status: 'RESOLVED', resolved_at: new Date().toISOString() }, 'resolved', 'Admin User')

    const bodies = smsCreate.mock.calls.map((c: any) => String(c[0]?.body || ''))
    expect(bodies.some((b) => b.includes('CMP-0001') && /resolved/.test(b))).toBe(true)
    const subjects = emailSend.mock.calls.map((c: any) => String(c[0]?.subject || ''))
    expect(subjects.some((s) => /Resolved|Completed/.test(s))).toBe(true)
    expect(bodies.every((b) => !b.includes('verification code'))).toBe(true)
  })

  it('never throws even if everything fails', async () => {
    mockQueryOne.mockRejectedValue(new Error('db down'))
    mockGenerateOtp.mockRejectedValue(new Error('otp down'))
    await expect(notify.notifyComplaint(complaint, 'created')).resolves.toBeUndefined()
  })
})
