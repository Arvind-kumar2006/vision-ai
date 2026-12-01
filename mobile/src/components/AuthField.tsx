import { Text, TextInput, View, type TextInputProps } from 'react-native'
import { useTheme } from '@/components/ThemeProvider'
import { fonts } from '@/lib/theme'

/** Labelled text box used by the login, sign up and reset screens. */
export function AuthField({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  const { theme } = useTheme()
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontFamily: fonts.sans, fontSize: 13, fontWeight: '600', color: theme.ink2 }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.ink3}
        autoCorrect={false}
        {...props}
        style={{
          minHeight: 46,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: theme.control,
          backgroundColor: theme.card,
          paddingHorizontal: 14,
          fontFamily: fonts.sans,
          fontSize: 14,
          color: theme.ink,
        }}
      />
      {hint ? <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: theme.ink3 }}>{hint}</Text> : null}
    </View>
  )
}
