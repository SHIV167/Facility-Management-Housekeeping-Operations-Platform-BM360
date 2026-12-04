import React, { useEffect } from 'react'
import { View, Image, StyleSheet, ActivityIndicator, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

export function LoadingScreen({ onComplete }: { onComplete: () => void }) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions()
  const insets = useSafeAreaInsets()

  useEffect(() => {
    const t = setTimeout(onComplete, 3000)
    return () => clearTimeout(t)
  }, [onComplete])

  // Image aspect ratio: 576x1024 = 0.5625
  const imgRatio = 576 / 1024
  const availableWidth = Math.max(screenWidth - insets.left - insets.right, 0)
  const availableHeight = Math.max(screenHeight - insets.top - insets.bottom, 1)
  const coverByHeight = availableWidth / availableHeight <= imgRatio
  const bannerWidth = coverByHeight ? availableHeight * imgRatio : availableWidth
  const bannerHeight = coverByHeight ? availableHeight : availableWidth / imgRatio

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View style={styles.stage}>
        <Image
          source={require('../../assets/loader-banner.jpg')}
          style={{ width: bannerWidth, height: bannerHeight }}
          resizeMode="contain"
        />
        <View style={styles.spinnerWrap} pointerEvents="none">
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
  stage: {
    flex: 1, width: '100%', overflow: 'hidden',
    justifyContent: 'flex-end', alignItems: 'center',
  },
  spinnerWrap: {
    position: 'absolute', top: 0, bottom: 0, left: 0, right: 0,
    alignItems: 'center', justifyContent: 'center',
  },
})
