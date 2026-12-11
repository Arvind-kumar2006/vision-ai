import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { FeatureGrid, ListCard } from '@/components/FeatureGrid'
import { HistoryRow } from '@/components/HistoryRow'
import { ProfileButton } from '@/components/ProfileButton'
import { useTheme } from '@/components/ThemeProvider'
import { EmptyState, Eyebrow, Screen } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { FEATURES, listHistory, onHistoryChange, type HistoryItem } from '@/lib/history'
import { fonts, radii } from '@/lib/theme'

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
      title={firstName ? `Hello, ${firstName}` : 'Hello'}
      subtitle="What would you like to understand today?"
      showBack={false}
      headerRight={<ProfileButton />}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Scan a photo"
        onPress={() => router.navigate('/camera')}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 16,
          padding: 18,
          borderRadius: radii.card,
          backgroundColor: pressed ? theme.accentHover : theme.accent,
        })}
      >
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: radii.control,
            backgroundColor: 'rgba(255,255,255,0.14)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="camera-outline" size={22} color={theme.onAccent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: fonts.sans, fontSize: 18, lineHeight: 24, fontWeight: '600', color: theme.onAccent }}>
            Scan a photo
          </Text>
          <Text style={{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: theme.onAccent, opacity: 0.8 }}>
            Take a picture, then choose what to check
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={theme.onAccent} />
      </Pressable>

      <View style={{ gap: 12 }}>
        <Eyebrow>Tools</Eyebrow>
        <FeatureGrid onSelect={(key) => router.push(FEATURES[key].route)} />
      </View>

      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: -6 }}>
          <Text style={{ fontFamily: fonts.sans, fontSize: 12, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: theme.ink2 }}>
            Recent scans
          </Text>
          {recent.length > 0 ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => router.navigate('/history')}
              hitSlop={12}
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            >
              <Text style={{ fontFamily: fonts.sans, fontSize: 15, fontWeight: '600', color: theme.accent }}>See all</Text>
            </Pressable>
          ) : null}
        </View>
        {recent.length > 0 ? (
          <ListCard>
            {recent.map((item) => (
              <HistoryRow
                key={item.id}
                item={item}
                onPress={() => router.push({ pathname: '/history/[id]', params: { id: item.id } })}
              />
            ))}
          </ListCard>
        ) : (
          <EmptyState icon="images-outline" title="No scans yet" text="Your scans show up here so you can open them again later." />
        )}
      </View>
    </Screen>
  )
}
