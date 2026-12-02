import React, { useEffect } from 'react'
import { View, Image, StyleSheet, ActivityIndicator, Dimensions } from 'react-native'

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window')

export function LoadingScreen({ onComplete }: { onComplete: () => void }) {
  useEffect(() => {
    const t = setTimeout(onComplete, 3000)
    return () => clearTimeout(t)
  }, [onComplete])

  // Image aspect ratio: 576x1024 = 0.5625
  const imgRatio = 576 / 1024
  const bannerWidth = SCREEN_W * 0.9
  const bannerHeight = bannerWidth / imgRatio

  return (
    <View style={styles.container}>
      <Image
        source={require('../../assets/loader-banner.jpg')}
        style={[styles.banner, { width: bannerWidth, height: bannerHeight }]}
        resizeMode="contain"
      />
      <ActivityIndicator size="small" color="#FF6B35" style={styles.spinner} />
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1, backgroundColor: '#0B3C4A',
    alignItems: 'center', justifyContent: 'center',
  },
  banner: {
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3, shadowRadius: 16, elevation: 8,
  },
  spinner: {
    marginTop: 24,
  },
})
