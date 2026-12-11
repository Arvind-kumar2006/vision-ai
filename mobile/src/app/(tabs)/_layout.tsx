import Ionicons from '@expo/vector-icons/Ionicons'
import { Tabs } from 'expo-router'
import { type GestureResponderEvent, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '@/components/ThemeProvider'
import { fonts, radii } from '@/lib/theme'

/** The two props the Scan button needs from the tab bar. */
type TabButtonProps = {
  onPress?: (e: GestureResponderEvent) => void
  accessibilityState?: { selected?: boolean }
}

/** The middle Scan button: a flat petrol pill that sits in line with the other tabs. */
function ScanButton({ onPress, accessibilityState }: TabButtonProps) {
  const { theme } = useTheme()
  const focused = accessibilityState?.selected
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Scan"
      accessibilityState={accessibilityState}
      onPress={onPress}
      style={{ flex: 1, alignItems: 'center', paddingTop: 2 }}
    >
      {({ pressed }) => (
        <>
          <View
            style={{
              width: 52,
              height: 34,
              borderRadius: radii.control,
              backgroundColor: pressed ? theme.accentHover : theme.accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="camera-outline" size={20} color={theme.onAccent} />
          </View>
          <Text
            style={{
              marginTop: 4,
              fontFamily: fonts.sans,
              fontSize: 12,
              fontWeight: '500',
              color: focused ? theme.accent : theme.ink2,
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
        tabBarInactiveTintColor: theme.ink2,
        tabBarLabelStyle: { fontFamily: fonts.sans, fontSize: 12, fontWeight: '600' },
        tabBarStyle: {
          backgroundColor: theme.card,
          borderTopColor: theme.hairline,
          height: 66 + insets.bottom,
          elevation: 0,
          shadowOpacity: 0,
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
