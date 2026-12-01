import Ionicons from '@expo/vector-icons/Ionicons'
import { IBMPlexMono_400Regular, IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono'
import {
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
  IBMPlexSans_700Bold,
} from '@expo-google-fonts/ibm-plex-sans'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { Animated, Easing, Text, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { ThemeProvider, useTheme } from '@/components/ThemeProvider'
import { AuthProvider, useAuth } from '@/lib/auth'
import { palettes } from '@/lib/theme'

// Keep the native (brand-blue) splash up until the JS intro has drawn its first frame.
SplashScreen.preventAutoHideAsync().catch(() => {})

/** How long the branded intro stays before the Home screen opens. */
const INTRO_MS = 900

const BRAND = palettes.light.accent

function Intro() {
  const [fade] = useState(() => new Animated.Value(0))
  const [scale] = useState(() => new Animated.Value(0.88))

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 420, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }),
    ]).start()
  }, [fade, scale])

  return (
    <View
      accessible
      accessibilityLabel="Pehchaan. See, read and understand any photo."
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: BRAND, padding: 32 }}
      onLayout={() => SplashScreen.hideAsync().catch(() => {})}
    >
      <StatusBar style="light" />
      <Animated.View style={{ alignItems: 'center', gap: 18, opacity: fade, transform: [{ scale }] }}>
        <View
          style={{
            width: 92,
            height: 92,
            borderRadius: 28,
            backgroundColor: '#ffffff',
            alignItems: 'center',
            justifyContent: 'center',
            shadowColor: '#000000',
            shadowOpacity: 0.18,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 8 },
            elevation: 8,
          }}
        >
          <Ionicons name="scan-outline" size={52} color={BRAND} />
          <View style={{ position: 'absolute' }}>
            <Ionicons name="eye" size={22} color={BRAND} />
          </View>
        </View>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Text style={{ fontSize: 34, fontWeight: '700', color: '#ffffff', letterSpacing: 0.5 }}>Pehchaan</Text>
          <Text style={{ fontSize: 15, color: '#ffffff', opacity: 0.92, textAlign: 'center' }}>
            See, read and understand any photo
          </Text>
        </View>
      </Animated.View>
    </View>
  )
}

/**
 * Log in comes first. Until the user is logged in, only the sign-in screens can be opened;
 * after that, every feature. If sign in is not set up (no Supabase keys), the app stays open as a guest.
 */
function AppStack() {
  const { theme } = useTheme()
  const { user, configured, loading } = useAuth()
  const signedIn = !configured || !!user

  // Wait for the saved session so a logged-in user never sees the log in screen flash.
  if (loading) return <View style={{ flex: 1, backgroundColor: theme.page }} />

  const slide = { animation: 'slide_from_right' } as const
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="caption" options={slide} />
        <Stack.Screen name="prescription" options={slide} />
        <Stack.Screen name="product-label" options={slide} />
        <Stack.Screen name="plants" options={slide} />
        <Stack.Screen name="profile" options={slide} />
        <Stack.Screen name="history/[id]" options={slide} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" />
        <Stack.Screen name="signup" options={slide} />
      </Stack.Protected>
      <Stack.Screen name="forgot-password" options={slide} />
      <Stack.Screen name="reset-password" options={slide} />
      <Stack.Screen name="+not-found" />
    </Stack>
  )
}

export default function RootLayout() {
  const [, error] = useFonts([
    IBMPlexSans_400Regular,
    IBMPlexSans_500Medium,
    IBMPlexSans_600SemiBold,
    IBMPlexSans_700Bold,
    IBMPlexMono_400Regular,
    IBMPlexMono_500Medium,
  ])
  const [introDone, setIntroDone] = useState(false)

  useEffect(() => {
    // Always move on within a second, whether or not the fonts have arrived.
    const timer = setTimeout(() => setIntroDone(true), INTRO_MS)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (error) console.warn('Fonts failed to load, using the system font:', error.message)
  }, [error])

  if (!introDone) return <Intro />

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <AppStack />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  )
}
