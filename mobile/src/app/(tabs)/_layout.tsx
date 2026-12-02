import Ionicons from '@expo/vector-icons/Ionicons'
import { Tabs } from 'expo-router'
import { type GestureResponderEvent, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '@/components/ThemeProvider'
import { fonts } from '@/lib/theme'

/** The two props the Scan button needs from the tab bar. */
type TabButtonProps = {
  onPress?: (e: GestureResponderEvent) => void
  accessibilityState?: { selected?: boolean }
}

/** The middle Scan button: a raised brand-blue circle that sits above the bar. */
function ScanButton({ onPress, accessibilityState }: TabButtonProps) {
  const { theme } = useTheme()
  const focused = accessibilityState?.selected
  const SCAN = theme.accent
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Scan"
      accessibilityState={accessibilityState}
      onPress={onPress}
      style={{ flex: 1, alignItems: 'center' }}
    >
      {({ pressed }) => (
        <>
          <View
            style={{
              marginTop: -26,
              width: 64,
              height: 64,
              borderRadius: 32,
              backgroundColor: SCAN,
              borderWidth: 4,
              borderColor: theme.card,
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: SCAN,
              shadowOpacity: 0.35,
              shadowRadius: 10,
              shadowOffset: { width: 0, height: 5 },
              elevation: 8,
              transform: [{ scale: pressed ? 0.94 : 1 }],
            }}
          >
            <Ionicons name="camera" size={28} color={theme.onAccent} />
          </View>
          <Text
            style={{
              marginTop: 2,
              fontFamily: fonts.sans,
              fontSize: 11,
              fontWeight: '700',
              color: focused ? SCAN : theme.ink3,
            }}
          >
            Scan
          </Text>
        </>
      )}
    </Pressable>
  )
}

export default function TabLayout() {
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.ink3,
        tabBarLabelStyle: { fontFamily: fonts.sans, fontSize: 12, fontWeight: '600' },
        tabBarStyle: {
          backgroundColor: theme.card,
          borderTopColor: theme.hairline,
          height: 64 + insets.bottom,
          paddingTop: 8,
          paddingBottom: Math.max(insets.bottom, 6),
        },
        sceneStyle: { backgroundColor: theme.page },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'home' : 'home-outline'} size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="camera"
        options={{
          title: 'Scan',
          // The camera page is dark and full-screen; it has its own close button.
          tabBarStyle: { display: 'none' },
          tabBarButton: ({ onPress, accessibilityState }) => (
            <ScanButton onPress={onPress} accessibilityState={accessibilityState} />
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'History',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'time' : 'time-outline'} size={size} color={color as string} />
          ),
        }}
      />
    </Tabs>
  )
}
