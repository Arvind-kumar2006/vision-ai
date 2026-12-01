import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import { FEATURES, type Feature } from '@/lib/history'
import { fonts } from '@/lib/theme'
import { useTheme } from './ThemeProvider'

const ORDER: Feature[] = ['caption', 'prescription', 'product-label', 'plants']

/** One tappable row per feature: icon, name, one-line description. */
export function FeatureList() {
  const { theme } = useTheme()
  return (
    <View style={{ gap: 10 }}>
      {ORDER.map((key) => {
        const f = FEATURES[key]
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={`${f.label}. ${f.text}`}
            onPress={() => router.push(f.route)}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              padding: 14,
              borderRadius: 18,
              backgroundColor: theme.card,
              borderWidth: 1,
              borderColor: theme.hairline,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: 14,
                backgroundColor: theme.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name={f.icon} size={24} color={theme.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: fonts.sans, fontSize: 16, fontWeight: '600', color: theme.ink }}>{f.label}</Text>
              <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: theme.ink2 }}>{f.text}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={theme.control} />
          </Pressable>
        )
      })}
    </View>
  )
}
