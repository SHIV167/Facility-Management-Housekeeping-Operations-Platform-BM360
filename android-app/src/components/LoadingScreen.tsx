import React, { useEffect, useState } from 'react'
import { View, Text, Image, StyleSheet, ActivityIndicator, Dimensions } from 'react-native'
import { colors } from '../lib/theme'

const { width, height } = Dimensions.get('window')

// Custom loading screen matching the screenshot with building image
export function LoadingScreen({ onComplete }: { onComplete: () => void }) {
  useEffect(() => {
    const t = setTimeout(onComplete, 3000)
    return () => clearTimeout(t)
  }, [onComplete])

  return (
    <View style={styles.container}>
      {/* Background image - portrait-cropped for mobile screens */}
      <Image source={require('../../assets/nataraja-loader.png')} style={styles.backgroundImage} resizeMode="cover" />

      {/* Dark overlay for text readability */}
      <View style={styles.overlay} />

      {/* Content container */}
      <View style={styles.contentContainer}>
        {/* Logo section */}
        <View style={styles.logoSection}>
          <Image source={require('../../assets/bm360_logo.png')} style={styles.logo} resizeMode="contain" />
          <Text style={styles.bharatText}>BHARAT MANDAPAM</Text>
        </View>

        {/* Categories */}
        <View style={styles.categories}>
          <View style={styles.categoryContainer}>
            <Text style={styles.categoryText}>OPERATIONS</Text>
            <View style={styles.divider} />
          </View>
          <View style={styles.categoryContainer}>
            <Text style={styles.categoryText}>MAINTENANCE</Text>
            <View style={styles.divider} />
          </View>
          <View style={styles.categoryContainer}>
            <Text style={styles.categoryText}>HOUSEKEEPING</Text>
          </View>
        </View>

        {/* Bottom tagline */}
        <View style={styles.bottomSection}>
          <Text style={styles.tagline}>CLEAN SPACES</Text>
          <Text style={styles.tagline}>FOR GREATER EXPERIENCES</Text>
          <View style={styles.loadingIndicator}>
            <ActivityIndicator size="small" color="#FF6B35" />
            <Text style={styles.loadingText}>Loading...</Text>
          </View>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  backgroundImage: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    width: width, height: height,
  },
  overlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
  },
  contentContainer: {
    flex: 1, paddingTop: height * 0.1, paddingBottom: height * 0.1, paddingHorizontal: 20,
    justifyContent: 'space-between',
  },
  logoSection: {
    alignItems: 'center',
  },
  logo: { width: width * 0.3, height: width * 0.09 },
  bharatText: {
    fontSize: 14, fontWeight: '800', color: '#FFFFFF', marginTop: 8,
    textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 },
    letterSpacing: 1,
  },
  categories: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    gap: 4,
  },
  categoryContainer: {
    flexDirection: 'row', alignItems: 'center',
  },
  categoryText: {
    fontSize: 12, fontWeight: '700', color: '#FFFFFF',
    textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 },
    letterSpacing: 0.5,
  },
  divider: {
    width: 2, height: 16, backgroundColor: '#FF6B35', marginHorizontal: 8,
  },
  bottomSection: {
    alignItems: 'center',
  },
  tagline: {
    fontSize: 16, fontWeight: '800', color: '#FFFFFF', textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 },
    letterSpacing: 1, lineHeight: 24,
  },
  loadingIndicator: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 24,
  },
  loadingText: {
    fontSize: 14, fontWeight: '600', color: '#FFFFFF',
    textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 },
  },
})
