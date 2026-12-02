import Ionicons from '@expo/vector-icons/Ionicons'
import { StatusBar } from 'expo-status-bar'
import type { ComponentProps, ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '@/components/ThemeProvider'
import { fonts } from '@/lib/theme'

type Props = {
  icon: ComponentProps<typeof Ionicons>['name']
  title: string
  subtitle: string
  footerText: string
  footerLink: string
  onFooterPress: () => void
  children: ReactNode
}

/** Centered page used by the login and sign up screens. */
export function AuthLayout({ icon, title, subtitle, footerText, footerLink, onFooterPress, children }: Props) {
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <View style={{ flex: 1, backgroundColor: theme.page, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}
        >
          <View style={{ width: '100%', maxWidth: 400, gap: 16 }}>
            <View style={{ alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 32,
                  backgroundColor: theme.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 4,
                }}
              >
                <Ionicons name={icon} size={30} color={theme.accent} />
              </View>
              <Text style={{ fontFamily: fonts.sans, fontSize: 24, fontWeight: '700', color: theme.ink, textAlign: 'center' }}>
                {title}
              </Text>
              <Text style={{ fontFamily: fonts.sans, fontSize: 14, color: theme.ink2, textAlign: 'center' }}>{subtitle}</Text>
            </View>

            {children}

            <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4, marginTop: 4 }}>
              <Text style={{ fontFamily: fonts.sans, fontSize: 14, color: theme.ink2 }}>{footerText}</Text>
              <Pressable onPress={onFooterPress} hitSlop={8} accessibilityRole="link">
                <Text style={{ fontFamily: fonts.sans, fontSize: 14, fontWeight: '600', color: theme.accent }}>{footerLink}</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}
