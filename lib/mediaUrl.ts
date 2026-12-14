// Resolves a stored photo reference (filename, /photos/x.jpg, /api/photo?file=x, or absolute URL)
// into a URL that can be used directly in <img src> / fetch.
export function mediaUrl(f: string | null | undefined): string {
  if (!f) return ''
  const s = String(f)
  if (s.startsWith('http')) return s
  if (s.startsWith('/api/photo')) return s
  return `/api/photo?f=${encodeURIComponent(s)}`
}
