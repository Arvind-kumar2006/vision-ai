import Ionicons from '@expo/vector-icons/Ionicons'
import Constants from 'expo-constants'
import { router } from 'expo-router'
import { useState } from 'react'
import { Alert, Pressable, Switch, Text, View } from 'react-native'
import { ListCard } from '@/components/FeatureGrid'
import { Avatar } from '@/components/ProfileButton'
import { useTheme } from '@/components/ThemeProvider'
import { Body, Button, Eyebrow, Screen } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { clearHistory, getSettings, setSettings } from '@/lib/history'
import { fonts } from '@/lib/theme'

type IconName = keyof typeof Ionicons.glyphMap

/** One tappable row inside a ListCard: icon, label, optional chevron. */
function Row({ icon, label, onPress, danger, chevron }: { icon: IconName; label: string; onPress: () => void; danger?: boolean; chevron?: boolean }) {
  const { theme } = useTheme()
  const color = danger ? theme.danger : theme.ink
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 56,
        paddingHorizontal: 16,
        backgroundColor: pressed ? theme.raised : 'transparent',
      })}
    >
      <Ionicons name={icon} size={20} color={danger ? theme.danger : theme.ink2} />
      <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 16, fontWeight: '500', color }}>{label}</Text>
      {chevron ? <Ionicons name="chevron-forward" size={18} color={theme.ink3} /> : null}
    </Pressable>
  )
}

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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Avatar size={60} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: fonts.sans, fontSize: 18, fontWeight: '600', color: theme.ink }}>
            {signedIn ? name || 'Your account' : 'Guest'}
          </Text>
          {signedIn ? (email ? <Body muted>{email}</Body> : null) : <Body muted>Log in to see your name here.</Body>}
        </View>
      </View>

      {signedIn ? (
        <View style={{ gap: 12 }}>
          <Eyebrow>Account</Eyebrow>
          <ListCard>
            <Row
              icon="key-outline"
              label="Change password"
              chevron
              onPress={() =>
                Alert.alert('Coming soon', 'Changing your password from the app isn’t ready yet. Your password has not been changed.')
              }
            />
            <Row icon="log-out-outline" label="Log out" onPress={confirmLogout} />
          </ListCard>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <Button label="Log in" icon="log-in-outline" onPress={() => router.push('/login')} />
          <Button label="Sign up" icon="person-add-outline" variant="secondary" onPress={() => router.push('/signup')} />
        </View>
      )}

      <View style={{ gap: 12 }}>
        <Eyebrow>History</Eyebrow>
        <ListCard>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: fonts.sans, fontSize: 16, fontWeight: '500', color: theme.ink }}>Save prescriptions</Text>
              <Text style={{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: theme.ink2 }}>
                Turn off to keep prescription scans out of history.
              </Text>
            </View>
            <Switch
              accessibilityLabel="Save prescriptions in history"
              value={savePrescriptions}
              onValueChange={(value) => setSavePrescriptions(setSettings({ savePrescriptions: value }).savePrescriptions)}
              trackColor={{ true: theme.accent, false: theme.control }}
            />
          </View>
          <Row icon="trash-outline" label="Clear history" danger onPress={confirmClear} />
        </ListCard>
      </View>

      <View style={{ gap: 12 }}>
        <Eyebrow>Privacy</Eyebrow>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Ionicons name="shield-outline" size={20} color={theme.ink2} style={{ marginTop: 1 }} />
          <View style={{ flex: 1 }}>
            <Body muted>
              Your account holds your name, email and scan history, so your scans show on any phone you log in on. Photos stay on the phone that took them.
            </Body>
          </View>
        </View>
      </View>

      <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: theme.ink3, textAlign: 'center' }}>
        Pehchaan {Constants.expoConfig?.version ?? ''}
      </Text>
    </Screen>
  )
}
