import Ionicons from '@expo/vector-icons/Ionicons'
import { Pressable, Text, View } from 'react-native'
import { FEATURES, type Feature } from '@/lib/history'
import type { Palette } from '@/lib/theme'
import { fonts } from '@/lib/theme'
import { useTheme } from './ThemeProvider'

export const FEATURE_ORDER: Feature[] = ['caption', 'prescription', 'product-label', 'plants']

/** Each feature gets its own tint so the four tiles are easy to tell apart at a glance. */
export function featureTint(theme: Palette, key: Feature): { bg: string; fg: string } {
  switch (key) {
    case 'caption':
      return { bg: theme.accentSoft, fg: theme.accent }
    case 'prescription':
      return { bg: theme.dangerSoft, fg: theme.danger }
    case 'product-label':
      return { bg: theme.warningSoft, fg: theme.warning }
    case 'plants':
      return { bg: theme.successSoft, fg: theme.success }
  }
}

/** 2×2 grid of coloured feature tiles. */
export function FeatureGrid({
  onSelect,
  disabled,
}: {
  onSelect: (key: Feature) => void
  disabled?: boolean
}) {
  const { theme } = useTheme()
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {FEATURE_ORDER.map((key) => {
        const f = FEATURES[key]
        const tint = featureTint(theme, key)
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={`${f.label}. ${f.text}`}
            disabled={disabled}
            onPress={() => onSelect(key)}
            style={({ pressed }) => ({
              flexBasis: '46%',
              flexGrow: 1,
              minHeight: 136,
              gap: 8,
              padding: 16,
              borderRadius: 16,
              backgroundColor: tint.bg,
              opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
              transform: [{ scale: pressed ? 0.98 : 1 }],
            })}
          >
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                backgroundColor: theme.card,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name={f.icon} size={26} color={tint.fg} />
            </View>
            <Text style={{ fontFamily: fonts.sans, fontSize: 16, lineHeight: 24, fontWeight: '600', color: theme.ink }}>
              {f.label}
            </Text>
            <Text style={{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: theme.ink2 }}>{f.text}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}
