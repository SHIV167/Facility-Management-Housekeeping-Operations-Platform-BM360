import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { api, setToken, getToken } from './api'

export interface Session {
  token: string
  role: string
  name: string
  uid: string
  staffId?: number
  officialId?: number
  agencyId?: number | null
}

interface AuthCtx {
  session: Session | null
  loading: boolean
  loginOtp: (identifier: string, otp: string) => Promise<{ ok: boolean; error?: string }>
  loginPassword: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const Ctx = createContext<AuthCtx>({} as AuthCtx)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  const hydrate = useCallback(async () => {
    try {
      const token = await getToken()
      if (!token) { setSession(null); return }
      const me = await api.get('/api/auth/me')
      if (me?.ok && me.user) {
        setSession({ token, role: me.user.role, name: me.user.name, uid: me.user.uid })
      } else {
        await setToken(null); setSession(null)
      }
    } catch {
      setSession(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { hydrate() }, [hydrate])

  const loginOtp = async (identifier: string, otp: string) => {
    try {
      const d = await api.post('/api/auth/login', { identifier, otp })
      if (!d?.ok) return { ok: false, error: d?.error || 'Login failed' }
      await setToken(d.token)
      let staffId: number | undefined, agencyId: number | null = null
      const isEmail = identifier.includes('@')
      try {
        const sd = await api.get('/api/staff')
        const match = (sd.staff || []).find((s: any) => {
          if (isEmail) return String(s.email || '').toLowerCase() === identifier.toLowerCase()
          const digits = identifier.replace(/\D/g, '')
          return String(s.phone || '').replace(/\D/g, '').slice(-10) === digits.slice(-10)
        })
        if (match) { staffId = match.id; agencyId = match.agency_id ?? null }
      } catch {}
      setSession({ token: d.token, role: d.role, name: d.name || identifier, uid: identifier, staffId, agencyId })
      return { ok: true }
    } catch (e: any) {
      return { ok: false, error: e?.message || 'Login failed' }
    }
  }

  const loginPassword = async (username: string, password: string) => {
    try {
      const d = await api.post('/api/auth/login', { username, password })
      if (!d?.ok) return { ok: false, error: d?.error || 'Invalid credentials' }
      await setToken(d.token)
      setSession({ token: d.token, role: d.role, name: username, uid: username, officialId: d.officialId })
      return { ok: true }
    } catch (e: any) {
      return { ok: false, error: e?.message || 'Login failed' }
    }
  }

  const logout = async () => { await setToken(null); setSession(null) }
  const refresh = hydrate

  return <Ctx.Provider value={{ session, loading, loginOtp, loginPassword, logout, refresh }}>{children}</Ctx.Provider>
}
