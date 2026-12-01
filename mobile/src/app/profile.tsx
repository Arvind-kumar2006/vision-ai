import Ionicons from '@expo/vector-icons/Ionicons'
import Constants from 'expo-constants'
import { router } from 'expo-router'
import { useState } from 'react'
import { Alert, Switch, Text, View } from 'react-native'
import { useTheme } from '@/components/ThemeProvider'
import { Body, Button, Card, Screen, SectionHeading } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { clearHistory, getSettings, setSettings } from '@/lib/history'
import { fonts } from '@/lib/theme'

export default function ProfileScreen() {
  const { theme } = useTheme()
  const { user, name, email, configured, signOut } = useAuth()
  const signedIn = !!user
  const [savePrescriptions, setSavePrescriptions] = useState(() => getSettings().savePrescriptions)

  const confirmClear = () =>
    Alert.alert('Clear history?', 'All saved scans and photos will be removed from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => clearHistory() },
    ])

  const confirmLogout = () =>
    Alert.alert('Log out?', 'Your history stays on this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => void signOut() },
    ])

  return (
    <Screen title="Profile">
      <Card>
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
          <View
            style={{
              width: 76,
              height: 76,
              borderRadius: 38,
              backgroundColor: theme.accentSoft,
              borderWidth: 1,
              borderColor: theme.hairline,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="person" size={36} color={theme.accent} />
          </View>
          {signedIn ? (
            <>
              <Text style={{ fontFamily: fonts.sans, fontSize: 18, fontWeight: '600', color: theme.ink }}>
                {name || 'Your account'}
              </Text>
              {email ? <Body muted>{email}</Body> : null}
            </>
          ) : (
            <>
              <Text style={{ fontFamily: fonts.sans, fontSize: 18, fontWeight: '600', color: theme.ink }}>Guest</Text>
              <Body muted>{configured ? 'Log in to see your name here.' : 'Sign in not set up yet.'}</Body>
            </>
          )}
        </View>
      </Card>

      {signedIn ? (
        <View style={{ gap: 10 }}>
          <Button label="Change password" icon="key-outline" variant="secondary" onPress={() => router.push('/reset-password')} />
          <Button label="Log out" icon="log-out-outline" variant="secondary" onPress={confirmLogout} />
        </View>
      ) : configured ? (
        <View style={{ gap: 10 }}>
          <Button label="Log in" icon="log-in-outline" onPress={() => router.push('/login')} />
          <Button label="Sign up" icon="person-add-outline" variant="secondary" onPress={() => router.push('/signup')} />
        </View>
      ) : null}

      <View style={{ gap: 10 }}>
        <SectionHeading>History</SectionHeading>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: fonts.sans, fontSize: 15, fontWeight: '600', color: theme.ink }}>
                Save prescriptions
              </Text>
              <Body muted>Turn off to keep prescription scans out of history.</Body>
            </View>
            <Switch
              accessibilityLabel="Save prescriptions in history"
              value={savePrescriptions}
              onValueChange={(value) => setSavePrescriptions(setSettings({ savePrescriptions: value }).savePrescriptions)}
              trackColor={{ true: theme.accent, false: theme.control }}
            />
          </View>
        </Card>
        <Button label="Clear history" icon="trash-outline" variant="danger" onPress={confirmClear} />
      </View>

      <View style={{ gap: 10 }}>
        <SectionHeading>Privacy</SectionHeading>
        <Card>
          <Body muted>History stays on this phone. Your account only holds your name and email.</Body>
        </Card>
      </View>

      <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: theme.ink3, textAlign: 'center' }}>
        Pehchaan {Constants.expoConfig?.version ?? ''}
      </Text>
    </Screen>
  )
}
