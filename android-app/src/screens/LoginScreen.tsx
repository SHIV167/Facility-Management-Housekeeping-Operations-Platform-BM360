import React, { useState, useRef, useEffect } from 'react'
import {
  View, Text, TextInput, TouchableOpacity, Image, ScrollView,
  KeyboardAvoidingView, Platform, ActivityIndicator, StyleSheet, Dimensions, Animated, Alert,
} from 'react-native'
import { useAuth } from '../lib/auth'
import { useRouter } from 'expo-router'
import { api, API_BASE } from '../lib/api'
import { colors, spacing } from '../lib/theme'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as LocalAuthentication from 'expo-local-authentication'
import Toast from 'react-native-toast-message'

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window')

export default function LoginScreen() {
  const { loginOtp, loginPassword, loginBiometric, hasSavedCredentials, saveCredentials } = useAuth()
  const router = useRouter()
  const [adminMode, setAdminMode] = useState(false)
  const [identifier, setIdentifier] = useState('') // mobile or email
  const [otp, setOtp] = useState(['', '', '', '', '', ''])
  const [otpSent, setOtpSent] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [countdown, setCountdown] = useState(0)
  const [biometricAvailable, setBiometricAvailable] = useState(false)
  const otpRefs = useRef<any[]>([])
  const marqueeAnim = useRef(new Animated.Value(0))
  const insets = useSafeAreaInsets()

  // Marquee skyline aspect ratio: 1024x352 = 2.909
  const skylineRatio = 1024 / 352
  const marqueeWidth = SCREEN_W
  const marqueeHeight = marqueeWidth / skylineRatio

  // Infinite marquee for the skyline footer strip
  useEffect(() => {
    const stripW = marqueeWidth // one copy of the skyline
    const tilesPerSet = Math.ceil(SCREEN_W / stripW) + 1
    const setWidth = stripW * tilesPerSet
    const anim = Animated.loop(
      Animated.timing(marqueeAnim.current, {
        toValue: -setWidth,
        duration: setWidth * 20,
        useNativeDriver: true,
      })
    )
    anim.start()
    return () => anim.stop()
  }, [])

  useEffect(() => {
    let timer: number
    if (otpSent && countdown > 0) {
      timer = setTimeout(() => setCountdown(countdown - 1), 1000)
    }
    return () => clearTimeout(timer)
  }, [otpSent, countdown])

  // Check biometric availability
  useEffect(() => {
    const checkBiometric = async () => {
      try {
        const compatible = await LocalAuthentication.hasHardwareAsync()
        const enrolled = await LocalAuthentication.isEnrolledAsync()
        setBiometricAvailable(compatible && enrolled)
      } catch {
        setBiometricAvailable(false)
      }
    }
    checkBiometric()
  }, [])

  const otpValue = otp.join('')

  const handleIdentifierChange = (text: string) => {
    const input = text.trim()
    // Format mobile number with spaces for better readability
    const isEmailInput = input.includes('@')
    if (!isEmailInput) {
      const digits = input.replace(/\D/g, '')
      let formatted = ''
      if (digits.length > 0) formatted = digits.slice(0, 5)
      if (digits.length > 5) formatted += ' ' + digits.slice(5, 10)
      setIdentifier(formatted)
    } else {
      setIdentifier(input)
    }
  }

  const sendOtp = async () => {
    if (!identifier.trim()) { setError('Enter mobile number or email'); return }

    const isEmail = identifier.includes('@')
    const digits = identifier.replace(/\D/g, '')
    if (!isEmail && digits.length < 10) { setError('Enter a valid 10-digit mobile number'); return }

    // Validate email format
    if (isEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!emailRegex.test(identifier)) { setError('Enter a valid email address'); return }
    }

    setError('')
    setLoading(true)
    try {
      // Send clean identifier without spaces for mobile
      const cleanIdentifier = isEmail ? identifier : identifier.replace(/\D/g, '')
      const res = await fetch(`${API_BASE}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleanIdentifier, type: isEmail ? 'email' : 'mobile' }),
      })
      const d = await res.json().catch(() => ({}))
      if (!d.ok) { setError(d.error || 'Failed to send OTP'); setLoading(false); return }
      // In dev mode, show OTP in alert
      if (d.devOtp) {
        Alert.alert('Development OTP', `Your OTP is: ${d.devOtp}`, [{ text: 'OK' }])
      }
      setOtpSent(true)
      setCountdown(30) // Match web: 30 seconds
    } catch {
      setError('Failed to send OTP')
    }
    setLoading(false)
  }

  const submitMobile = async () => {
    if (otpValue.length !== 6) { setError('Enter the 6-digit verification code'); return }
    setLoading(true); setError('')
    // Send clean identifier without spaces for mobile
    const isEmail = identifier.includes('@')
    const cleanIdentifier = isEmail ? identifier : identifier.replace(/\D/g, '')
    const r = await loginOtp(cleanIdentifier, otpValue)
    setLoading(false)
    if (!r.ok) { setError(r.error || 'Login failed'); return }
    // Save credentials for biometric login
    await saveCredentials(cleanIdentifier, 'user')
    router.replace('/dashboard')
  }

  const submitPassword = async () => {
    if (!username.trim() || !password) { setError('Enter username and password'); return }
    setLoading(true); setError('')
    const r = await loginPassword(username.trim(), password)
    setLoading(false)
    if (!r.ok) { setError(r.error || 'Invalid credentials'); return }
    // Save credentials for biometric login
    await saveCredentials(username.trim(), 'admin')
    router.replace('/dashboard')
  }

  const handleBiometricLogin = async () => {
    setLoading(true); setError('')
    const r = await loginBiometric()
    setLoading(false)
    if (!r.ok) { setError(r.error || 'Biometric authentication failed'); return }
    router.replace('/dashboard')
  }

  const onOtpChange = (text: string, i: number) => {
    const digit = text.replace(/\D/g, '').slice(-1)
    const next = [...otp]; next[i] = digit; setOtp(next)
    if (digit && i < 5) otpRefs.current[i + 1]?.focus()
    if (!digit && i > 0) otpRefs.current[i - 1]?.focus()
  }

  const resendOtp = async () => {
    if (resending || countdown > 0) return
    setResending(true)
    setError('')

    const isEmail = identifier.includes('@')

    // Validate email format if using email
    if (isEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!emailRegex.test(identifier)) {
        setError('Enter a valid email address')
        setResending(false)
        return
      }
    } else {
      // Validate mobile number
      const digits = identifier.replace(/\D/g, '')
      if (digits.length < 10) {
        setError('Enter a valid 10-digit mobile number')
        setResending(false)
        return
      }
    }

    // Reset OTP state and resend
    setOtp(['', '', '', '', '', ''])
    await sendOtp()
    Toast.show({
      type: 'success',
      text1: 'OTP Resent',
      text2: 'A new verification code has been sent.',
      position: 'top',
    })
    setResending(false)
  }

  // Calculate isEmail for UI rendering
  const isEmail = identifier.includes('@')

  // Login banner aspect ratio: 1024x728 = 1.4066
  const bannerRatio = 1024 / 728
  const bannerWidth = SCREEN_W
  const bannerHeight = bannerRatio / bannerRatio
  const footerOffset = insets.bottom + 16
  const scrollBottomPadding = marqueeHeight + footerOffset + 88

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#F5F5F5' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Login banner header - text baked into image */}
      <View style={styles.header}>
        <Image
          source={require('../../assets/login-banner.jpg')}
          style={[styles.headerImage, { width: bannerWidth, height: bannerHeight }]}
          resizeMode="contain"
        />
      <
