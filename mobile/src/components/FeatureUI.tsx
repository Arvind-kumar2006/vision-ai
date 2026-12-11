import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, View } from 'react-native'
import { fonts, radii } from '@/lib/theme'
import { useTheme } from './ThemeProvider'

/** Quiet privacy note shown before a photo is added. */
export function SafetyBanner() {
  const { theme } = useTheme()
  return (
    <View
      style={{
        backgroundColor: theme.raised,
        borderRadius: radii.control,
        padding: 12,
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
      }}
    >
      <Ionicons name="shield-checkmark-outline" size={18} color={theme.ink2} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: fonts.sans, fontSize: 13, fontWeight: '600', color: theme.ink }}>
          Your photo stays private
        </Text>
        <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: theme.ink2, lineHeight: 17 }}>
          Images are processed securely and not stored.
        </Text>
      </View>
    </View>
  )
}
