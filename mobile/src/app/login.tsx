import { router } from 'expo-router'
import { useState } from 'react'
import { AuthField } from '@/components/AuthField'
import { AuthLayout, OrDivider, TextLink } from '@/components/AuthLayout'
import { Banner, Button } from '@/components/ui'
import { isEmail, useAuth } from '@/lib/auth'

type Errors = { email?: string; password?: string }

export default function LoginScreen() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Errors>({})
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    if (busy) return
    const next: Errors = {}
    if (!isEmail(email)) next.email = 'Please enter a valid email.'
    if (!password) next.password = 'Please enter your password.'
    setFieldErrors(next)
    if (next.email || next.password) return
    setBusy(true)
    setError(null)
    const result = await signIn(email, password)
    setBusy(false)
    // On success the layout swaps to the app by itself.
    if (result.error) setError(result.error)
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Log in to your account">
      {error ? <Banner title="Could not log in" message={error} tone="bad" /> : null}
      <AuthField
        label="Email"
        value={email}
        onChangeText={(v) => { setEmail(v); if (fieldErrors.email) setFieldErrors((e) => ({ ...e, email: undefined })) }}
        error={fieldErrors.email}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
      />
      <AuthField
        label="Password"
        value={password}
        onChangeText={(v) => { setPassword(v); if (fieldErrors.password) setFieldErrors((e) => ({ ...e, password: undefined })) }}
        error={fieldErrors.password}
        placeholder="Your password"
        secureTextEntry
        autoCapitalize="none"
        autoComplete="password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <TextLink label="Forgot password?" onPress={() => router.push('/forgot-password')} />
      <Button label="Log in" variant="primary" loading={busy} disabled={busy} onPress={submit} />
      <OrDivider />
      <Button label="Create an account" variant="secondary" onPress={() => router.replace('/signup')} />
    </AuthLayout>
  )
}
