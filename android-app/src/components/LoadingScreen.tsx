import React, { useEffect } from 'react'
import { View, Image, StyleSheet, ActivityIndicator } from 'react-native'

export function LoadingScreen({ onComplete }: { onComplete: () => void }) {
  useEffect(() => {
    const t = setTimeout(onComplete, 3000)
    return () => clearTimeout(t)
  }, [onComplete])

  return (
    <View style={styles.container}>
      <View style={styles.stage}>
        <Image
          source={require('../../assets/loader-banner.jpg')}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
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
