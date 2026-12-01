/**
 * Set a new password. Opened from the link in the reset email (pehchaan://reset-password#...),
 * or from Profile when already logged in.
 */
import * as Linking from 'expo-linking'
import { router } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { AuthField } from '@/components/AuthField'
import { Banner, Button, Card, Screen } from '@/components/ui'
import { MIN_PASSWORD, useAuth } from '@/lib/auth'

type LinkState = { url: string; error: string | null }

export default function ResetPasswordScreen() {
  const { configured, user, loading, openResetLink, updatePassword } = useAuth()
  const url = Linking.useURL()
  const [link, setLink] = useState<LinkState | null>(null)
  const [done, setDone] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const started = useRef<string | null>(null)

  const linkUrl = url && /[#?&](access_token|code|error)=/.test(url) ? url : null

  useEffect(() => {
    if (!linkUrl || started.current === linkUrl) return
    started.current = linkUrl
    openResetLink(linkUrl).then((result) => setLink({ url: linkUrl, error: result.error ?? null }))
  }, [linkUrl, openResetLink])

  // With a link: wait for it to be checked. Without one: only a logged-in user can change the password.
  const linkChecked = linkUrl ? link?.url === linkUrl : !loading
  const linkError = linkUrl ? (link?.error ?? null) : user ? null : 'Please ask for a new reset link.'
  const step = done ? 'done' : !linkChecked ? 'checking' : linkError ? 'invalid' : 'ready'

  const submit = async () => {
    if (password.length < MIN_PASSWORD) return setError(`Password must be at least ${MIN_PASSWORD} characters.`)
    if (password !== confirm) return setError('The two passwords do not match.')
    setBusy(true)
    setError(null)
    const result = await updatePassword(password)
    setBusy(false)
    if (result.error) setError(result.error)
    else setDone(true)
  }

  if (!configured) {
    return (
      <Screen title="New password">
        <Banner title="Sign in not set up yet" message="You can keep using the app as a guest." tone="neutral" />
      </Screen>
    )
  }

  if (step === 'checking') {
    return (
      <Screen title="New password">
        <Banner title="Checking link" message="One moment..." tone="neutral" />
      </Screen>
    )
  }

  if (step === 'invalid') {
    return (
      <Screen title="New password">
        <Banner title="Link not valid" message={linkError ?? ''} tone="bad" />
        <Button label="Send a new link" icon="mail-outline" onPress={() => router.replace('/forgot-password')} />
      </Screen>
    )
  }

  if (step === 'done') {
    return (
      <Screen title="Password changed">
        <Banner title="All set" message="Your new password is saved. You are logged in." tone="good" />
        <Button label="Go to profile" icon="person-outline" onPress={() => router.replace('/profile')} />
      </Screen>
    )
  }

  return (
    <Screen title="New password" subtitle="Choose a new password">
      {error ? <Banner title="Could not save" message={error} tone="bad" /> : null}
      <Card style={{ gap: 14 }}>
        <AuthField
          label="New password"
          hint={`At least ${MIN_PASSWORD} characters`}
          value={password}
          onChangeText={setPassword}
          placeholder="New password"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
        />
        <AuthField
          label="Confirm password"
          value={confirm}
          onChangeText={setConfirm}
          placeholder="Type it again"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        <Button label="Save password" icon="key-outline" onPress={submit} loading={busy} disabled={busy} />
      </Card>
    </Screen>
  )
}
