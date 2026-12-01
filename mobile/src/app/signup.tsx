import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { AuthField } from '@/components/AuthField'
import { Banner, Body, Button, Card, Screen } from '@/components/ui'
import { isEmail, MIN_PASSWORD, useAuth } from '@/lib/auth'

export default function SignupScreen() {
  const { configured, signUp } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const submit = async () => {
    if (!name.trim()) return setError('Please enter your name.')
    if (!isEmail(email)) return setError('Please enter a valid email.')
    if (password.length < MIN_PASSWORD) return setError(`Password must be at least ${MIN_PASSWORD} characters.`)
    setBusy(true)
    setError(null)
    const result = await signUp(name, email, password)
    setBusy(false)
    if (result.error) setError(result.error)
    else if (result.needsConfirm) setSent(true)
  }

  if (sent) {
    return (
      <Screen title="Check your email" showBack={false}>
        <Banner title="Almost done" message={`We sent a link to ${email.trim()}. Open it, then log in.`} tone="good" />
        <Button label="Go to log in" icon="log-in-outline" onPress={() => router.replace('/login')} />
      </Screen>
    )
  }

  return (
    <Screen title="Sign up" subtitle="Create your Pehchaan account" showBack={false}>
      {!configured ? <Banner title="Sign in not set up yet" message="You can keep using the app as a guest." tone="neutral" /> : null}
      {error ? <Banner title="Could not sign up" message={error} tone="bad" /> : null}
      <Card style={{ gap: 14 }}>
        <AuthField
          label="Name"
          value={name}
          onChangeText={setName}
          placeholder="Your name"
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
        />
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
          hint={`At least ${MIN_PASSWORD} characters`}
          value={password}
          onChangeText={setPassword}
          placeholder="Choose a password"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        <Button label="Sign up" icon="person-add-outline" onPress={submit} loading={busy} disabled={!configured || busy} />
      </Card>
      <View style={{ gap: 8 }}>
        <Body muted>Already have an account?</Body>
        <Button label="Log in" variant="secondary" onPress={() => router.replace('/login')} />
      </View>
    </Screen>
  )
}
