import React, { useEffect, useState } from 'react'
import { View, ActivityIndicator } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '../lib/auth'
import { LoadingScreen } from '../components/LoadingScreen'
import { colors } from '../lib/theme'

export default function Index() {
  const { session, loading } = useAuth()
  const router = useRouter()
  const [showLoading, setShowLoading] = useState(true)

  useEffect(() => {
    if (loading) return
    if (session) router.replace('/dashboard')
    else {
      // After loading screen, show login
      const t = setTimeout(() => { setShowLoading(false); router.replace('/login') }, 500)
      return () => clearTimeout(t)
    }
  }, [session, loading])

  if (showLoading) {
    return <LoadingScreen onComplete={() => setShowLoading(false)} />
  }

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tealDark }}>
      <ActivityIndicator color="#fff" size="large" />
    </View>
  )
}
