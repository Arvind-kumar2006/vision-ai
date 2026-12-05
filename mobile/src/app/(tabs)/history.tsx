import Ionicons from '@expo/vector-icons/Ionicons'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { HistoryRow } from '@/components/HistoryRow'
import { ProfileButton } from '@/components/ProfileButton'
import { useTheme } from '@/components/ThemeProvider'
import { Button, EmptyState, Screen } from '@/components/ui'
import { clearHistory, deleteHistory, listHistory, onHistoryChange, syncHistory, type Feature, type HistoryItem } from '@/lib/history'
import { fonts } from '@/lib/theme'

const FILTERS: { label: string; feature?: Feature }[] = [
  { label: 'All' },
  { label: 'Caption', feature: 'caption' },
  { label: 'Prescriptions', feature: 'prescription' },
  { label: 'Food', feature: 'product-label' },
  { label: 'Plants', feature: 'plants' },
]

export default function HistoryScreen() {
  const { theme } = useTheme()
  const [items, setItems] = useState<HistoryItem[]>([])
  const [hasAny, setHasAny] = useState(false)
  const [feature, setFeature] = useState<Feature | undefined>(undefined)
  const [query, setQuery] = useState('')

  const reload = useCallback(() => {
    setItems(listHistory({ feature, query }))
    setHasAny(listHistory({ limit: 1 }).length > 0)
  }, [feature, query])

  useFocusEffect(
    useCallback(() => {
      reload()
      void syncHistory()
    }, [reload]),
  )
  // Scans from your other phones arrive in the background.
  useEffect(() => onHistoryChange(reload), [reload])

  const confirmClear = () =>
    Alert.alert('Clear history?', 'Your scans will be removed from your account on every phone, and photos from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: () => {
          clearHistory()
          reload()
        },
      },
    ])

  return (
    <Screen title="History" subtitle="Saved to your account" showBack={false} headerRight={<ProfileButton />}>
      {!hasAny ? (
        <View style={{ gap: 16 }}>
          <EmptyState icon="time-outline" title="No scans yet" text="Scan a photo and your results will show up here." />
          <Button label="Scan a photo" icon="camera" onPress={() => router.navigate('/camera')} />
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              minHeight: 52,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: theme.control,
              backgroundColor: theme.card,
              paddingHorizontal: 16,
            }}
          >
            <Ionicons name="search" size={20} color={theme.ink3} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search scans"
              placeholderTextColor={theme.ink3}
              accessibilityLabel="Search scans"
              autoCorrect={false}
              returnKeyType="search"
              style={{ flex: 1, minHeight: 48, fontFamily: fonts.sans, fontSize: 16, color: theme.ink }}
            />
            {query ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={() => setQuery('')}
                style={{ width: 40, height: 48, alignItems: 'center', justifyContent: 'center' }}
              >
                <Ionicons name="close-circle" size={20} color={theme.ink3} />
              </Pressable>
            ) : null}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {FILTERS.map((filter) => {
              const active = filter.feature === feature
              return (
                <Pressable
                  key={filter.label}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setFeature(filter.feature)}
                  style={({ pressed }) => ({
                    minHeight: 48,
                    justifyContent: 'center',
                    paddingHorizontal: 16,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: active ? theme.accent : theme.hairline,
                    backgroundColor: active ? theme.accent : theme.card,
                    opacity: pressed ? 0.8 : 1,
                  })}
                >
                  <Text
                    style={{
                      fontFamily: fonts.sans,
                      fontSize: 14,
                      fontWeight: '600',
                      color: active ? theme.onAccent : theme.ink2,
                    }}
                  >
                    {filter.label}
                  </Text>
                </Pressable>
              )
            })}
          </ScrollView>

          {items.length === 0 ? (
            <View style={{ gap: 12 }}>
              <EmptyState icon="search-outline" title="No matches" text="Try another word or filter." />
              <Button
                label="Clear search and filter"
                variant="secondary"
                onPress={() => {
                  setQuery('')
                  setFeature(undefined)
                }}
              />
            </View>
          ) : (
            items.map((item) => (
              <HistoryRow
                key={item.id}
                item={item}
                onPress={() => router.push({ pathname: '/history/[id]', params: { id: item.id } })}
                onDelete={() => {
                  deleteHistory(item.id)
                  reload()
                }}
              />
            ))
          )}
          <Button label="Clear history" icon="trash-outline" variant="danger" onPress={confirmClear} />
        </View>
      )}
    </Screen>
  )
}
