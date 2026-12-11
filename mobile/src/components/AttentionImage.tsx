import Ionicons from '@expo/vector-icons/Ionicons'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { Photo } from '@/lib/photos'
import { fonts, radii } from '@/lib/theme'
import { useTheme } from './ThemeProvider'

/** Draws the API's per-word attention grid on top of the photo. */
export function AttentionImage({
  photo,
  grid,
  onClear,
  disabled,
}: {
  photo: Photo | null
  grid?: number[][] | null
  onClear?: () => void
  disabled?: boolean
}) {
  const { theme } = useTheme()
  if (!photo) {
    return (
      <View
        style={{
          aspectRatio: 4 / 3,
          borderRadius: radii.media,
          backgroundColor: theme.raised,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
        }}
      >
        <Text style={{ fontFamily: fonts.sans, fontSize: 14, color: theme.ink2 }}>Photo</Text>
      </View>
    )
  }

  const aspect = photo.width > 0 && photo.height > 0 ? photo.width / photo.height : 4 / 3
  const values = grid ? grid.flat() : []
  const max = values.length ? Math.max(...values, 0.0001) : 0

  return (
    <View
      style={{
        aspectRatio: aspect,
        borderRadius: radii.media,
        overflow: 'hidden',
        backgroundColor: theme.raised,
      }}
    >
      <Image source={{ uri: photo.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      {grid && max > 0 ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {grid.map((row, rowIndex) => (
            <View key={rowIndex} style={{ flex: 1, flexDirection: 'row' }}>
              {row.map((value, colIndex) => {
                const opacity = Math.max(0, value / max) * 0.72
                return (
                  <View
                    key={colIndex}
                    style={{
                      flex: 1,
                      backgroundColor: opacity > 0.03 ? `rgba(230,62,17,${opacity.toFixed(3)})` : 'transparent',
                    }}
                  />
                )
              })}
            </View>
          ))}
        </View>
      ) : null}

      {onClear ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Remove photo"
          onPress={onClear}
          disabled={disabled}
          hitSlop={8}
          style={({ pressed }) => ({
            position: 'absolute',
            top: 8,
            right: 8,
            width: 36,
            height: 36,
            borderRadius: radii.control,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? 'rgba(20,25,31,0.9)' : 'rgba(20,25,31,0.72)',
          })}
        >
          <Ionicons name="close" size={20} color="#FFFFFF" />
        </Pressable>
      ) : null}
    </View>
  )
}

export function HeatmapLegend({ word }: { word?: string }) {
  const { theme } = useTheme()
  return (
    <View style={{ gap: 4 }}>
      <View
        style={{
          height: 8,
          borderRadius: 4,
          backgroundColor: 'rgba(0,0,0,0.2)',
        }}
      />
      <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: theme.ink3, fontVariant: ['tabular-nums'] }}>
        Less attention {word ? `· “${word}”` : ''} · more on the right
      </Text>
    </View>
  )
}
