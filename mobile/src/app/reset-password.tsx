/**
 * Reset password — UI only. Opened from a reset link once the server supports it;
 * for now it checks the two fields match and explains the feature is not live.
 */
import { router } from 'expo-router'
import { useState } from 'react'
import { AuthField } from '@/components/AuthField'
import { AuthLayout } from '@/components/AuthLayout'
import { Banner, Button } from '@/components/ui'
import { MIN_PASSWORD } from '@/lib/auth'

type Errors = { password?: string; confirm?: string }

export default function ResetPasswordScreen() {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [done, setDone] = useState(false)

  const submit = () => {
    const next: Errors = {}
    if (password.length < MIN_PASSWORD) next.password = `Password must be at least ${MIN_PASSWORD} characters.`
    if (confirm !== password) next.confirm = 'The passwords do not match.'
    setErrors(next)
    setDone(!next.password && !next.confirm)
  }

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Choose a password you have not used before."
      footerLink="Back to log in"
      onFooterPress={() => router.replace('/login')}
      onBack={() => router.replace('/login')}
    >
      {done ? (
        <Banner
          tone="warn"
          title="Password reset is coming soon"
          message="This screen is ready, but the server cannot change passwords yet. Your password was not changed."
        />
      ) : null}
      <AuthField
        label="New password"
        value={password}
        onChangeText={(v) => { setPassword(v); setErrors((e) => ({ ...e, password: undefined })); setDone(false) }}
        error={errors.password}
        hint={`At least ${MIN_PASSWORD} characters`}
        placeholder="New password"
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <AuthField
        label="Confirm new password"
        value={confirm}
        onChangeText={(v) => { setConfirm(v); setErrors((e) => ({ ...e, confirm: undefined })); setDone(false) }}
        error={errors.confirm}
        placeholder="Type it again"
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Button label="Save new password" variant="primary" onPress={submit} />
    </AuthLayout>
  )
}
