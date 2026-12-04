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
        source={require('../../assets/bharat-mandapam-portrait.jpg')}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
      />
      <View style={styles.dim} pointerEvents="none" />
      <View style={[styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Image source={require('../../assets/bm360_logo.png')} style={styles.logo} resizeMode="contain" />
        <Text style={styles.title}>BM360</Text>
        <Text style={styles.subtitle}>Bharat Mandapam Facility Management</Text>
        <View style={styles.spinnerWrap}>
          <ActivityIndicator size="small" color="#FF6B35" />
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1, backgroundColor: '#0B3C4A',
  },
  dim: {
    position: 'absolute', top: 0, bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(11, 60, 74, 0.72)',
  },
  center: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
  },
  logo: {
    width: 180, height: 51,
  },
  title: {
    marginTop: 18,
    fontSize: 34, fontWeight: '800', color: '#FFFFFF',
    letterSpacing: 2,
  },
  subtitle: {
    marginTop: 6,
    fontSize: 14, fontWeight: '500', color: '#BFE3DA',
    letterSpacing: 0.8,
  },
  spinnerWrap: {
    marginTop: 48,
  },
})
