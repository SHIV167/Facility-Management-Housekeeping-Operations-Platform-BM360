import { describe, it, expect } from '@jest/globals'
import { buildQrPayload, loadQrRecords, saveQrRecords, QR_SIZE_OPTIONS } from '../qrcodes'

describe('buildQrPayload', () => {
  const origin = 'https://example.com'

  it('builds complaint link with zone only', () => {
    expect(buildQrPayload({ type: 'complaint', zone: 'Hall 6' }, origin))
      .toBe(`${origin}/raise-complaint?zone=Hall+6`)
  })

  it('includes agencyId and agency name params', () => {
    const url = buildQrPayload({ type: 'complaint', zone: 'Hall 6', agencyId: 3, agencyName: 'Sharma Corp' }, origin)
    expect(url).toContain('/raise-complaint?')
    expect(url).toContain('zone=Hall+6')
    expect(url).toContain('agencyId=3')
    expect(url).toContain('agency=Sharma+Corp')
  })

  it('omits agency params when not mapped', () => {
    const url = buildQrPayload({ type: 'complaint' }, origin)
    expect(url).toBe(`${origin}/raise-complaint`)
  })

  it('returns custom url for custom type', () => {
    expect(buildQrPayload({ type: 'custom', url: 'https://foo.bar/x' }, origin)).toBe('https://foo.bar/x')
  })

  it('falls back to raise-complaint for custom type without url', () => {
    expect(buildQrPayload({ type: 'custom' }, origin)).toBe(`${origin}/raise-complaint`)
  })
})

describe('qr record storage', () => {
  it('loadQrRecords returns [] outside browser', () => {
    expect(loadQrRecords()).toEqual([])
  })

  it('saveQrRecords is a no-op outside browser', () => {
    expect(() => saveQrRecords([{ id: '1', title: 't', type: 'complaint', fgColor: '#000', bgColor: '#fff', size: 128, status: 'Active', createdAt: '' }])).not.toThrow()
  })

  it('exposes valid size options', () => {
    expect(QR_SIZE_OPTIONS).toContain(128)
    expect(QR_SIZE_OPTIONS.every((s) => s >= 64)).toBe(true)
  })
})
