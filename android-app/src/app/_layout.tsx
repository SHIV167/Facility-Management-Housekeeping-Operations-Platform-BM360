import React, { useEffect } from 'react'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AuthProvider } from '../lib/auth'
import { colors } from '../lib/theme'
import { registerForPushNotifications, setupNotificationListeners } from '../lib/notifications'
import Toast from 'react-native-toast-message'

SplashScreen.preventAutoHideAsync().catch(() => {})

export default function RootLayout() {
  useEffect(() => {
    // Hide splash once fonts/assets ready — short delay for logo display
    const t = setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 1200)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    // Register for push notifications
    registerForPushNotifications().catch(console.error)

    // Setup notification listeners
    const cleanup = setupNotificationListeners()

    return () => {
      if (cleanup) cleanup()
    }
  }, [])

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg },
            animation: 'slide_from_right',
          }}
        />
        <Toast />
      </AuthProvider>
    </SafeAreaProvider>
  )
}
