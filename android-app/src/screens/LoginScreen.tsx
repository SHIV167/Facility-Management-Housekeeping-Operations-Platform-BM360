import React, { useState, useRef, useEffect } from 'react'
import {
  View, Text, TextInput, TouchableOpacity, Image, ScrollView,
  KeyboardAvoidingView, Platform, ActivityIndicator, StyleSheet, Animated,
} from 'react-native'
import { useAuth } from '../lib/auth'
import { colors, radius, spacing } from '../lib/theme'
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

  const otpValue = otp.join('')

  const sendOtp = () => {
    const digits = mobile.replace(/\D/g, '')
    if (digits.length !== 10) { setError('Enter a valid 10-digit mobile number'); return }
    setError('')
    setOtpSent(true)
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

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#F5F5F5' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Dark blue header with building */}
      <View style={styles.header}>
        <View style={styles.skyGradient} />
        {/* Building illustration */}
        <View style={styles.buildingSection}>
          <View style={styles.building}>
            <View style={styles.buildingMain} />
            <View style={styles.dome} />
            <View style={styles.pillars}>
              {[...Array(6)].map((_, i) => <View key={i} style={styles.pillar} />)}
            </View>
          </View>
          <View style={styles.fountain} />
          <View style={styles.waterReflection} />
        </View>

        {/* Logo and branding */}
        <View style={styles.brandSection}>
          <Image source={require('../../assets/bm360_logo.png')} style={styles.logo} resizeMode="contain" />
          <Text style={styles.bharatText}>BHARAT MANDAPAM</Text>
          <View style={styles.divider} />
          <Text style={styles.categories}>OPERATIONS | MAINTENANCE | HOUSEKEEPING</Text>
        </View>
      </View>

      {/* White bottom section */}
      <View style={styles.content}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Login</Text>

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={16} color={colors.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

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
              <Text style={styles.otpLabel}>Verification Code</Text>
              <View style={styles.otpRow}>
                {otp.map((d, i) => (
                  <TextInput
                    key={i} ref={(r) => { otpRefs.current[i] = r }}
                    value={d} onChangeText={(t) => onOtpChange(t, i)}
                    keyboardType="number-pad" maxLength={1}
                    style={[styles.otpBox, d ? styles.otpBoxFilled : null]}
                  />
                ))}
              </View>
              <Text style={styles.demoHint}>Demo OTP: 123456</Text>
              <TouchableOpacity style={[styles.loginBtn, { marginTop: spacing.lg }]} onPress={submitMobile} disabled={loading}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.loginBtnText}>Verify & Sign In</Text>}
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

          {/* Bottom building illustration with marquee */}
          <View style={styles.bottomIllustration}>
            <Animated.View style={[styles.marqueeContainer, { transform: [{ translateX: marqueeAnim.current }] }]}>
              <View style={styles.buildingLine} />
              <View style={[styles.buildingLine, { height: 20, left: 40 }]} />
              <View style={[styles.buildingLine, { height: 16, left: 80 }]} />
              <View style={[styles.buildingLine, { height: 24, left: 120 }]} />
              <View style={[styles.buildingLine, { height: 18, left: 160 }]} />
              <View style={[styles.buildingLine, { height: 22, left: 200 }]} />
            </Animated.View>
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  header: { flex: 1.1, backgroundColor: '#1E3A8A', position: 'relative' },
  skyGradient: {
    position: 'absolute', top: 0, left: 0, right: 0, height: '60%',
    backgroundColor: 'linear-gradient(180deg, #1E3A8A 0%, #3B82F6 50%, #60A5FA 100%)',
  },
  buildingSection: {
    position: 'absolute', top: '25%', left: 0, right: 0, alignItems: 'center',
  },
  building: { position: 'relative', width: 240, height: 160 },
  buildingMain: {
    position: 'absolute', bottom: 0, left: 15, right: 15, height: 100,
    backgroundColor: '#E8E8E8', borderRadius: 6,
  },
  dome: {
    position: 'absolute', top: 0, left: 50, right: 50, height: 70,
    backgroundColor: '#D4D4D4', borderRadius: 35, borderTopLeftRadius: 35, borderTopRightRadius: 35,
  },
  pillars: {
    position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-around',
  },
  pillar: { width: 12, height: 80, backgroundColor: '#C0C0C0', borderRadius: 3 },
  fountain: {
    position: 'absolute', bottom: -15, left: 60, right: 60, height: 30,
    backgroundColor: '#BFDBFE', borderRadius: 15,
  },
  waterReflection: {
    position: 'absolute', bottom: -30, left: 45, right: 45, height: 15,
    backgroundColor: '#93C5FD', borderRadius: 8, opacity: 0.5,
  },
  brandSection: {
    position: 'absolute', bottom: 40, left: 0, right: 0, alignItems: 'center',
  },
  logo: { width: 80, height: 24 },
  bharatText: {
    fontSize: 11, fontWeight: '800', color: '#FFFFFF', marginTop: 4,
    textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 1 },
  },
  divider: { width: 1, height: 16, backgroundColor: 'rgba(255,255,255,0.3)', marginVertical: 8 },
  categories: {
    fontSize: 9, fontWeight: '700', color: '#FFFFFF', letterSpacing: 1,
    textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 1 },
  },
  content: { flex: 1, backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, marginTop: -24 },
  title: { fontSize: 28, fontWeight: '800', color: '#1E3A8A', marginBottom: spacing.lg, marginTop: spacing.sm },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.dangerBg, borderRadius: 10, padding: 12, marginBottom: spacing.md },
  errorText: { color: colors.danger, fontSize: 13, fontWeight: '600', flex: 1 },
  inputRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#F9FAFB',
    borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, paddingHorizontal: spacing.md, marginBottom: spacing.md,
  },
  input: { flex: 1, height: 50, fontSize: 15, color: '#111827', marginLeft: 12 },
  loginBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    height: 54, borderRadius: 14, backgroundColor: '#FF6B35',
  },
  loginBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  otpLabel: { fontSize: 14, fontWeight: '600', color: '#374151', marginBottom: spacing.sm },
  otpRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md },
  otpBox: { width: 44, height: 52, borderRadius: 10, borderWidth: 1.5, borderColor: '#E5E7EB', backgroundColor: '#F9FAFB', textAlign: 'center', fontSize: 18, fontWeight: '800', color: '#111827' },
  otpBoxFilled: { borderColor: '#FF6B35', backgroundColor: '#FFF7ED' },
  demoHint: { textAlign: 'center', fontSize: 12, color: '#9CA3AF', marginTop: spacing.md },
  linkText: { color: '#1E3A8A', fontSize: 13, fontWeight: '700' },
  bottomIllustration: { marginTop: 30, alignItems: 'center', opacity: 0.3, height: 40, overflow: 'hidden', width: '100%' },
  marqueeContainer: { flexDirection: 'row', alignItems: 'flex-end', gap: 20, paddingHorizontal: 20 },
  buildingLine: { width: 2, height: 24, backgroundColor: '#1E3A8A', borderRadius: 1 },
})
