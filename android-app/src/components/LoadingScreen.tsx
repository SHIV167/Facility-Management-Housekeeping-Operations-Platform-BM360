import React, { useEffect } from 'react'
import { View, Image, StyleSheet, ActivityIndicator, Text } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

export function LoadingScreen({ onComplete }: { onComplete: () => void }) {
  const insets = useSafeAreaInsets()

  useEffect(() => {
    const t = setTimeout(onComplete, 3000)
    return () => clearTimeout(t)
  }, [onComplete])

  return (
    <View style={styles.container}>
      <Image
        source={require('../../assets/loader-banner.jpg')}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
      />
      <View style={[styles.header, { paddingTop: insets.top + 24 }]} pointerEvents="none">
        <Image source={require('../../assets/bm360_logo.png')} style={styles.logo} resizeMode="contain" />
        <Text style={styles.title}>BM360</Text>
        <Text style={styles.subtitle}>Facility Management</Text>
      </View>
      <View style={styles.spinnerWrap} pointerEvents="none">
        <ActivityIndicator size="small" color="#FF6B35" />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1, backgroundColor: '#0B3C4A',
  },
  header: {
    position: 'absolute', top: 0, left: 0, right: 0,
    alignItems: 'center',
  },
  logo: {
    width: 84, height: 84,
  },
  title: {
    marginTop: 10,
    fontSize: 26, fontWeight: '800', color: '#FFFFFF',
    letterSpacing: 1.5,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 13, fontWeight: '500', color: '#BFE3DA',
    letterSpacing: 0.6,
  },
  spinnerWrap: {
    position: 'absolute', top: 0, bottom: 0, left: 0, right: 0,
    alignItems: 'center', justifyContent: 'center',
  },
})
