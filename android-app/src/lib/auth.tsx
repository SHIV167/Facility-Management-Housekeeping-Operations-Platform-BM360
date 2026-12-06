import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { api, setToken, getToken } from './api'
import * as LocalAuthentication from 'expo-local-authentication'
import * as SecureStore from 'expo-secure-store'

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
  loginBiometric: () => Promise<{ ok: boolean; error?: string }>
  logout: () => Promise<void>
  refresh: () => Promise<void>
  hasSavedCredentials: boolean
  saveCredentials: (identifier: string, role: string) => Promise<void>
  clearCredentials: () => Promise<void>
}

const Ctx = createContext<AuthCtx>({} as AuthCtx)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [hasSavedCredentials, setHasSavedCredentials] = useState(false)
  const CREDENTIALS_KEY = 'bm360_credentials'

  const hydrate = useCallback(async () => {
    try {
      const token = await getToken()
      if (!token) { setSession(null); return }
      const me = await api.get('/api/auth/me', true) // Use cache for offline support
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

  const logout = async () => {
    await setToken(null)
    setSession(null)
    await clearCredentials()
  }
  const refresh = hydrate

  const checkBiometricAvailability = async () => {
    try {
      const compatible = await LocalAuthentication.hasHardwareAsync()
      const enrolled = await LocalAuthentication.isEnrolledAsync()
      return compatible && enrolled
    } catch {
      return false
    }
  }

  const loginBiometric = async () => {
    try {
      const available = await checkBiometricAvailability()
      if (!available) return { ok: false, error: 'Biometric authentication not available' }

      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Authenticate to login',
        fallbackLabel: 'Use passcode',
        cancelLabel: 'Cancel',
      })

      if (!result.success) return { ok: false, error: 'Authentication failed' }

      // Get saved credentials
      const savedCreds = await SecureStore.getItemAsync(CREDENTIALS_KEY)
      if (!savedCreds) return { ok: false, error: 'No saved credentials' }

      const { identifier, role } = JSON.parse(savedCreds)

      // For biometric login, we'll use a temporary OTP or cached token
      // For now, we'll just set the session with saved role
      const me = await api.get('/api/auth/me')
      if (me?.ok && me.user) {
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

        setSession({
          token: await getToken() || '',
          role: me.user.role,
          name: me.user.name,
          uid: identifier,
          staffId,
          agencyId,
        })
        return { ok: true }
      }

      return { ok: false, error: 'Failed to authenticate' }
    } catch (e: any) {
      return { ok: false, error: e?.message || 'Biometric authentication failed' }
    }
  }

  const saveCredentials = async (identifier: string, role: string) => {
    try {
      await SecureStore.setItemAsync(CREDENTIALS_KEY, JSON.stringify({ identifier, role }))
      setHasSavedCredentials(true)
    } catch {}
  }

  const clearCredentials = async () => {
    try {
      await SecureStore.deleteItemAsync(CREDENTIALS_KEY)
      setHasSavedCredentials(false)
    } catch {}
  }

  // Check for saved credentials on mount
  useEffect(() => {
    const checkSaved = async () => {
      try {
        const saved = await SecureStore.getItemAsync(CREDENTIALS_KEY)
        setHasSavedCredentials(!!saved)
      } catch {}
    }
    checkSaved()
  }, [])

  return (
    <Ctx.Provider
      value={{
        session,
        loading,
        loginOtp,
        loginPassword,
        loginBiometric,
        logout,
        refresh,
        hasSavedCredentials,
        saveCredentials,
        clearCredentials,
      }}
    >
      {children}
    </Ctx.Provider>
  )
}
