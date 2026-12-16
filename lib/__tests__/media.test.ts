import { describe, it, expect, jest, beforeEach } from '@jest/globals'

jest.mock('cloudinary', () => ({
  v2: {
    config: jest.fn(),
    uploader: { upload: jest.fn() },
  },
}))
jest.mock('../db', () => ({ query: jest.fn() }))
jest.mock('fs', () => {
  const actual = jest.requireActual<typeof import('fs')>('fs')
  return { ...actual, writeFileSync: jest.fn(), mkdirSync: jest.fn() }
})

const PNG = 'data:image/png;base64,' + Buffer.from('fakepng').toString('base64')

// jest.resetModules() re-creates mock fns, so always grab fresh refs
// from the registry AFTER loading the module under test.
function load() {
  jest.resetModules()
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const media = require('../media') as typeof import('../media')
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const db = require('../db') as { query: any }
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const cl = require('cloudinary') as { v2: { uploader: { upload: any } } }
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const fs = require('fs') as { writeFileSync: any }
  return { media, dbQuery: db.query, upload: cl.v2.uploader.upload, writeFile: fs.writeFileSync }
}

describe('media upload — Cloudinary path', () => {
  beforeEach(() => {
    process.env.CLOUDINARY_ENABLED = 'true'
    process.env.CLOUDINARY_URL = 'cloudinary://k:s@cloud'
  })

  it('uploads to Cloudinary and returns secure_url', async () => {
    const { media, upload } = load()
    upload.mockResolvedValue({ secure_url: 'https://res.cloudinary.com/x/y.png' })
    const url = await media.uploadImage(PNG, 'bm360', 'cmp')
    expect(url).toBe('https://res.cloudinary.com/x/y.png')
    expect(upload).toHaveBeenCalledWith(PNG, expect.objectContaining({ folder: 'bm360', resource_type: 'image' }))
  })

  it('falls back to local save when Cloudinary throws', async () => {
    const { media, upload, dbQuery, writeFile } = load()
    upload.mockRejectedValue(new Error('cloudinary down'))
    dbQuery.mockResolvedValue([])
    const url = await media.uploadImage(PNG, 'bm360', 'cmp')
    expect(url).toMatch(/^\/api\/photo\?file=cmp_/)
    expect(writeFile).toHaveBeenCalled()
  })
})

describe('media upload — local fallback', () => {
  beforeEach(() => {
    delete process.env.CLOUDINARY_URL
    delete process.env.CLOUDINARY_CLOUD_NAME
    delete process.env.CLOUDINARY_API_KEY
    delete process.env.CLOUDINARY_API_SECRET
    process.env.CLOUDINARY_ENABLED = 'true'
  })

  it('saves locally when Cloudinary is not configured', async () => {
    const { media, dbQuery, writeFile } = load()
    dbQuery.mockResolvedValue([])
    const url = await media.uploadImage(PNG, 'bm360', 'att')
    expect(url).toMatch(/^\/api\/photo\?file=att_/)
    expect(writeFile).toHaveBeenCalled()
  })

  it('returns null for invalid data URLs', async () => {
    const { media } = load()
    expect(await media.uploadImage('not-a-data-url', 'bm360', 'x')).toBeNull()
    expect(await media.uploadImage('data:text/plain;base64,QUJD', 'bm360', 'x')).toBeNull()
  })

  it('CLOUDINARY_ENABLED=false disables Cloudinary even with creds', async () => {
    process.env.CLOUDINARY_ENABLED = 'false'
    process.env.CLOUDINARY_URL = 'cloudinary://k:s@cloud'
    const { media, upload, dbQuery } = load()
    dbQuery.mockResolvedValue([])
    const url = await media.uploadImage(PNG, 'bm360', 'cmp')
    expect(url).toMatch(/^\/api\/photo\?file=/)
    expect(upload).not.toHaveBeenCalled()
  })
})

describe('uploadImages', () => {
  it('caps batch at max and filters failures', async () => {
    delete process.env.CLOUDINARY_URL
    process.env.CLOUDINARY_ENABLED = 'true'
    const { media, dbQuery } = load()
    dbQuery.mockResolvedValue([])
    const urls = await media.uploadImages([PNG, PNG, PNG, 'bad', PNG, PNG, PNG], 'f', 't', 3)
    expect(urls.length).toBe(3)
    expect(urls.every((u) => u.startsWith('/api/photo?file='))).toBe(true)
  })
})
