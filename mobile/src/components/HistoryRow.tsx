import Ionicons from '@expo/vector-icons/Ionicons'
import { Image, Pressable, Text, View } from 'react-native'
import { FEATURES, type HistoryItem } from '@/lib/history'
import { fonts, radii, tabular } from '@/lib/theme'
import { featureTint, IconTile } from './FeatureGrid'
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

/** Time only, e.g. "3:09 PM". */
export function formatTime(ms: number) {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

/** "Today", "Yesterday" or "Dec 8": the day a scan belongs to. */
export function formatDay(ms: number) {
  const today = new Date()
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  if (ms >= startOfToday) return 'Today'
  if (ms >= startOfToday - 86_400_000) return 'Yesterday'
  return new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short' })
}

/** Short "when" for the right edge of a row: time today, "Yest. 3:09 PM", or "Dec 8". */
function shortWhen(ms: number) {
  const day = formatDay(ms)
  if (day === 'Today') return formatTime(ms)
  if (day === 'Yesterday') return `Yest. ${formatTime(ms)}`
  return day
}

/** One saved scan as a row inside a ListCard: tinted icon (or photo), title, detail, time. */
export function HistoryRow({
  item,
  onPress,
  onDelete,
  timeOnly,
}: {
  item: HistoryItem
  onPress?: () => void
  onDelete?: () => void
  /** Show just the time (the list is already grouped by day). */
  timeOnly?: boolean
}) {
  const { theme } = useTheme()
  const feature = FEATURES[item.feature]
  const tint = featureTint(theme, item.feature)
  const detail = [item.subtitle, feature?.label].filter((part, i, all) => part && all.indexOf(part) === i).join(' · ')
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${feature?.label ?? 'Scan'}: ${item.title}`}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingLeft: 16,
        paddingRight: onDelete ? 4 : 16,
        paddingVertical: 12,
        backgroundColor: pressed ? theme.raised : theme.card,
      })}
    >
      {item.thumbUri ? (
        <Image source={{ uri: item.thumbUri }} style={{ width: 40, height: 40, borderRadius: radii.media, backgroundColor: theme.raised }} />
      ) : (
        <IconTile icon={feature?.icon ?? 'image-outline'} bg={tint.bg} fg={tint.fg} />
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: 16, lineHeight: 22, fontWeight: '600', color: theme.ink }}>
          {item.title}
        </Text>
        {detail ? (
          <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: theme.ink2 }}>
            {detail}
          </Text>
        ) : null}
      </View>
      <Text style={[{ fontFamily: fonts.sans, fontSize: 13, color: theme.ink2 }, tabular]}>
        {timeOnly ? formatTime(item.createdAt) : shortWhen(item.createdAt)}
      </Text>
      {onDelete ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Delete ${item.title}`}
          hitSlop={4}
          onPress={onDelete}
          style={({ pressed }) => ({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
        >
          <Ionicons name="trash-outline" size={18} color={theme.ink3} />
        </Pressable>
      ) : null}
    </Pressable>
  )
}
