import { router } from 'expo-router'
import { useState } from 'react'
import { AuthField } from '@/components/AuthField'
import { Banner, Button, Card, Screen } from '@/components/ui'
import { isEmail, useAuth } from '@/lib/auth'

export default function ForgotPasswordScreen() {
  const { configured, resetPassword } = useAuth()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const submit = async () => {
    if (!isEmail(email)) return setError('Please enter a valid email.')
    setBusy(true)
    setError(null)
    const result = await resetPassword(email)
    setBusy(false)
    if (result.error) setError(result.error)
    else setSent(true)
  }

  return (
    <Screen title="Reset password" subtitle="We will email you a reset link">
      {!configured ? <Banner title="Sign in not set up yet" message="You can keep using the app as a guest." tone="neutral" /> : null}
      {error ? <Banner title="Could not send" message={error} tone="bad" /> : null}
      {sent ? (
        <>
          <Banner title="Email sent" message={`If ${email.trim()} has an account, a reset link is on its way.`} tone="good" />
          <Button label="Back to log in" icon="log-in-outline" onPress={() => router.back()} />
        </>
      ) : (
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
            returnKeyType="send"
            onSubmitEditing={submit}
          />
          <Button label="Send reset link" icon="mail-outline" onPress={submit} loading={busy} disabled={!configured || busy} />
        </Card>
      )}
    </Screen>
  )
}
