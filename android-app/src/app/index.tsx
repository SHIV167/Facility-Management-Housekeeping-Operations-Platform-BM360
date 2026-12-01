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
    if (session) {
      router.replace('/dashboard')
    }
  }, [session, loading])

  const handleLoadingComplete = () => {
    setShowLoading(false)
    if (!session && !loading) {
      router.replace('/login')
    }
  }

  if (showLoading) {
    return <LoadingScreen onComplete={handleLoadingComplete} />
  }

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tealDark }}>
      <ActivityIndicator color="#fff" size="large" />
    </View>
  )
}
