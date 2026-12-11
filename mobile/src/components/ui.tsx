import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import type { ReactNode } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { fonts, radii, tabular } from '@/lib/theme'
import { useTheme } from './ThemeProvider'

type Tone = 'neutral' | 'accent' | 'good' | 'warn' | 'bad'

export function Screen({
  title,
  subtitle,
  children,
  decorationTone = 'none',
  showBack = true,
  onBack,
  titleIcon,
  titleIconColor,
  headerRight,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  decorationTone?: 'blue' | 'purple' | 'green' | 'none'
  showBack?: boolean
  onBack?: () => void
  titleIcon?: keyof typeof Ionicons.glyphMap
  titleIconColor?: string
  headerRight?: ReactNode
}) {
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <View style={{ flex: 1, backgroundColor: theme.page }}>
      <StatusBar style="dark" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 28,
          gap: 16,
        }}
      >
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              {showBack ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Go back"
                  onPress={onBack ?? (() => { if (router.canGoBack()) router.back() })}
                  hitSlop={8}
                  style={({ pressed }) => [
                    {
                      width: 32,
                      height: 44,
                      marginLeft: -6,
                      borderRadius: radii.control,
                      alignItems: 'center',
                      justifyContent: 'center',
                    },
                    pressed && { backgroundColor: theme.raised },
                  ]}
                >
                  <Ionicons name="chevron-back" size={22} color={theme.ink} />
                </Pressable>
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                {titleIcon ? (
                  <Ionicons name={titleIcon} size={22} color={titleIconColor ?? theme.accent} />
                ) : null}
                <Text
                  numberOfLines={1}
                  style={{ fontFamily: fonts.sans, fontSize: 22, fontWeight: '600', color: theme.ink }}
                >
                  {title}
                </Text>
              </View>
            </View>
            {headerRight}
          </View>
          {subtitle ? (
            <Text style={{ fontFamily: fonts.sans, fontSize: 15, lineHeight: 22, color: theme.ink2 }}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {children}
      </ScrollView>
    </View>
  )
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme()
  return (
    <View
      style={[
        {
          backgroundColor: theme.card,
          borderRadius: radii.card,
          borderWidth: 1,
          borderColor: theme.hairline,
          padding: 16,
          gap: 12,
        },
        style,
      ]}
    >
      {children}
    </View>
  )
}

export function SectionHeading({ children, hint }: { children: ReactNode; hint?: string }) {
  const { theme } = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
      <Text style={{ fontFamily: fonts.sans, fontSize: 18, fontWeight: '600', color: theme.ink }}>
        {children}
      </Text>
      {hint ? (
        <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: theme.ink3 }}>{hint}</Text>
      ) : null}
    </View>
  )
}

/** Small caps label above a group of cards (e.g. TOOLS, IDENTIFIED · 5 medicines). */
export function Eyebrow({ children, right }: { children: ReactNode; right?: ReactNode }) {
  const { theme } = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 2, marginBottom: -6 }}>
      <Text style={{ fontFamily: fonts.sans, fontSize: 12, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: theme.ink2 }}>
        {children}
      </Text>
      {typeof right === 'string' ? (
        <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: theme.ink3, ...tabular }}>{right}</Text>
      ) : right ?? null}
    </View>
  )
}

export function Body({
  children,
  muted = false,
  mono = false,
  numberOfLines,
  style,
}: {
  children: ReactNode
  muted?: boolean
  mono?: boolean
  numberOfLines?: number
  style?: StyleProp<TextStyle>
}) {
  const { theme } = useTheme()
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        {
          fontFamily: fonts.sans,
          fontSize: 15,
          lineHeight: 22,
          color: muted ? theme.ink2 : theme.ink,
        },
        mono && tabular,
        style,
      ]}
    >
      {children}
    </Text>
  )
}

export function Button({
  label,
  onPress,
  variant = 'secondary',
  icon,
  disabled,
  loading,
  compact,
}: {
  label: string
  onPress: () => void
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  icon?: keyof typeof Ionicons.glyphMap
  disabled?: boolean
  loading?: boolean
  compact?: boolean
}) {
  const { theme } = useTheme()
  const variants = {
    primary: { backgroundColor: theme.accent, borderColor: theme.accent, color: theme.onAccent },
    secondary: { backgroundColor: theme.card, borderColor: theme.control, color: theme.ink },
    ghost: { backgroundColor: 'transparent', borderColor: 'transparent', color: theme.accent },
    danger: { backgroundColor: theme.dangerSoft, borderColor: theme.dangerLine, color: theme.danger },
  }[variant]

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: variants.backgroundColor,
          borderColor: variants.borderColor,
          minHeight: compact ? 40 : 48,
        },
        pressed && {
          backgroundColor:
            variant === 'primary' ? theme.accentHover : variant === 'danger' ? theme.dangerLine : theme.raised,
        },
        (disabled || loading) && { opacity: 0.5 },
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={variants.color} />
      ) : icon ? (
        <Ionicons name={icon} size={18} color={variants.color} />
      ) : null}
      <Text style={{ fontFamily: fonts.sans, fontSize: 15, fontWeight: '600', color: variants.color }}>
        {label}
      </Text>
    </Pressable>
  )
}

