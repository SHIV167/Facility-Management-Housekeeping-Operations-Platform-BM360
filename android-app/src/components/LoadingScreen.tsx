import React, { useEffect, useState } from 'react'
import { View, Text, Image, StyleSheet, ActivityIndicator } from 'react-native'
import { colors } from '../lib/theme'

// Custom loading screen matching the screenshot with building image
export function LoadingScreen({ onComplete }: { onComplete: () => void }) {
  useEffect(() => {
    const t = setTimeout(onComplete, 2500)
    return () => clearTimeout(t)
  }, [onComplete])

  return (
    <View style={styles.container}>
      {/* Top blue sky gradient */}
      <View style={styles.skyGradient} />

      {/* Building image placeholder - would use actual building image */}
      <View style={styles.buildingPlaceholder}>
        <View style={styles.building}>
          <View style={styles.buildingMain} />
          <View style={styles.dome} />
          <View style={styles.pillars}>
            {[...Array(6)].map((_, i) => <View key={i} style={styles.pillar} />)}
          </View>
        </View>
        <View style={styles.fountain} />
        <View style={styles.waterReflection} />
      </View>

      {/* Logo and text */}
      <View style={styles.logoSection}>
        <Image source={require('../../assets/bm360_logo.png')} style={styles.logo} resizeMode="contain" />
        <Text style={styles.bharatText}>BHARAT MANDAPAM</Text>
        <Text style={styles.bharatText}>BHARAT MANDAPAM</Text>
      </View>

      {/* Categories */}
      <View style={styles.categories}>
        <View style={styles.category}>
          <Text style={styles.categoryText}>OPERATIONS</Text>
        </View>
        <View style={styles.category}>
          <Text style={styles.categoryText}>MAINTENANCE</Text>
        </View>
        <View style={styles.category}>
          <Text style={styles.categoryText}>HOUSEKEEPING</Text>
        </View>
      </View>

      {/* Bottom tagline */}
      <View style={styles.bottomSection}>
        <Text style={styles.tagline}>CLEAN SPACES FOR GREATER EXPERIENCES</Text>
        <View style={styles.loadingIndicator}>
          <ActivityIndicator size="small" color="#FF6B35" />
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F5F5' },
  skyGradient: {
    position: 'absolute', top: 0, left: 0, right: 0, height: '60%',
    backgroundColor: 'linear-gradient(180deg, #1E3A8A 0%, #3B82F6 50%, #60A5FA 100%)',
  },
  buildingPlaceholder: {
    position: 'absolute', top: '25%', left: 0, right: 0, height: '40%',
    alignItems: 'center', justifyContent: 'center',
  },
  building: { position: 'relative', width: 280, height: 180 },
  buildingMain: {
    position: 'absolute', bottom: 0, left: 20, right: 20, height: 120,
    backgroundColor: '#E8E8E8', borderRadius: 8,
  },
  dome: {
    position: 'absolute', top: 0, left: 60, right: 60, height: 80,
    backgroundColor: '#D4D4D4', borderRadius: 40, borderTopLeftRadius: 40, borderTopRightRadius: 40,
  },
  pillars: {
    position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-around',
  },
  pillar: { width: 16, height: 100, backgroundColor: '#C0C0C0', borderRadius: 4 },
  fountain: {
    position: 'absolute', bottom: -20, left: 80, right: 80, height: 40,
    backgroundColor: '#BFDBFE', borderRadius: 20,
  },
  waterReflection: {
    position: 'absolute', bottom: -40, left: 60, right: 60, height: 20,
    backgroundColor: '#93C5FD', borderRadius: 10, opacity: 0.5,
  },
  logoSection: {
    position: 'absolute', top: '12%', left: 0, right: 0, alignItems: 'center',
  },
  logo: { width: 100, height: 30 },
  bharatText: {
    fontSize: 14, fontWeight: '800', color: '#FFFFFF', marginTop: 4,
    textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 1 },
  },
  categories: {
    position: 'absolute', top: '38%', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 12,
  },
  category: {
    backgroundColor: 'rgba(255,255,255,0.95)', paddingHorizontal: 16, paddingVertical: 8,
    borderRadius: 20, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 2 },
  },
  categoryText: { fontSize: 11, fontWeight: '800', color: '#1E3A8A', letterSpacing: 0.5 },
  bottomSection: {
    position: 'absolute', bottom: 60, left: 0, right: 0, alignItems: 'center',
  },
  tagline: {
    fontSize: 13, fontWeight: '700', color: '#1E3A8A', textAlign: 'center',
    paddingHorizontal: 40, marginBottom: 20,
  },
  loadingIndicator: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  loadingText: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
})
