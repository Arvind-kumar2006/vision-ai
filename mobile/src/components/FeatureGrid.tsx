import Ionicons from '@expo/vector-icons/Ionicons'
import { Children, Fragment, type ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { FEATURES, type Feature } from '@/lib/history'
import type { Palette } from '@/lib/theme'
import { fonts, radii } from '@/lib/theme'
import { useTheme } from './ThemeProvider'

export const FEATURE_ORDER: Feature[] = ['caption', 'prescription', 'product-label', 'plants']

/** Icon-tile tint per feature, used in recent-scan rows so they are easy to tell apart. */
export function featureTint(theme: Palette, key: Feature): { bg: string; fg: string } {
  switch (key) {
    case 'caption':
      return { bg: theme.accentSoft, fg: theme.accent }
    case 'prescription':
      return { bg: theme.raised, fg: theme.ink2 }
    case 'product-label':
      return { bg: theme.dangerSoft, fg: theme.danger }
    case 'plants':
      return { bg: theme.successSoft, fg: theme.success }
  }
}

/** White card holding rows separated by hairlines. */
export function ListCard({ children }: { children: ReactNode }) {
  const { theme } = useTheme()
  const rows = Children.toArray(children).filter(Boolean)
  return (
    <View
      style={{
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: theme.hairline,
        backgroundColor: theme.card,
        overflow: 'hidden',
      }}
    >
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 ? <View style={{ height: 1, backgroundColor: theme.hairline }} /> : null}
          {row}
        </Fragment>
      ))}
    </View>
  )
}

/** 40×40 rounded icon tile. */
export function IconTile({ icon, bg, fg }: { icon: keyof typeof Ionicons.glyphMap; bg: string; fg: string }) {
  return (
    <View style={{ width: 40, height: 40, borderRadius: radii.control, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={20} color={fg} />
    </View>
  )
}

/** The four tools as one list card: icon tile, name, one line, chevron. */
export function FeatureGrid({ onSelect, disabled }: { onSelect: (key: Feature) => void; disabled?: boolean }) {
  const { theme } = useTheme()
  return (
    <ListCard>
      {FEATURE_ORDER.map((key) => {
        const f = FEATURES[key]
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={`${f.label}. ${f.text}`}
            disabled={disabled}
            onPress={() => onSelect(key)}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              paddingHorizontal: 16,
              paddingVertical: 14,
              backgroundColor: pressed ? theme.raised : theme.card,
              opacity: disabled ? 0.5 : 1,
            })}
          >
            <IconTile icon={f.icon} bg={theme.accentSoft} fg={theme.accent} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: fonts.sans, fontSize: 16, lineHeight: 22, fontWeight: '600', color: theme.ink }}>{f.label}</Text>
              <Text style={{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: theme.ink2 }}>{f.text}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.ink3} />
          </Pressable>
        )
      })}
    </ListCard>
  )
}
