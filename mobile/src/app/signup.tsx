import { router } from 'expo-router'
import { useState } from 'react'
import { AuthField } from '@/components/AuthField'
import { AuthLayout } from '@/components/AuthLayout'
import { Banner, Button } from '@/components/ui'
import { isEmail, MIN_PASSWORD, useAuth } from '@/lib/auth'

type Errors = { name?: string; email?: string; password?: string }

export default function SignupScreen() {
  const { signUp } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Errors>({})
  const [error, setError] = useState<string | null>(null)

  const clear = (key: keyof Errors) => {
    if (fieldErrors[key]) setFieldErrors((e) => ({ ...e, [key]: undefined }))
  }

  const submit = async () => {
    if (busy) return
    const next: Errors = {}
    if (!name.trim()) next.name = 'Please enter your name.'
    if (!isEmail(email)) next.email = 'Please enter a valid email.'
    if (password.length < MIN_PASSWORD) next.password = `Password must be at least ${MIN_PASSWORD} characters.`
    setFieldErrors(next)
    if (next.name || next.email || next.password) return
    setBusy(true)
    setError(null)
    const result = await signUp(name, email, password)
    setBusy(false)
    if (result.error) setError(result.error)
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Your scan history stays on this phone. The account only keeps your name and email."
      footerText="Already have an account?"
      footerLink="Log in"
      onFooterPress={() => router.replace('/login')}
      onBack={() => router.replace('/login')}
    >
      {error ? <Banner title="Could not sign up" message={error} tone="bad" /> : null}
      <AuthField
        label="Name"
        value={name}
        onChangeText={(v) => { setName(v); clear('name') }}
        error={fieldErrors.name}
        placeholder="Your name"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
      />
      <AuthField
        label="Email"
        value={email}
        onChangeText={(v) => { setEmail(v); clear('email') }}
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
        onChangeText={(v) => { setPassword(v); clear('password') }}
        error={fieldErrors.password}
        placeholder="Create a password"
        hint={`At least ${MIN_PASSWORD} characters`}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Button label="Create account" variant="primary" loading={busy} disabled={busy} onPress={submit} />
    </AuthLayout>
  )
}
