import React, { useState, useEffect } from 'react'
import { View, Text, TouchableOpacity, Image, StyleSheet, Animated } from 'react-native'
import { useAuth } from '../lib/auth'
import { api } from '../lib/api'
import { colors } from '../lib/theme'
import { Ionicons } from '@expo/vector-icons'

export interface Tab { key: string; label: string; icon: keyof typeof Ionicons.glyphMap }

export function DashboardShell({
  title, subtitle, role, tabs, activeTab, onTabChange, children, headerRight,
}: {
  title: string; subtitle?: string; role: string
  tabs: Tab[]; activeTab: string; onTabChange: (k: string) => void
  children: React.ReactNode; headerRight?: React.ReactNode
}) {
  const { session, logout } = useAuth()
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    let alive = true
    const load = () => api.get('/api/notifications').then((d) => {
      if (alive && d?.ok) setUnread(d.unread ?? (d.notifications || []).filter((n: any) => !n.read).length)
    }).catch(() => {})
    load()
    const t = setInterval(load, 30000)
    return () => { alive = false; clearInterval(t) }
  }, [])

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Header — mirrors web top bar */}
      <View style={styles.header}>
        <Image source={require('../../assets/bm360_logo.png')} style={styles.logo} resizeMode="contain" />
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          <Text style={styles.sub} numberOfLines={1}>{subtitle || session?.name}</Text>
        </View>
        <View style={styles.rolePill}><Text style={styles.rolePillText}>{role}</Text></View>
        {headerRight}
        <TouchableOpacity onPress={logout} style={styles.logoutBtn}>
          <Ionicons name="log-out-outline" size={18} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Content */}
      <View style={{ flex: 1 }}>{children}</View>

      {/* Bottom tab bar */}
      <View style={styles.tabBar}>
        {tabs.map((t) => {
          const active = t.key === activeTab
          return (
            <TouchableOpacity key={t.key} style={styles.tab} onPress={() => onTabChange(t.key)}>
              <View>
                <Ionicons name={t.icon} size={21} color={active ? colors.primary : colors.textMuted} />
                {t.key === 'notifications' && unread > 0 && (
                  <View style={styles.badge}><Text style={styles.badgeText}>{unread > 9 ? '9+' : unread}</Text></View>
                )}
              </View>
              <Text style={[styles.tabLabel, active && { color: colors.primaryDark }]} numberOfLines={1}>{t.label}</Text>
            </TouchableOpacity>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.tealDark,
    paddingHorizontal: 14, paddingTop: 14, paddingBottom: 12,
  },
  logo: { width: 92, height: 27 },
  title: { color: '#fff', fontSize: 14.5, fontWeight: '800' },
  sub: { color: '#9ec3d0', fontSize: 11 },
  rolePill: { backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 20, paddingHorizontal: 9, paddingVertical: 4, marginRight: 8 },
  rolePillText: { color: '#d7ecea', fontSize: 10.5, fontWeight: '700' },
  logoutBtn: { width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  tabBar: {
    flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.border,
    paddingTop: 6, paddingBottom: 10,
  },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  tabLabel: { fontSize: 10, fontWeight: '600', color: colors.textMuted, marginTop: 3 },
  badge: { position: 'absolute', top: -4, right: -8, backgroundColor: colors.danger, borderRadius: 9, minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  badgeText: { color: '#fff', fontSize: 9, fontWeight: '800' },
})
