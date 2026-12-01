import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { AuthField } from '@/components/AuthField'
import { Banner, Body, Button, Card, Screen } from '@/components/ui'
import { isEmail, MIN_PASSWORD, useAuth } from '@/lib/auth'

export default function LoginScreen() {
  const { configured, signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    if (!isEmail(email)) return setError('Please enter a valid email.')
    if (password.length < MIN_PASSWORD) return setError(`Password must be at least ${MIN_PASSWORD} characters.`)
    setBusy(true)
    setError(null)
    const result = await signIn(email, password)
    setBusy(false)
    if (result.error) setError(result.error)
  }

  return (
    <Screen title="Log in" subtitle="Welcome back" showBack={false}>
      {!configured ? <Banner title="Sign in not set up yet" message="You can keep using the app as a guest." tone="neutral" /> : null}
      {error ? <Banner title="Could not log in" message={error} tone="bad" /> : null}
      <Card style={{ gap: 14 }}>
        <AuthField
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
        />
        <AuthField
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="Your password"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        <Button label="Log in" icon="log-in-outline" onPress={submit} loading={busy} disabled={!configured || busy} />
      </Card>
      <View style={{ gap: 8 }}>
        <Button label="Forgot password?" variant="ghost" onPress={() => router.push('/forgot-password')} disabled={!configured} />
        <Body muted>New here?</Body>
        <Button label="Create an account" variant="secondary" onPress={() => router.replace('/signup')} />
      </View>
    </Screen>
  )
}
