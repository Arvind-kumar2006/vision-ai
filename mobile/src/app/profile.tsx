import Constants from 'expo-constants'
import { router } from 'expo-router'
import { useState } from 'react'
import { Alert, Switch, Text, View } from 'react-native'
import { Avatar } from '@/components/ProfileButton'
import { useTheme } from '@/components/ThemeProvider'
import { Body, Button, Card, Screen, SectionHeading } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { clearHistory, getSettings, setSettings } from '@/lib/history'
import { fonts } from '@/lib/theme'

export default function ProfileScreen() {
  const { theme } = useTheme()
  const { user, name, email, signOut } = useAuth()
  const signedIn = !!user
  const [savePrescriptions, setSavePrescriptions] = useState(() => getSettings().savePrescriptions)

  const confirmClear = () =>
    Alert.alert('Clear history?', 'Your scans will be removed from your account on every phone, and photos from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => clearHistory() },
    ])

  const confirmLogout = () =>
    Alert.alert('Log out?', 'Your history stays saved in your account.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => void signOut() },
    ])

  return (
    <Screen title="Profile">
      <Card>
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }}>
          <Avatar size={80} />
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
              <Body muted>Log in to see your name here.</Body>
            </>
          )}
        </View>
      </Card>

      {signedIn ? (
        <View style={{ gap: 12 }}>
          <SectionHeading>Account</SectionHeading>
          <Button
            label="Change password"
            icon="key-outline"
            variant="secondary"
            onPress={() =>
              Alert.alert('Coming soon', 'Changing your password from the app isn’t ready yet. Your password has not been changed.')
            }
          />
          <Button label="Log out" icon="log-out-outline" variant="secondary" onPress={confirmLogout} />
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <Button label="Log in" icon="log-in-outline" onPress={() => router.push('/login')} />
          <Button label="Sign up" icon="person-add-outline" variant="secondary" onPress={() => router.push('/signup')} />
        </View>
      )}

      <View style={{ gap: 12 }}>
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

      <View style={{ gap: 12 }}>
        <SectionHeading>Privacy</SectionHeading>
        <Card>
          <Body muted>Your account holds your name, email and scan history, so your scans show on any phone you log in on. Photos stay on the phone that took them.</Body>
        </Card>
      </View>

      <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: theme.ink3, textAlign: 'center' }}>
        Pehchaan {Constants.expoConfig?.version ?? ''}
      </Text>
    </Screen>
  )
}
