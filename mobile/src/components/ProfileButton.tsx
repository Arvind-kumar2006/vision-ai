import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import { Pressable } from 'react-native'
import { useTheme } from './ThemeProvider'

/** Round profile icon for the top-right of a screen header. */
export function ProfileButton() {
  const { theme } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Profile"
      hitSlop={6}
      onPress={() => router.push('/profile')}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: theme.accentSoft,
        borderWidth: 1,
        borderColor: theme.hairline,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Ionicons name="person" size={20} color={theme.accent} />
    </Pressable>
  )
}
