import Ionicons from '@expo/vector-icons/Ionicons'
import { Image, Pressable, Text, View } from 'react-native'
import { FEATURES, type HistoryItem } from '@/lib/history'
import { fonts } from '@/lib/theme'
import { useTheme } from './ThemeProvider'

/** "Today, 4:05 pm", "Yesterday, 9:10 am" or "28 Nov, 6:30 pm". */
export function formatWhen(ms: number) {
  const date = new Date(ms)
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  const today = new Date()
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  if (ms >= startOfToday) return `Today, ${time}`
  if (ms >= startOfToday - 86_400_000) return `Yesterday, ${time}`
  return `${date.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`
}

/** One saved scan: photo, feature, result, time. Tap to open; optional delete button. */
export function HistoryRow({ item, onPress, onDelete }: { item: HistoryItem; onPress?: () => void; onDelete?: () => void }) {
  const { theme } = useTheme()
  const feature = FEATURES[item.feature]
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${feature?.label ?? 'Scan'}: ${item.title}`}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({
        opacity: pressed ? 0.8 : 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        borderRadius: 16,
        backgroundColor: theme.card,
        borderWidth: 1,
        borderColor: theme.hairline,
      })}
    >
      {item.thumbUri ? (
        <Image source={{ uri: item.thumbUri }} style={{ width: 56, height: 56, borderRadius: 12, backgroundColor: theme.raised }} />
      ) : (
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 12,
            backgroundColor: theme.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={feature?.icon ?? 'image-outline'} size={24} color={theme.accent} />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: fonts.sans, fontSize: 12, fontWeight: '600', color: theme.accent }}>
          {feature?.label ?? 'Scan'}
        </Text>
        <Text numberOfLines={2} style={{ fontFamily: fonts.sans, fontSize: 15, fontWeight: '600', color: theme.ink }}>
          {item.title}
        </Text>
        {item.subtitle ? (
          <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: 13, color: theme.ink2 }}>
            {item.subtitle}
          </Text>
        ) : null}
        <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: theme.ink3 }}>{formatWhen(item.createdAt)}</Text>
      </View>
      {onDelete ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Delete ${item.title}`}
          hitSlop={8}
          onPress={onDelete}
          style={({ pressed }) => ({ padding: 6, opacity: pressed ? 0.6 : 1 })}
        >
          <Ionicons name="trash-outline" size={20} color={theme.ink3} />
        </Pressable>
      ) : null}
    </Pressable>
  )
}
