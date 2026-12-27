'use client'

import { useState, useEffect } from 'react'
import DocumentTitle from '@/components/DocumentTitle'
import { logActivity } from '@/lib/activity'
import { useToast } from '@/components/Toast'
import { useLanguage } from '@/lib/LanguageContext'

// APK download URL — set NEXT_PUBLIC_APK_DOWNLOAD_URL to a direct
// download link (e.g. a Google Drive uc?export=download URL). Falls
// back to the APK bundled in /public/apk when unset.
const APK_DOWNLOAD_URL = process.env.NEXT_PUBLIC_APK_DOWNLOAD_URL
  || '/apk/BM360-facility-release.apk'

export default function LoginPage() {
  const { t } = useLanguage()
  const { toast } = useToast()
  const [step, setStep] = useState(1)
  const [identifier, setIdentifier] = useState('') // can be mobile or email
  const [otp, setOtp] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [adminMode, setAdminMode] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [countdown, setCountdown] = useState(0)
  const [resending, setResending] = useState(false)

  // Countdown timer for resend OTP
  useEffect(() => {
    let timer: NodeJS.Timeout
    if (countdown > 0) {
      timer = setTimeout(() => setCountdown(countdown - 1), 1000)
    }
    return () => clearTimeout(timer)
  }, [countdown])

  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!identifier.trim()) {
      const m = 'Enter mobile number or email'
      setError(m); toast(m, 'error')
      return
    }

    const isEmail = identifier.includes('@')
    const digits = identifier.replace(/\D/g, '')
    if (!isEmail && digits.length < 10) {
      const m = t('validMobileSimple')
      setError(m); toast(m, 'error')
      return
    }

    // Validate email format
    if (isEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!emailRegex.test(identifier)) {
        const m = 'Enter a valid email address'
        setError(m); toast(m, 'error')
        return
      }
    }

    setLoading(true)
    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, type: isEmail ? 'email' : 'mobile' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!data.ok) {
        const msg = data.error || 'Failed to send OTP'
        setError(msg)
        toast(msg, 'error')
        setLoading(false)
        return
      }
      // In dev mode, show the OTP
      if (data.devOtp) {
        toast(`Dev OTP: ${data.devOtp}`, 'info')
      }
      toast('OTP sent successfully', 'success')
      setStep(2)
      setCountdown(30) // Start 30-second countdown
    } catch {
      const m = 'Failed to send OTP'
      setError(m); toast(m, 'error')
    }
    setLoading(false)
  }

  const handleStep2Submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (otp.length !== 6) {
      const m = t('otp6Err')
      setError(m); toast(m, 'error')
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, otp }),
      })
      const d = await res.json().catch(() => ({}))
      if (!d?.ok) {
        localStorage.removeItem('isLoggedIn')
        const m = d?.error || t('loginFailed')
        setError(m); toast(m, 'error')
        setLoading(false)
        return
      }
      const role = d.role || 'User'
      localStorage.setItem('isLoggedIn', 'true')
      localStorage.setItem('userRole', role)
      localStorage.setItem('identifier', identifier)
      window.location.href = (role === 'Agency Manager' || role === 'Agency Supervisor' || role === 'Field Staff') ? '/agency-dashboard' : '/itpo-dashboard'
    } catch {
      const m = t('serviceUnavailable')
      setError(m); toast(m, 'error')
    }
    setLoading(false)
  }

  const handleAdminSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!username.trim() || !password) {
      const m = t('enterCredentials')
      setError(m); toast(m, 'error')
      return
    }
    setLoading(true)
    fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username.trim(), password }),
    }).then((r) => r.json()).then((d) => {
      setLoading(false)
      if (d.ok) {
        localStorage.setItem('isLoggedIn', 'true')
        localStorage.setItem('userRole', d.role || 'Admin')
        localStorage.setItem('identifier', username.trim())
        localStorage.removeItem('bm360_assigned_zone')
        toast('Login successful', 'success')
        window.location.href = d.role === 'ITPO Official'
          ? `/official-dashboard?id=${d.officialId}`
          : d.role === 'Admin' ? '/admin' : '/agency-dashboard'
      } else {
        const m = d.error || t('invalidCredentials')
        setError(m); toast(m, 'error')
      }
    }).catch(() => {
      setLoading(false)
      const m = t('serviceUnavailable')
      setError(m); toast(m, 'error')
    })
  }

  const handleResendOtp = async () => {
    if (resending || countdown > 0) return
    setResending(true)
    setError('')

    const isEmail = identifier.includes('@')

    // Validate email format if using email
    if (isEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!emailRegex.test(identifier)) {
        const m = 'Enter a valid email address'
        setError(m); toast(m, 'error')
        setResending(false)
        return
      }
    } else {
      // Validate mobile number
      const digits = identifier.replace(/\D/g, '')
      if (digits.length < 10) {
        const m = 'Enter a valid 10-digit mobile number'
        setError(m); toast(m, 'error')
        setResending(false)
        return
      }
    }

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, type: isEmail ? 'email' : 'mobile' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!data.ok) {
        const msg = data.error || 'Failed to resend OTP'
        setError(msg)
        toast(msg, 'error')
        setResending(false)
        return
      }
      // In dev mode, show the OTP
      if (data.devOtp) {
        toast(`Dev OTP: ${data.devOtp}`, 'info')
      }
      toast(t('otpResent'), 'success')
      setCountdown(30) // Reset countdown
    } catch {
      const m = 'Failed to resend OTP'
      setError(m); toast(m, 'error')
    }
    setResending(false)
  }

  const handleBack = () => {
    setStep(1)
    setOtp('')
    setError('')
  }

  // Calculate isEmail for UI rendering
  const isEmail = identifier.includes('@')

  return (
    
      <div className="min-h-screen flex flex-col lg:flex-row">
      <DocumentTitle title={t('bm360LoginTitle')} />

      {/* Mobile banner */}
      <div className="lg:hidden relative h-36 w-full shrink-0 overflow-hidden">
        <div className="absolute inset-0" style={{ backgroundImage: 'url(https://vigpl.com/bharat-mandapam.jpg)', backgroundSize: 'cover', backgroundPosition: 'center' }}></div>
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b3c4a]/70 via-[#0b3c4a]/20 to-transparent"></div>
        <div className="absolute bottom-3 left-4 flex items-center gap-2">
          <div className="h-9 px-2.5 bg-white rounded-lg flex items-center shadow-md">
            <img src="https://vigpl.com/bm360_dark_logo.png" alt="BM360" className="h-6 w-auto" />
          </div>
        </div>
      </div>

      {/* Left Panel - Brand */}
      <div className="hidden lg:flex lg:w-[55%] relative overflow-hidden">
        {/* Background image */}
        <div className="absolute inset-0" style={{ backgroundImage: 'url(https://vigpl.com/bharat-mandapam.jpg)', backgroundSize: 'cover', backgroundPosition: 'center' }}></div>

        {/* Content */}
        <div className="relative z-10 flex flex-col justify-between p-12 xl:p-16 text-white w-full">
          {/* Logo */}
          <div className="flex items-center gap-4 mb-10">
            <div className="h-14 px-3 bg-white rounded-2xl flex items-center justify-center shadow-lg">
              <img src="https://vigpl.com/bm360_dark_logo.png" alt="BM360 Bharat Mandapam" className="h-9 w-auto" />
            </div>
          </div>

          {/* Hero Content */}
          <div className="flex-1 flex flex-col justify-center">
            <div className="mb-4 inline-flex items-center gap-2 self-start px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-sm text-teal-100">
              <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></span>
              {t('systemStatusOperational')}
            </div>

            <h2 className="text-5xl xl:text-6xl font-bold mb-6 leading-[1.1] tracking-tight">
              Bharat Mandapam<br />
              <span className="bg-gradient-to-r from-emerald-300 to-teal-200 bg-clip-text text-transparent">
                {t('opsPortalHeading')}
              </span>
            </h2>

            <p className="text-lg text-teal-100/90 mb-10 leading-relaxed max-w-lg">
              {t('portalTagline')}
            </p>

            {/* ITPO Secure Gateway */}
            <div className="mb-8 max-w-md rounded-2xl border border-emerald-300/40 bg-emerald-400/10 backdrop-blur-md px-5 py-4 flex items-center gap-4 animate-pulse shadow-[0_0_25px_rgba(52,211,153,0.25)]">
              <div className="relative">
                <span className="absolute inline-flex h-3 w-3 rounded-full bg-emerald-400 opacity-75 animate-ping"></span>
                <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-400"></span>
              </div>
              <div>
                <p className="text-[13px] font-bold tracking-[0.18em] text-emerald-200">{t('itpoSecureGateway')}</p>
                <p className="text-[11px] text-teal-100/80 mt-0.5">{t('encryptedAccess')}</p>
              </div>
              <svg className="w-5 h-5 text-emerald-300 ml-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>

            {/* Feature Cards */}
            <div className="space-y-4 max-w-md">
              <div className="group bg-white/[0.08] backdrop-blur-md rounded-xl p-5 border border-white/15 hover:bg-white/[0.12] hover:border-white/25 transition-all duration-300">
                <div className="flex items-center gap-4">
                  <div className="w-11 h-11 bg-gradient-to-br from-teal-400 to-teal-600 rounded-lg flex items-center justify-center shadow-lg shadow-teal-500/25 group-hover:scale-105 transition-transform">
                    <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-semibold text-white">{t('roleBasedJurisdiction')}</p>
                    <p className="text-sm text-teal-200/80">{t('accessTailored')}</p>
                  </div>
                </div>
              </div>

              <div className="group bg-white/[0.08] backdrop-blur-md rounded-xl p-5 border border-white/15 hover:bg-white/[0.12] hover:border-white/25 transition-all duration-300">
                <div className="flex items-center gap-4">
                  <div className="w-11 h-11 bg-gradient-to-br from-emerald-400 to-teal-500 rounded-lg flex items-center justify-center shadow-lg shadow-emerald-500/25 group-hover:scale-105 transition-transform">
                    <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-semibold text-white">{t('zoneAreaMapping')}</p>
                    <p className="text-sm text-teal-200/80">{t('preciseLocation')}</p>
                  </div>
                </div>
              </div>

              <div className="group bg-white/[0.08] backdrop-blur-md rounded-xl p-5 border border-white/15 hover:bg-white/[0.12] hover:border-white/25 transition-all duration-300">
                <div className="flex items-center gap-4">
                  <div className="w-11 h-11 bg-gradient-to-br from-green-400 to-emerald-500 rounded-lg flex items-center justify-center shadow-lg shadow-green-500/25 group-hover:scale-105 transition-transform">
                    <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-semibold text-white">{t('auditSealed')}</p>
                    <p className="text-sm text-teal-200/80">{t('transparency')}</p>
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* Footer */}
          <div className="mt-10 flex items-center justify-between">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-400"></span>
              </span>
              <p className="text-sm text-teal-100">{t('allRightsReserved')}</p>
            </div>
            <div className="inline-flex items-center px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15">
              <p className="text-sm font-medium text-teal-100">{t('itpoPlatformV2')}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Panel - Login Card */}
      <div className="flex-1 flex items-center justify-center relative overflow-hidden bg-gradient-to-br from-[#eef5f4] via-[#f4f8f7] to-[#e4efee]">
        {/* Dot pattern background */}
        <div className="absolute inset-0 opacity-[0.35] pointer-events-none">
          <div className="absolute inset-0" style={{
            backgroundImage: 'radial-gradient(circle, #94a3b8 1px, transparent 1px)',
            backgroundSize: '24px 24px'
          }}></div>
        </div>

        {/* Subtle decorative elements */}
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-teal-100/50 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-32 -left-32 w-96 h-96 bg-emerald-100/40 rounded-full blur-3xl"></div>

        {/* Right panel top header */}
        <div className="absolute top-8 left-1/2 -translate-x-1/2 flex items-center gap-3">
          <div className="h-11 px-4 bg-white rounded-xl flex items-center shadow-lg shadow-gray-300/40 border border-gray-100">
            <img src="https://vigpl.com/bm360_dark_logo.png" alt="BM360" className="h-7 w-auto" />
          </div>
        </div>

        {/* Login Card */}
        <div className="relative z-10 w-full max-w-md mx-6">
          <div className="bg-white rounded-3xl shadow-2xl shadow-gray-200/60 p-8 sm:p-10 border border-gray-100 border-t-4 border-t-green-500">
            {/* Logo */}
            <div className="mb-8 flex justify-center">
              <div className="bg-white rounded-xl px-4 py-2.5 shadow-md border border-gray-100">
                <img src="https://vigpl.com/bm360_dark_logo.png" alt="BM360" className="h-10 w-auto" />
              </div>
            </div>

            {/* Step Indicator */}
            <div className="mb-10">
              <div className="flex items-center gap-3">
                {/* Step 1 */}
                <div className="flex items-center gap-2.5">
                  <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold transition-all duration-300 ${
                    step === 1 ? 'bg-[#1b8f84] text-white shadow-lg shadow-teal-500/30' :
                    step === 2 ? 'bg-green-500 text-white' : 'bg-gray-200 text-gray-500'
                  }`}>
                    {step === 2 ? (
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : '1'}
                  </div>
                  <div>
                    <p className={`text-sm font-semibold ${step === 1 ? 'text-gray-900' : 'text-gray-400'}`}>{t('account')}</p>
                    <p className={`text-xs ${step === 1 ? 'text-gray-500' : 'text-gray-400'}`}>{t('credentials')}</p>
                  </div>
                </div>

                {/* Connector */}
                <div className="flex-1 h-0.5 bg-gray-200 mx-1 relative">
                  <div className={`absolute inset-0 bg-[#1b8f84] transition-all duration-500 ${step === 2 ? 'w-full' : 'w-0'}`}></div>
                </div>

                {/* Step 2 */}
                <div className="flex items-center gap-2.5">
                  <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold transition-all duration-300 ${
                    step === 2 ? 'bg-[#1b8f84] text-white shadow-lg shadow-teal-500/30' : 'bg-gray-200 text-gray-500'
                  }`}>
                    2
                  </div>
                  <div>
                    <p className={`text-sm font-semibold ${step === 2 ? 'text-gray-900' : 'text-gray-400'}`}>{t('verificationStep')}</p>
                    <p className={`text-xs ${step === 2 ? 'text-gray-500' : 'text-gray-400'}`}>{t('codeStep')}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Header */}
            <div className="mb-8">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 mb-2 tracking-tight">
                {step === 1 ? t('welcomeBack') : t('checkPhone')}
              </h1>
              <div className="mb-3 inline-flex items-center gap-1.5 bg-white/60 backdrop-blur-md border border-emerald-200/60 text-emerald-800 text-[11px] font-bold tracking-widest uppercase px-2.5 py-1 rounded-full shadow-sm">
                <svg className="w-3 h-3 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                {t('bharatMandapamAccess')}
              </div>
              <p className="text-gray-500 leading-relaxed">
                {step === 1
                  ? t('signInWorkspace')
                  : isEmail ? `OTP sent to ${identifier}` : `${t('codeSentTo')} +91 ${identifier}.`
                }
              </p>
            </div>

            {/* Error Message */}
            {error && (
              <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3">
                <svg className="w-5 h-5 text-red-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-sm text-red-600 font-medium">{error}</p>
              </div>
            )}

            {/* Form */}
            {step === 1 && adminMode ? (
              <form onSubmit={handleAdminSubmit} className="space-y-6">
                <div>
                  <label htmlFor="username" className="block text-sm font-semibold text-gray-700 mb-2.5">{t('username')}</label>
                  <input
                    type="text"
                    id="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin"
                    className="w-full px-4 py-2.5 border-2 border-gray-200 rounded-xl sm:py-3 focus:outline-none focus:ring-4 focus:ring-teal-500/10 focus:border-[#1b8f84] text-sm sm:text-base text-gray-900 bg-gray-50/50 placeholder-gray-400 transition-all duration-200"
                    required
                    suppressHydrationWarning
                  />
                </div>
                <div>
                  <label htmlFor="password" className="block text-sm font-semibold text-gray-700 mb-2.5">{t('password')}</label>
                  <input
                    type="password"
                    id="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-4 py-2.5 border-2 border-gray-200 rounded-xl sm:py-3 focus:outline-none focus:ring-4 focus:ring-teal-500/10 focus:border-[#1b8f84] text-sm sm:text-base text-gray-900 bg-gray-50/50 placeholder-gray-400 transition-all duration-200"
                    required
                    suppressHydrationWarning
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-[#0e4c5e] to-[#14586a] text-white py-2.5 px-5 rounded-xl font-semibold text-sm sm:py-3 sm:text-base hover:from-[#14586a] hover:to-[#0b3c4a] focus:outline-none focus:ring-4 focus:ring-teal-500/20 transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-teal-900/25"
                  suppressHydrationWarning
                >
                  {loading ? t('signingIn') : t('signIn')}
                </button>
                <button type="button" onClick={() => { setAdminMode(false); setError('') }} className="w-full text-sm text-[#0f766e] font-semibold hover:underline" suppressHydrationWarning>
                  ← {t('backToMobileLogin')}
                </button>
              </form>
            ) : step === 1 ? (
              <form onSubmit={handleStep1Submit} className="space-y-6">
                {/* Mobile or Email */}
                <div>
                  <label htmlFor="identifier" className="block text-sm font-semibold text-gray-700 mb-2.5">
                    Mobile Number or Email
                  </label>
                  <div className="relative group">
                    {!isEmail && (
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 font-semibold text-lg border-r border-gray-200 pr-4 text-sm sm:text-base">
                        +91
                      </span>
                    )}
                    <input
                      type="text"
                      id="identifier"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={isEmail ? 'you@example.com' : '98765 43210'}
                      className={`w-full ${!isEmail ? 'pl-20' : 'pl-4'} pr-4 py-2.5 border-2 border-gray-200 rounded-xl sm:py-3 focus:outline-none focus:ring-4 focus:ring-teal-500/10 focus:border-[#1b8f84] text-sm sm:text-base text-gray-900 bg-gray-50/50 placeholder-gray-400 transition-all duration-200`}
                      required
                      suppressHydrationWarning
                    />
                  </div>
                  <p className="mt-2 text-xs text-gray-400">
                    {isEmail ? 'Enter your registered email address' : 'Enter 10-digit mobile number'}
                  </p>
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-[#0e4c5e] to-[#14586a] text-white py-2.5 px-5 rounded-xl font-semibold text-sm sm:py-3 sm:text-base hover:from-[#14586a] hover:to-[#0b3c4a] focus:outline-none focus:ring-4 focus:ring-teal-500/20 transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-teal-900/25"
                  suppressHydrationWarning
                >
                  {loading ? (
                    <>
                      <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      {t('sendingCode')}
                    </>
                  ) : (
                    <>
                      {t('continue')}
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                      </svg>
                    </>
                  )}
                </button>

                <button type="button" onClick={() => { setAdminMode(true); setError('') }} className="w-full text-sm text-[#0f766e] font-semibold hover:underline" suppressHydrationWarning>
                  {t('adminItpoLogin')}
                </button>
              </form>
            ) : (
              <form onSubmit={handleStep2Submit} className="space-y-6">
                {/* OTP Input */}
                <div>
                  <label htmlFor="otp" className="block text-sm font-semibold text-gray-700 mb-2.5">
                    {t('verificationCode')}
                  </label>
                  <div className="flex justify-center gap-3" onPaste={(e) => {
                    e.preventDefault()
                    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
                    setOtp(pasted)
                    const next = Math.min(pasted.length, 5)
                    document.getElementById(`otp-${next}`)?.focus()
                  }}>
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <input
                        key={i}
                        id={`otp-${i}`}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={otp[i] || ''}
                        autoFocus={i === 0}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '').slice(-1)
                          const chars = otp.split('')
                          chars[i] = val
                          const joined = chars.join('').slice(0, 6)
                          setOtp(joined)
                          if (val && i < 5) document.getElementById(`otp-${i + 1}`)?.focus()
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Backspace' && !otp[i] && i > 0) {
                            document.getElementById(`otp-${i - 1}`)?.focus()
                          }
                        }}
                        className="w-11 h-12 sm:w-12 sm:h-14 text-center text-lg sm:text-xl font-bold border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-4 focus:ring-teal-500/10 focus:border-[#1b8f84] bg-gray-50/50 text-gray-900 transition-all duration-200"
                        suppressHydrationWarning
                      />
                    ))}
                  </div>
                  <div className="mt-4 p-3 bg-teal-50 border border-teal-100 rounded-lg text-center">
                    <p className="text-sm text-teal-700">
                      In development mode, OTP is returned in the response. In production, OTP is sent via SMS/email.
                    </p>
                  </div>
                </div>

                {/* Resend OTP */}
                <div className="text-center">
                  {countdown > 0 ? (
                    <p className="text-sm text-gray-500">
                      Resend OTP in <span className="font-semibold text-teal-600">{countdown}s</span>
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResendOtp}
                      disabled={resending}
                      className="text-sm text-teal-600 hover:text-teal-700 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                      suppressHydrationWarning
                    >
                      {resending ? t('resending') : t('resendCode')}
                    </button>
                  )}
                </div>

                {/* Verify Button */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-[#0e4c5e] to-[#14586a] text-white py-2.5 px-5 rounded-xl font-semibold text-sm sm:py-3 sm:text-base hover:from-[#14586a] hover:to-[#0b3c4a] focus:outline-none focus:ring-4 focus:ring-teal-500/20 transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-teal-900/25"
                  suppressHydrationWarning
                >
                  {loading ? (
                    <>
                      <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      {t('verifying')}
                    </>
                  ) : (
                    t('verifySignIn')
                  )}
                </button>

                {/* Back Button */}
                <button
                  type="button"
                  onClick={handleBack}
                  className="w-full py-2.5 px-5 border-2 border-gray-200 sm:py-3 rounded-xl font-semibold text-gray-600 hover:bg-gray-50 hover:border-gray-300 transition-all duration-200 flex items-center justify-center gap-2"
                  suppressHydrationWarning
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                  {t('back')}
                </button>
              </form>
            )}

            {/* Mobile App & Support */}
            <div className="mt-6 rounded-2xl border border-gray-200 bg-gray-50/80 p-4">
              <p className="text-[11px] font-bold tracking-[0.16em] text-gray-500 uppercase mb-3 text-center">{t('mobileAppSupport')}</p>
              <a
                href={APK_DOWNLOAD_URL}
                download
                className="w-full bg-gradient-to-r from-[#0e4c5e] to-[#14586a] text-white py-2.5 px-5 rounded-xl font-semibold text-sm sm:py-3 sm:text-base hover:from-[#14586a] hover:to-[#0b3c4a] focus:outline-none focus:ring-4 focus:ring-teal-500/20 transition-all duration-200 flex items-center justify-center gap-2 shadow-lg shadow-teal-900/25"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                {t('downloadAndroidApp')}
              </a>
              <p className="mt-3 text-[11px] text-gray-400 text-center">{t('bm360V19')}</p>
              <div className="mt-3 pt-3 border-t border-gray-200 text-center">
                <a href="mailto:admin@bm360.in" className="text-sm text-[#0f766e] font-semibold hover:underline inline-flex items-center justify-center gap-1.5">
                  <svg className="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 18v-6a9 9 0 0118 0v6" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 19a2 2 0 01-2 2h-1a2 2 0 01-2-2v-3a2 2 0 012-2h3v5zM3 19a2 2 0 002 2h1a2 2 0 002-2v-3a2 2 0 00-2-2H3v5z" />
                  </svg>
                  {t('contactAdmin')}
                </a>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="mt-6 text-center space-y-1">
            <p className="text-xs text-gray-500 font-medium">{t('footerCopy')}</p>
            <p className="text-xs text-gray-400 font-semibold tracking-wide">{t('itpoBharatMandapam')}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
