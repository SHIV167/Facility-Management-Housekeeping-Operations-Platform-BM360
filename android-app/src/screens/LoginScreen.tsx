import React, { useState, useRef, useEffect } from 'react'
import {
  View, Text, TextInput, TouchableOpacity, Image, ScrollView,
  KeyboardAvoidingView, Platform, ActivityIndicator, StyleSheet, Animated,
} from 'react-native'
import { useAuth } from '../lib/auth'
import { colors, spacing } from '../lib/theme'
import { Ionicons } from '@expo/vector-icons'

export default function LoginScreen() {
  const { loginMobile, loginPassword } = useAuth()
  const [adminMode, setAdminMode] = useState(false)
  const [mobile, setMobile] = useState('')
  const [otp, setOtp] = useState(['', '', '', '', '', ''])
  const [otpSent, setOtpSent] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [countdown, setCountdown] = useState(20)
  const otpRefs = useRef<any[]>([])

  // Marquee animation for bottom illustration
  const marqueeAnim = useRef(new Animated.Value(0))
  useEffect(() => {
    const marqueeLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(marqueeAnim.current, {
          toValue: -200,
          duration: 4000,
          useNativeDriver: true,
        }),
        Animated.timing(marqueeAnim.current, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    )
    marqueeLoop.start()
    return () => marqueeLoop.stop()
  }, [])

  useEffect(() => {
    let timer: number
    if (otpSent && countdown > 0) {
      timer = setTimeout(() => setCountdown(countdown - 1), 1000)
    }
    return () => clearTimeout(timer)
  }, [otpSent, countdown])

  const otpValue = otp.join('')

  const sendOtp = () => {
    const digits = mobile.replace(/\D/g, '')
    if (digits.length !== 10) { setError('Enter a valid 10-digit mobile number'); return }
    setError('')
    setOtpSent(true)
    setCountdown(20)
  }

  const submitMobile = async () => {
    if (otpValue.length !== 6) { setError('Enter the 6-digit verification code'); return }
    setLoading(true); setError('')
    const r = await loginMobile(mobile, otpValue)
    setLoading(false)
    if (!r.ok) setError(r.error || 'Login failed')
  }

  const submitPassword = async () => {
    if (!username.trim() || !password) { setError('Enter username and password'); return }
    setLoading(true); setError('')
    const r = await loginPassword(username.trim(), password)
    setLoading(false)
    if (!r.ok) setError(r.error || 'Invalid credentials')
  }

  const onOtpChange = (text: string, i: number) => {
    const digit = text.replace(/\D/g, '').slice(-1)
    const next = [...otp]; next[i] = digit; setOtp(next)
    if (digit && i < 5) otpRefs.current[i + 1]?.focus()
    if (!digit && i > 0) otpRefs.current[i - 1]?.focus()
  }

  const resendOtp = () => {
    setCountdown(20)
    setError('')
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#F5F5F5' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Dark blue header with logo */}
      <View style={styles.header}>
        <View style={styles.skyGradient} />
        <View style={styles.brandSection}>
          <Image source={require('../../assets/bm360_logo.png')} style={styles.logo} resizeMode="contain" />
          <Text style={styles.bharatText}>BHARAT MANDAPAM</Text>
        </View>
      </View>

      {/* White bottom section */}
      <View style={styles.content}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled">
          {!adminMode && !otpSent && (
            <>
              <View style={styles.inputRow}>
                <Ionicons name="call-outline" size={20} color="#9CA3AF" />
                <TextInput
                  value={mobile} onChangeText={(t) => setMobile(t.replace(/\D/g, '').slice(0, 10))}
                  placeholder="Enter 10-digit Mobile Number"
                  placeholderTextColor="#9CA3AF"
                  keyboardType="phone-pad" maxLength={10} style={styles.input}
                />
              </View>
              <TouchableOpacity style={styles.loginBtn} onPress={sendOtp}>
                <Text style={styles.loginBtnText}>Login</Text>
                <Ionicons name="arrow-forward" size={18} color="#fff" />
              </TouchableOpacity>
            </>
          )}

          {!adminMode && otpSent && (
            <>
              {/* Shield icon with pattern */}
              <View style={styles.shieldContainer}>
                <View style={styles.shieldIcon}>
                  <Ionicons name="shield-checkmark" size={48} color="#fff" />
                  <Ionicons name="lock-closed" size={24} color="#fff" style={styles.lockIcon} />
                </View>
                <View style={styles.shieldRing1} />
                <View style={styles.shieldRing2} />
              </View>

              <Text style={styles.otpTitle}>Enter OTP</Text>
              <Text style={styles.otpSubtitle}>We have sent a 6-digit code to</Text>
              <View style={styles.phoneRow}>
                <Ionicons name="call-outline" size={16} color="#1E3A8A" />
                <Text style={styles.phoneNumber}>{mobile}</Text>
              </View>

              {/* 6 OTP boxes */}
              <View style={styles.otpRow}>
                {otp.map((d, i) => (
                  <TextInput
                    key={i} ref={(r) => { otpRefs.current[i] = r }}
                    value={d} onChangeText={(t) => onOtpChange(t, i)}
                    keyboardType="number-pad" maxLength={1}
                    style={styles.otpBox}
                  />
                ))}
              </View>

              {/* Resend countdown */}
              <View style={styles.resendRow}>
                <Ionicons name="time-outline" size={16} color="#6B7280" />
                <Text style={styles.resendText}>
                  {countdown > 0 ? `Resend OTP in ${String(Math.floor(countdown / 60)).padStart(2, '0')}:${String(countdown % 60).padStart(2, '0')}` : (
                    <TouchableOpacity onPress={resendOtp}>
                      <Text style={styles.resendLink}>Resend OTP</Text>
                    </TouchableOpacity>
                  )}
                </Text>
              </View>

              <TouchableOpacity style={styles.verifyBtn} onPress={submitMobile} disabled={loading}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.verifyBtnText}>Verify</Text>}
              </TouchableOpacity>

              <TouchableOpacity onPress={() => { setOtpSent(false); setOtp(['', '', '', '', '', '']); setError('') }} style={{ marginTop: spacing.md, alignSelf: 'center' }}>
                <Text style={styles.linkText}>← Change mobile number</Text>
              </TouchableOpacity>
            </>
          )}

          {adminMode && (
            <>
              <View style={styles.inputRow}>
                <Ionicons name="person-outline" size={20} color="#9CA3AF" />
                <TextInput value={username} onChangeText={setUsername} placeholder="Username / Email" placeholderTextColor="#9CA3AF" autoCapitalize="none" style={styles.input} />
              </View>
              <View style={styles.inputRow}>
                <Ionicons name="lock-closed-outline" size={20} color="#9CA3AF" />
                <TextInput value={password} onChangeText={setPassword} placeholder="Password" placeholderTextColor="#9CA3AF" secureTextEntry style={styles.input} />
              </View>
              <TouchableOpacity style={styles.loginBtn} onPress={submitPassword} disabled={loading}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.loginBtnText}>Sign In</Text>}
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity onPress={() => { setAdminMode(!adminMode); setError('') }} style={{ marginTop: spacing.lg, alignSelf: 'center' }}>
            <Text style={styles.linkText}>{adminMode ? '← Mobile OTP login' : 'Admin / ITPO Official login'}</Text>
          </TouchableOpacity>

          {/* Bottom cityscape illustration with marquee */}
          <View style={styles.bottomIllustration}>
            <Animated.View style={[styles.marqueeContainer, { transform: [{ translateX: marqueeAnim.current }] }]}>
              <View style={styles.cityLine} />
              <View style={[styles.cityLine, { height: 24, left: 30 }]} />
              <View style={[styles.cityLine, { height: 18, left: 60 }]} />
              <View style={[styles.cityLine, { height: 28, left: 90 }]} />
              <View style={[styles.cityLine, { height: 22, left: 120 }]} />
              <View style={[styles.cityLine, { height: 20, left: 150 }]} />
            </Animated.View>
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  header: { flex: 0.35, backgroundColor: '#1E3A8A', position: 'relative' },
  skyGradient: {
    position: 'absolute', top: 0, left: 0, right: 0, height: '100%',
    backgroundColor: 'linear-gradient(180deg, #1E3A8A 0%, #3B82F6 100%)',
  },
  brandSection: {
    position: 'absolute', bottom: 30, left: 0, right: 0, alignItems: 'center',
  },
  logo: { width: 100, height: 30 },
  bharatText: {
    fontSize: 11, fontWeight: '800', color: '#FFFFFF', marginTop: 4,
    textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 1 },
  },
  content: { flex: 0.65, backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, marginTop: -24 },
  shieldContainer: { alignItems: 'center', justifyContent: 'center', marginVertical: spacing.lg },
  shieldIcon: {
    width: 90, height: 90, borderRadius: 45, backgroundColor: '#1E3A8A',
    alignItems: 'center', justifyContent: 'center', position: 'relative',
  },
  lockIcon: { position: 'absolute', bottom: 18 },
  shieldRing1: { position: 'absolute', width: 140, height: 140, borderRadius: 70, borderWidth: 2, borderColor: '#FFD4A3', opacity: 0.5 },
  shieldRing2: { position: 'absolute', width: 110, height: 110, borderRadius: 55, borderWidth: 2, borderColor: '#FFD4A3', opacity: 0.7 },
  otpTitle: { fontSize: 28, fontWeight: '800', color: '#1E3A8A', textAlign: 'center', marginTop: spacing.md },
  otpSubtitle: { fontSize: 14, color: '#6B7280', textAlign: 'center', marginTop: spacing.sm },
  phoneRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: spacing.sm },
  phoneNumber: { fontSize: 16, fontWeight: '700', color: '#1E3A8A' },
  otpRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.lg, marginBottom: spacing.md },
  otpBox: { width: 48, height: 56, borderRadius: 12, borderWidth: 1.5, borderColor: '#E5E7EB', backgroundColor: '#fff', textAlign: 'center', fontSize: 20, fontWeight: '800', color: '#111827' },
  resendRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: spacing.lg },
  resendText: { fontSize: 13, color: '#6B7280' },
  resendLink: { fontSize: 13, fontWeight: '700', color: '#1E3A8A' },
  verifyBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    height: 56, borderRadius: 16, backgroundColor: '#FF6B35',
  },
  verifyBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F9FAFB', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, paddingHorizontal: spacing.md, marginBottom: spacing.md },
  input: { flex: 1, height: 50, fontSize: 15, color: '#111827', marginLeft: 12 },
  loginBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 54, borderRadius: 14, backgroundColor: '#FF6B35' },
  loginBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  linkText: { color: '#1E3A8A', fontSize: 13, fontWeight: '700' },
  bottomIllustration: { marginTop: 30, alignItems: 'center', opacity: 0.3, height: 40, overflow: 'hidden', width: '100%' },
  marqueeContainer: { flexDirection: 'row', alignItems: 'flex-end', gap: 20, paddingHorizontal: 20 },
  cityLine: { position: 'absolute', bottom: 0, left: 0, width: 2, height: 26, backgroundColor: '#1E3A8A', borderRadius: 1 },
})
