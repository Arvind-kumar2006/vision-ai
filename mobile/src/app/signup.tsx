import { router } from 'expo-router'
import { useState } from 'react'
import { AuthField } from '@/components/AuthField'
import { AuthLayout } from '@/components/AuthLayout'
import { Banner, Button } from '@/components/ui'
import { isEmail, MIN_PASSWORD, useAuth } from '@/lib/auth'

export default function SignupScreen() {
  const { signUp } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    if (busy) return
    if (!name.trim()) return setError('Please enter your name.')
    if (!isEmail(email)) return setError('Please enter a valid email.')
    if (password.length < MIN_PASSWORD) return setError(`Password must be at least ${MIN_PASSWORD} characters.`)
    setBusy(true)
    setError(null)
    const result = await signUp(name, email, password)
    setBusy(false)
    if (result.error) setError(result.error)
  }

  return (
    <AuthLayout
      icon="person-add-outline"
      title="Create account"
      subtitle="Sign up to use Pehchaan"
      footerText="Already have an account?"
      footerLink="Log in"
      onFooterPress={() => router.replace('/login')}
    >
      {error ? <Banner title="Could not sign up" message={error} tone="bad" /> : null}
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
        value={password}
        onChangeText={setPassword}
        placeholder="Choose a password"
        hint={`At least ${MIN_PASSWORD} characters`}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Button label="Sign up" icon="person-add-outline" loading={busy} disabled={busy} onPress={submit} />
    </AuthLayout>
  )
}
