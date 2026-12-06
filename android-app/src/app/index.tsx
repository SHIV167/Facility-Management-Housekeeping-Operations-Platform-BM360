import React, { useCallback, useEffect, useState } from 'react'
import { View, ActivityIndicator } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '../lib/auth'
import { LoadingScreen } from '../components/LoadingScreen'
import { colors } from '../lib/theme'

export default function Index() {
  const { session, loading } = useAuth()
  const router = useRouter()
  const [showLoading, setShowLoading] = useState(true)

  const handleLoadingComplete = useCallback(() => {
    setShowLoading(false)
  }, [])

  useEffect(() => {
    if (showLoading || loading) return
    router.replace(session ? '/dashboard' : '/login')
  }, [showLoading, loading, session, router])

  if (showLoading) {
    return <LoadingScreen onComplete={handleLoadingComplete} />
  }

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tealDark }}>
      <ActivityIndicator color="#fff" size="large" />
    </View>
  )
}
