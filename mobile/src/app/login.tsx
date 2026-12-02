import { router } from 'expo-router'
import { useState } from 'react'
import { AuthField } from '@/components/AuthField'
import { AuthLayout } from '@/components/AuthLayout'
import { Banner, Button } from '@/components/ui'
import { isEmail, useAuth } from '@/lib/auth'

export default function LoginScreen() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    if (busy) return
    if (!isEmail(email)) return setError('Please enter a valid email.')
    if (!password) return setError('Please enter your password.')
    setBusy(true)
    setError(null)
    const result = await signIn(email, password)
    setBusy(false)
    // On success the layout swaps to the app by itself.
    if (result.error) setError(result.error)
  }

  return (
    <AuthLayout
      icon="log-in-outline"
      title="Welcome back"
      subtitle="Log in to your Pehchaan account"
      footerText="New here?"
      footerLink="Create an account"
      onFooterPress={() => router.replace('/signup')}
    >
      {error ? <Banner title="Could not log in" message={error} tone="bad" /> : null}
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
        autoComplete="password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Button label="Log in" icon="log-in-outline" loading={busy} disabled={busy} onPress={submit} />
    </AuthLayout>
  )
}
