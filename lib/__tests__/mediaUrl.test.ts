import { describe, it, expect } from '@jest/globals'
import { mediaUrl } from '../mediaUrl'

describe('mediaUrl', () => {
  it('returns empty string for falsy input', () => {
    expect(mediaUrl(null)).toBe('')
    expect(mediaUrl(undefined)).toBe('')
    expect(mediaUrl('')).toBe('')
  })

  it('passes absolute URLs through unchanged', () => {
    expect(mediaUrl('https://res.cloudinary.com/x/y.jpg')).toBe('https://res.cloudinary.com/x/y.jpg')
    expect(mediaUrl('http://example.com/a.png')).toBe('http://example.com/a.png')
  })

  it('passes /api/photo refs through unchanged', () => {
    expect(mediaUrl('/api/photo?file=abc.jpg')).toBe('/api/photo?file=abc.jpg')
  })

  it('wraps bare filenames in /api/photo?f=', () => {
    expect(mediaUrl('photo_123.jpg')).toBe('/api/photo?f=photo_123.jpg')
    expect(mediaUrl('/photos/old.jpg')).toBe('/api/photo?f=' + encodeURIComponent('/photos/old.jpg'))
  })

  it('encodes special characters', () => {
    expect(mediaUrl('my photo (1).jpg')).toBe('/api/photo?f=' + encodeURIComponent('my photo (1).jpg'))
  })
})
