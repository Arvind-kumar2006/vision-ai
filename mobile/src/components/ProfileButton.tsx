import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import { useAuth } from '@/lib/auth'
import { fonts } from '@/lib/theme'
import { useTheme } from './ThemeProvider'

/** First letter of the first two words of a name, e.g. "Asha Rao" → "AR". */
export function initials(name?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  return parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join('')
}

/** Round avatar with the user's initials (or a person icon). */
export function Avatar({ size = 48 }: { size?: number }) {
  const { theme } = useTheme()
  const { name } = useAuth()
  const letters = initials(name)
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: theme.accent,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {letters ? (
        <Text style={{ fontFamily: fonts.sans, fontSize: size * 0.38, fontWeight: '600', color: theme.onAccent }}>
          {letters}
        </Text>
      ) : (
        <Ionicons name="person" size={size * 0.45} color={theme.onAccent} />
      )}
    </View>
  )
}

/** Avatar for the top-right of a screen header; opens Profile. */
export function ProfileButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Profile"
      hitSlop={4}
      onPress={() => router.push('/profile')}
      style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
    >
      <Avatar size={40} />
    </Pressable>
  )
}