/** The one primary action on a screen (e.g. Describe photo, Read prescription). */
export function ActionButton({
  label,
  onPress,
  icon,
  rightIcon,
  loading,
  disabled,
  color,
}: {
  label: string
  onPress: () => void
  icon?: keyof typeof Ionicons.glyphMap
  rightIcon?: keyof typeof Ionicons.glyphMap
  loading?: boolean
  disabled?: boolean
  color?: string
}) {
  const { theme } = useTheme()
  const fill = color ?? theme.accent
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        {
          minHeight: 48,
          borderRadius: radii.control,
          backgroundColor: fill,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          paddingHorizontal: 20,
        },
        pressed && { backgroundColor: color ?? theme.accentHover },
        (disabled || loading) && { opacity: 0.5 },
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={theme.onAccent} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={20} color={theme.onAccent} /> : null}
          <Text style={{ fontFamily: fonts.sans, fontSize: 15, fontWeight: '600', color: theme.onAccent }}>
            {label}
          </Text>
          {rightIcon ? <Ionicons name={rightIcon} size={18} color={theme.onAccent} /> : null}
        </>
      )}
    </Pressable>
  )
}

export function IconButton({
  name,
  label,
  onPress,
  disabled,
}: {
  name: keyof typeof Ionicons.glyphMap
  label: string
  onPress: () => void
  disabled?: boolean
}) {
  const { theme } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          width: 48,
          height: 48,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: theme.hairline,
          backgroundColor: pressed ? theme.raised : theme.card,
          alignItems: 'center',
          justifyContent: 'center',
        },
        disabled && { opacity: 0.5 },
      ]}
    >
      <Ionicons name={name} size={21} color={theme.ink2} />
    </Pressable>
  )
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const { theme } = useTheme()
  const colors = {
    neutral: { bg: theme.raised, fg: theme.ink2 },
    accent: { bg: theme.accentSoft, fg: theme.accent },
    good: { bg: theme.successSoft, fg: theme.success },
    warn: { bg: theme.warningSoft, fg: theme.warning },
    bad: { bg: theme.dangerSoft, fg: theme.danger },
  }[tone]
  return (
    <View
      style={{
        height: 22,
        paddingHorizontal: 8,
        borderRadius: radii.tag,
        backgroundColor: colors.bg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        alignSelf: 'flex-start',
      }}
    >
      {tone === 'good' ? <Ionicons name="checkmark" size={13} color={colors.fg} /> : null}
      <Text style={{ fontFamily: fonts.sans, fontSize: 12, fontWeight: '600', color: colors.fg }}>
        {label}
      </Text>
    </View>
  )
}

export function Banner({
  title,
  message,
  tone = 'neutral',
}: {
  title: string
  message?: string | null
  tone?: Tone
}) {
  const { theme } = useTheme()
  const colors = {
    neutral: { bg: theme.raised, fg: theme.ink, line: theme.ink2 },
    accent: { bg: theme.accentSoft, fg: theme.ink, line: theme.accent },
    good: { bg: theme.successSoft, fg: theme.ink, line: theme.success },
    warn: { bg: theme.warningSoft, fg: theme.warning, line: theme.warning },
    bad: { bg: theme.dangerSoft, fg: theme.danger, line: theme.danger },
  }[tone]
  const icon = tone === 'bad' ? 'alert-circle' : tone === 'warn' ? 'warning-outline' : 'information-circle-outline'
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 10,
        padding: 14,
        borderRadius: radii.control,
        backgroundColor: colors.bg,
      }}
    >
      <Ionicons name={icon} size={18} color={colors.line} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ fontFamily: fonts.sans, fontSize: 15, lineHeight: 22, fontWeight: '600', color: colors.fg }}>{title}</Text>
        {message ? (
          <Text style={{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color: colors.fg }}>{message}</Text>
        ) : null}
      </View>
    </View>
  )
}

export function Disclaimer({ children }: { children: ReactNode }) {
  const { theme } = useTheme()
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: theme.hairline, paddingTop: 10 }}>
      <Text style={{ fontFamily: fonts.sans, fontSize: 12, lineHeight: 18, color: theme.ink3 }}>
        {children}
      </Text>
    </View>
  )
}

export function SourceTag({ children }: { children: ReactNode }) {
  const { theme } = useTheme()
  return (
    <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: theme.ink3, ...tabular }}>
      {children}
    </Text>
  )
}

export function KeyValue({
  label,
  value,
  mono,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  const { theme } = useTheme()
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 4 }}>
      <Text style={{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color: theme.ink2, width: 104 }}>{label}</Text>
      <Text
        style={[
          { fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color: theme.ink, flex: 1 },
          mono && tabular,
        ]}
      >
        {value}
      </Text>
    </View>
  )
}

export function Bullets({ items, tone }: { items: string[]; tone?: 'bad' | 'warn' }) {
  const { theme } = useTheme()
  const color = tone === 'bad' ? theme.danger : tone === 'warn' ? theme.warning : theme.ink2
  return (
    <View style={{ gap: 6 }}>
      {items.map((item, index) => (
        <View key={`${index}-${item}`} style={{ flexDirection: 'row', gap: 8 }}>
          <Text style={{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color }}>•</Text>
          <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color }}>{item}</Text>
        </View>
      ))}
    </View>
  )
}

export function ConfidenceBar({ value, warning }: { value: number; warning?: boolean }) {
  const { theme } = useTheme()
  const fill = warning ? theme.warning : theme.success
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.raised, overflow: 'hidden' }}>
      <View
        style={{
          height: '100%',
          width: `${Math.min(100, Math.max(2, value * 100))}%`,
          borderRadius: 3,
          backgroundColor: fill,
        }}
      />
    </View>
  )
}

export function EmptyState({ icon, title, text }: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string }) {
  const { theme } = useTheme()
  return (
    <View style={{ alignItems: 'center', paddingVertical: 26, gap: 8 }}>
      <Ionicons name={icon} size={28} color={theme.ink3} />
      <Text style={{ fontFamily: fonts.sans, fontSize: 16, fontWeight: '600', color: theme.ink }}>{title}</Text>
      <Text style={{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color: theme.ink2, textAlign: 'center', maxWidth: 320 }}>
        {text}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: 8,
  },
})
