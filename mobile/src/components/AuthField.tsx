import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native'
import { useTheme } from '@/components/ThemeProvider'
import { fonts, radii } from '@/lib/theme'

type Props = TextInputProps & {
  label: string
  hint?: string
  /** Shown in red under the box; also turns the border red. */
  error?: string | null
  /** Small link at the right of the label row, e.g. "Forgot password?". */
  action?: { label: string; onPress: () => void }
}

/** Labelled text box used by the login and sign up screens. Password boxes get a show/hide eye. */
export function AuthField({ label, hint, error, action, secureTextEntry, ...props }: Props) {
  const { theme } = useTheme()
  const [focused, setFocused] = useState(false)
  const [hidden, setHidden] = useState(true)
  const isPassword = Boolean(secureTextEntry)
  const border = error ? theme.danger : focused ? theme.accent : theme.control

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: fonts.sans, fontSize: 13, lineHeight: 18, fontWeight: '500', color: theme.ink }}>{label}</Text>
        {action ? (
          <Pressable
            accessibilityRole="link"
            onPress={action.onPress}
            hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}
          >
            <Text style={{ fontFamily: fonts.sans, fontSize: 13, lineHeight: 18, fontWeight: '500', color: theme.accent }}>
              {action.label}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: 48,
          borderRadius: radii.control,
          borderWidth: focused || error ? 2 : 1,
          borderColor: border,
          backgroundColor: theme.card,
        }}
      >
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={theme.ink3}
          autoCorrect={false}
          {...props}
          secureTextEntry={isPassword && hidden}
          onFocus={(e) => { setFocused(true); props.onFocus?.(e) }}
          onBlur={(e) => { setFocused(false); props.onBlur?.(e) }}
          style={{
            flex: 1,
            minHeight: 48,
            paddingHorizontal: 16,
            fontFamily: fonts.sans,
            fontSize: 15,
            color: theme.ink,
          }}
        />
        {isPassword ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            onPress={() => setHidden((h) => !h)}
            style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={theme.ink2} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessibilityRole="alert">
          <Ionicons name="alert-circle" size={16} color={theme.danger} />
          <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: theme.danger }}>{error}</Text>
        </View>
      ) : hint ? (
        <Text style={{ fontFamily: fonts.sans, fontSize: 12, lineHeight: 16, color: theme.ink3 }}>{hint}</Text>
      ) : null}
    </View>
  )
}
