import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { HistoryRow } from '@/components/HistoryRow'
import { ProfileButton } from '@/components/ProfileButton'
import { useTheme } from '@/components/ThemeProvider'
import { SectionHeading, Screen } from '@/components/ui'
import { FEATURES, listHistory, type Feature, type HistoryItem } from '@/lib/history'
import { fonts } from '@/lib/theme'

const ORDER: Feature[] = ['caption', 'prescription', 'product-label', 'plants']

export default function HomeScreen() {
  const { theme } = useTheme()
  const [recent, setRecent] = useState<HistoryItem[]>([])

  useFocusEffect(
    useCallback(() => {
      setRecent(listHistory({ limit: 3 }))
    }, []),
  )

  return (
    <Screen title="Pehchaan" subtitle="See, read and understand any photo" showBack={false} headerRight={<ProfileButton />}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {ORDER.map((key) => {
          const f = FEATURES[key]
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={`${f.label}. ${f.text}`}
              onPress={() => router.push(f.route)}
              style={({ pressed }) => ({
                flexBasis: '47%',
                flexGrow: 1,
                gap: 10,
                padding: 16,
                borderRadius: 20,
                backgroundColor: theme.card,
                borderWidth: 1,
                borderColor: theme.hairline,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  backgroundColor: theme.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name={f.icon} size={26} color={theme.accent} />
              </View>
              <Text style={{ fontFamily: fonts.sans, fontSize: 16, fontWeight: '600', color: theme.ink }}>{f.label}</Text>
              <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: theme.ink2 }}>{f.text}</Text>
            </Pressable>
          )
        })}
      </View>

      {recent.length > 0 ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <SectionHeading>Recent</SectionHeading>
            <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.navigate('/history')}>
              <Text style={{ fontFamily: fonts.sans, fontSize: 14, fontWeight: '600', color: theme.accent }}>See all</Text>
            </Pressable>
          </View>
          {recent.map((item) => (
            <HistoryRow key={item.id} item={item} onPress={() => router.push({ pathname: '/history/[id]', params: { id: item.id } })} />
          ))}
        </View>
      ) : null}
    </Screen>
  )
}
