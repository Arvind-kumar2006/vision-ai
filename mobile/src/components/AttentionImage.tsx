import Ionicons from '@expo/vector-icons/Ionicons'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { Photo } from '@/lib/photos'
import { fonts } from '@/lib/theme'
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
          borderRadius: 20,
          borderWidth: 1.5,
          borderStyle: 'dashed',
          borderColor: theme.control,
          backgroundColor: theme.raised,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
        }}
      >
        <Ionicons name="image-outline" size={44} color={theme.ink3} />
        <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: theme.ink3 }}>
          Your photo will appear here
        </Text>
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
        borderRadius: 20,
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

      {/* Photo selected pill */}
      <View
        style={{
          position: 'absolute',
          bottom: 12,
          left: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: 12,
          paddingVertical: 6,
          borderRadius: 14,
          backgroundColor: 'rgba(0,0,0,0.65)',
        }}
      >
        <Ionicons name="image-outline" size={15} color="#FFFFFF" />
        <Text style={{ fontFamily: fonts.sans, fontSize: 12, fontWeight: '600', color: '#FFFFFF' }}>
          Photo selected
        </Text>
      </View>

      {onClear ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Remove photo"
          onPress={onClear}
          disabled={disabled}
          hitSlop={8}
          style={({ pressed }) => ({
            position: 'absolute',
            top: 10,
            right: 10,
            width: 32,
            height: 32,
            borderRadius: 16,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? 'rgba(0,0,0,0.9)' : 'rgba(0,0,0,0.7)',
          })}
        >
          <Ionicons name="close" size={18} color="#FFFFFF" />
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
      <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: theme.ink3 }}>
        Less attention {word ? `· “${word}”` : ''} · more on the right
      </Text>
    </View>
  )
}
