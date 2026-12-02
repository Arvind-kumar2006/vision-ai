import Ionicons from '@expo/vector-icons/Ionicons'
import { StatusBar } from 'expo-status-bar'
import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '@/components/ThemeProvider'
import { fonts } from '@/lib/theme'

type Props = {
  title: string
  subtitle: string
  footerText?: string
  footerLink?: string
  onFooterPress?: () => void
  /** Shows a back arrow at the top-left (forgot / reset password). */
  onBack?: () => void
  children: ReactNode
}

/** Pehchaan logo and name, used at the top of the sign-in pages. */
export function Logo() {
  const { theme } = useTheme()
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 16,
          backgroundColor: theme.accent,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="scan" size={32} color={theme.onAccent} />
      </View>
      <Text style={{ fontFamily: fonts.sans, fontSize: 20, lineHeight: 28, fontWeight: '700', color: theme.accent }}>
        Pehchaan
      </Text>
    </View>
  )
}

/** Page used by the login, sign up, forgot and reset password screens. */
export function AuthLayout({ title, subtitle, footerText, footerLink, onFooterPress, onBack, children }: Props) {
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <View style={{ flex: 1, backgroundColor: theme.page, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <StatusBar style="dark" />
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={onBack}
          style={{ marginLeft: 8, marginTop: 8, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="arrow-back" size={24} color={theme.ink} />
        </Pressable>
      ) : null}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}
        >
          <View style={{ width: '100%', maxWidth: 400, gap: 16 }}>
            <Logo />
            <View style={{ gap: 4, marginTop: 8, marginBottom: 8 }}>
              <Text style={{ fontFamily: fonts.sans, fontSize: 24, lineHeight: 32, fontWeight: '700', color: theme.ink, textAlign: 'center' }}>
                {title}
              </Text>
              <Text style={{ fontFamily: fonts.sans, fontSize: 16, lineHeight: 24, color: theme.ink2, textAlign: 'center' }}>
                {subtitle}
              </Text>
            </View>

            {children}

            {footerLink && onFooterPress ? (
              <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 }}>
                {footerText ? (
                  <Text style={{ fontFamily: fonts.sans, fontSize: 14, color: theme.ink2 }}>{footerText}</Text>
                ) : null}
                <Pressable onPress={onFooterPress} accessibilityRole="link" style={{ minHeight: 48, justifyContent: 'center' }}>
                  <Text style={{ fontFamily: fonts.sans, fontSize: 14, fontWeight: '600', color: theme.accent }}>{footerLink}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

/** "──── or ────" divider. */
export function OrDivider() {
  const { theme } = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: theme.hairline }} />
      <Text style={{ fontFamily: fonts.sans, fontSize: 14, color: theme.ink3 }}>or</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: theme.hairline }} />
    </View>
  )
}

/** Small text link with a 48 px touch area. */
export function TextLink({ label, onPress, align = 'flex-end' }: { label: string; onPress: () => void; align?: 'flex-end' | 'center' }) {
  const { theme } = useTheme()
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={{ alignSelf: align, minHeight: 48, justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.sans, fontSize: 14, fontWeight: '600', color: theme.accent }}>{label}</Text>
    </Pressable>
  )
}
