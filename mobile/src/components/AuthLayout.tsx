import Ionicons from '@expo/vector-icons/Ionicons'
import { StatusBar } from 'expo-status-bar'
import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '@/components/ThemeProvider'
import { fonts, radii } from '@/lib/theme'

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

/** Pehchaan mark and name, used at the top of the sign-in pages. */
export function Logo() {
  const { theme } = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: radii.control,
          backgroundColor: theme.accent,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="scan-outline" size={18} color={theme.onAccent} />
      </View>
      <Text style={{ fontFamily: fonts.sans, fontSize: 17, fontWeight: '600', color: theme.ink }}>Pehchaan</Text>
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
          style={{ marginLeft: 8, marginTop: 4, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="chevron-back" size={24} color={theme.ink} />
        </Pressable>
      ) : null}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingTop: onBack ? 8 : 48, paddingBottom: 24 }}
        >
          <View style={{ flex: 1, width: '100%', maxWidth: 400, gap: 16 }}>
            {onBack ? null : <Logo />}
            <View style={{ gap: 4, marginTop: onBack ? 8 : 24, marginBottom: 8 }}>
              <Text style={{ fontFamily: fonts.sans, fontSize: 24, lineHeight: 32, fontWeight: '600', color: theme.ink }}>
                {title}
              </Text>
              <Text style={{ fontFamily: fonts.sans, fontSize: 15, lineHeight: 22, color: theme.ink2 }}>{subtitle}</Text>
            </View>

            {children}

            <View style={{ flex: 1, minHeight: 24 }} />

            {footerLink && onFooterPress ? (
              <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 }}>
                {footerText ? (
                  <Text style={{ fontFamily: fonts.sans, fontSize: 15, color: theme.ink2 }}>{footerText}</Text>
                ) : null}
                <Pressable onPress={onFooterPress} accessibilityRole="link" style={{ minHeight: 48, justifyContent: 'center' }}>
                  <Text style={{ fontFamily: fonts.sans, fontSize: 15, fontWeight: '600', color: theme.accent }}>{footerLink}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}
