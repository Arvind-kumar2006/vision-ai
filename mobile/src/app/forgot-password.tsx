/**
 * Forgot password — UI only. The server has no reset endpoint yet, so this screen
 * checks the email and explains what will happen; it sends nothing.
 */
import { router } from 'expo-router'
import { useState } from 'react'
import { AuthField } from '@/components/AuthField'
import { AuthLayout } from '@/components/AuthLayout'
import { Banner, Button } from '@/components/ui'
import { isEmail } from '@/lib/auth'

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const submit = () => {
    if (!isEmail(email)) return setError('Please enter a valid email.')
    setError(null)
    setSent(true)
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace('/login'))

  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="Enter the email you signed up with."
      footerText="Remembered it?"
      footerLink="Back to log in"
      onFooterPress={back}
      onBack={back}
    >
      {sent ? (
        <Banner
          tone="warn"
          title="Password reset is coming soon"
          message="Email reset links are not switched on yet. Please contact support to reset your password."
        />
      ) : null}
      <AuthField
        label="Email"
        value={email}
        onChangeText={(v) => { setEmail(v); setError(null); setSent(false) }}
        error={error}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="send"
        onSubmitEditing={submit}
      />
      <Button label="Send reset link" variant="primary" onPress={submit} />
    </AuthLayout>
  )
}
