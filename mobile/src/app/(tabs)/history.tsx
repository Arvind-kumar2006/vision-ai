import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { HistoryRow } from '@/components/HistoryRow'
import { ProfileButton } from '@/components/ProfileButton'
import { useTheme } from '@/components/ThemeProvider'
import { Button, EmptyState, Screen } from '@/components/ui'
import { clearHistory, deleteHistory, listHistory, type Feature, type HistoryItem } from '@/lib/history'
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

  useFocusEffect(reload)

  const confirmClear = () =>
    Alert.alert('Clear history?', 'All saved scans and photos will be removed from this phone.', [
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
    <Screen title="History" subtitle="Saved only on this phone" showBack={false} headerRight={<ProfileButton />}>
      {!hasAny ? (
        <EmptyState icon="time-outline" title="No scans yet" text="Your results will show up here." />
      ) : (
        <View style={{ gap: 10 }}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search scans"
            placeholderTextColor={theme.ink3}
            accessibilityLabel="Search scans"
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="while-editing"
            style={{
              minHeight: 46,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: theme.control,
              backgroundColor: theme.card,
              paddingHorizontal: 14,
              fontFamily: fonts.sans,
              fontSize: 14,
              color: theme.ink,
            }}
          />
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
                    paddingHorizontal: 14,
                    paddingVertical: 8,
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
                      fontSize: 13,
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
            <EmptyState icon="search-outline" title="No matches" text="Try another word or filter." />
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
