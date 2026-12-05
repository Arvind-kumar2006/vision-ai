import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { FeatureGrid } from '@/components/FeatureGrid'
import { HistoryRow } from '@/components/HistoryRow'
import { ProfileButton } from '@/components/ProfileButton'
import { useTheme } from '@/components/ThemeProvider'
import { Screen } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { FEATURES, listHistory, onHistoryChange, type HistoryItem } from '@/lib/history'
import { fonts } from '@/lib/theme'

export default function HomeScreen() {
  const { theme } = useTheme()
  const { name } = useAuth()
  const [recent, setRecent] = useState<HistoryItem[]>([])
  const firstName = (name ?? '').trim().split(/\s+/)[0]

  const reload = useCallback(() => setRecent(listHistory({ limit: 3 })), [])
  useFocusEffect(reload)
  useEffect(() => onHistoryChange(reload), [reload])

  return (
    <Screen
      title={firstName ? `Hello, ${firstName}!` : 'Hello!'}
      subtitle="What would you like to understand today?"
      showBack={false}
      headerRight={<ProfileButton />}
    >
      {/* Big scan call-to-action */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Scan a photo"
        onPress={() => router.navigate('/camera')}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 16,
          padding: 16,
          borderRadius: 16,
          backgroundColor: pressed ? theme.accentHover : theme.accent,
        })}
      >
        <View
          style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            backgroundColor: 'rgba(255,255,255,0.16)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="camera" size={26} color={theme.onAccent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: fonts.sans, fontSize: 18, lineHeight: 24, fontWeight: '600', color: theme.onAccent }}>
            Scan a photo
          </Text>
          <Text style={{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: theme.onAccent, opacity: 0.85 }}>
            Take a picture, then choose what to check
          </Text>
        </View>
        <Ionicons name="arrow-forward" size={22} color={theme.onAccent} />
      </Pressable>

      <View style={{ gap: 12 }}>
        <Text style={{ fontFamily: fonts.sans, fontSize: 20, lineHeight: 28, fontWeight: '600', color: theme.ink }}>
          Tools
        </Text>
        <FeatureGrid onSelect={(key) => router.push(FEATURES[key].route)} />
      </View>

      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: fonts.sans, fontSize: 20, lineHeight: 28, fontWeight: '600', color: theme.ink }}>
            Recent scans
          </Text>
          {recent.length > 0 ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => router.navigate('/history')}
              style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 }}
            >
              <Text style={{ fontFamily: fonts.sans, fontSize: 14, fontWeight: '600', color: theme.accent }}>See all</Text>
            </Pressable>
          ) : null}
        </View>
        {recent.length > 0 ? (
          recent.map((item) => (
            <HistoryRow
              key={item.id}
              item={item}
              onPress={() => router.push({ pathname: '/history/[id]', params: { id: item.id } })}
            />
          ))
        ) : (
          <View
            style={{
              alignItems: 'center',
              gap: 8,
              padding: 24,
              borderRadius: 16,
              borderWidth: 1,
              borderStyle: 'dashed',
              borderColor: theme.control,
            }}
          >
            <Ionicons name="images-outline" size={28} color={theme.ink3} />
            <Text style={{ fontFamily: fonts.sans, fontSize: 16, fontWeight: '600', color: theme.ink }}>No scans yet</Text>
            <Text style={{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: theme.ink2, textAlign: 'center' }}>
              Your scans show up here so you can open them again later.
            </Text>
          </View>
        )}
      </View>
    </Screen>
  )
}
