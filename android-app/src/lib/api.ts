import Constants from 'expo-constants'
import * as SecureStore from 'expo-secure-store'

export const API_BASE: string =
  (Constants.expoConfig?.extra?.apiBase as string) ||
  'https://facility-management-housekeeping.onrender.com'

const TOKEN_KEY = 'bm360_token'

export async function getToken(): Promise<string | null> {
  try { return await SecureStore.getItemAsync(TOKEN_KEY) } catch { return null }
}
export async function setToken(t: string | null) {
  try {
    if (t) await SecureStore.setItemAsync(TOKEN_KEY, t)
    else await SecureStore.deleteItemAsync(TOKEN_KEY)
  } catch {}
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) { super(message); this.status = status }
}

async function request(path: string, options: RequestInit = {}): Promise<any> {
  const token = await getToken()
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> || {}),
  }
  // Don't set Content-Type for FormData — RN sets multipart boundary itself
  if (!(options.body instanceof FormData)) headers['Content-Type'] = 'application/json'
  if (token) headers['Authorization'] = `Bearer ${token}`

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers })
  let data: any = null
  try { data = await res.json() } catch {}
  if (!res.ok) throw new ApiError(data?.error || `Request failed (${res.status})`, res.status)
  return data
}

export const api = {
  get: (path: string) => request(path),
  post: (path: string, body?: any) =>
    request(path, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body ?? {}) }),
  patch: (path: string, body?: any) =>
    request(path, { method: 'PATCH', body: body instanceof FormData ? body : JSON.stringify(body ?? {}) }),
  del: (path: string, body?: any) =>
    request(path, { method: 'DELETE', body: JSON.stringify(body ?? {}) }),
}

export async function uriToDataUrl(uri: string): Promise<string> {
  const blob = await (await fetch(uri)).blob()
  return await new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onloadend = () => resolve(r.result as string)
    r.onerror = () => reject(new Error('Failed to read image'))
    r.readAsDataURL(blob)
  })
}

export function photoUrl(file: string | null | undefined): string | null {
  if (!file) return null
  if (file.startsWith('http')) return file
  return `${API_BASE}/api/photo?file=${encodeURIComponent(file)}`
}
