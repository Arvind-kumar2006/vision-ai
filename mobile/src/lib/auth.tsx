/**
 * Sign-in state for the whole app. Guests can use every feature; signing in only adds
 * a name and email to the profile for now (cloud sync comes later).
 * Name and email are cached in AsyncStorage so the profile shows instantly. No password is stored.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { User } from '@supabase/supabase-js'
import * as Linking from 'expo-linking'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'

const PROFILE_KEY = 'pehchaan.profile'

type Profile = { name: string; email: string }

type Result = { error?: string; needsConfirm?: boolean }

type AuthValue = {
  user: User | null
  name: string | null
  email: string | null
  configured: boolean
  loading: boolean
  signIn: (email: string, password: string) => Promise<Result>
  signUp: (name: string, email: string, password: string) => Promise<Result>
  signOut: () => Promise<void>
  resetPassword: (email: string) => Promise<Result>
  /** Signs in from the link in a reset email, so a new password can be set. */
  openResetLink: (url: string) => Promise<Result>
  updatePassword: (password: string) => Promise<Result>
}

/** Where the reset email sends the user back to (pehchaan://reset-password in the app). */
export const RESET_REDIRECT = Linking.createURL('reset-password')

const AuthContext = createContext<AuthValue | null>(null)

const NOT_SET_UP: Result = { error: 'Sign in is not set up yet.' }

function profileOf(user: User | null): Profile | null {
  if (!user) return null
  const meta = user.user_metadata as { name?: unknown } | undefined
  const name = typeof meta?.name === 'string' ? meta.name : ''
  return { name, email: user.email ?? '' }
}

/** Short, plain messages instead of raw server text. */
function friendly(message: string): string {
  const text = message.toLowerCase()
  if (text.includes('invalid login')) return 'Wrong email or password.'
  if (text.includes('email not confirmed')) return 'Please confirm your email first. Check your inbox.'
  if (text.includes('already registered')) return 'This email already has an account. Try logging in.'
  if (text.includes('different from the old')) return 'Choose a password different from your old one.'
  if (text.includes('expired') || (text.includes('invalid') && text.includes('token'))) return 'This link has expired. Please ask for a new one.'
  if (text.includes('rate limit')) return 'Too many tries. Please wait a minute.'
  if (text.includes('network') || text.includes('fetch')) return 'No internet connection. Please try again.'
  return message
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(!!supabase)

  const remember = useCallback((next: User | null) => {
    setUser(next)
    const p = profileOf(next)
    setProfile(p)
    ;(p ? AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(p)) : AsyncStorage.removeItem(PROFILE_KEY)).catch(() => {})
  }, [])

  useEffect(() => {
    // Show the cached name right away, then confirm with the real session.
    AsyncStorage.getItem(PROFILE_KEY)
      .then((raw) => {
        if (raw) setProfile((current) => current ?? (JSON.parse(raw) as Profile))
      })
      .catch(() => {})

    if (!supabase) return
    supabase.auth
      .getSession()
      .then(({ data }) => remember(data.session?.user ?? null))
      .catch(() => {})
      .finally(() => setLoading(false))
    const { data } = supabase.auth.onAuthStateChange((_event, session) => remember(session?.user ?? null))
    return () => data.subscription.unsubscribe()
  }, [remember])

  const signIn = useCallback(async (email: string, password: string): Promise<Result> => {
    if (!supabase) return NOT_SET_UP
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      return error ? { error: friendly(error.message) } : {}
    } catch (err) {
      return { error: friendly(String(err)) }
    }
  }, [])

  const signUp = useCallback(async (name: string, email: string, password: string): Promise<Result> => {
    if (!supabase) return NOT_SET_UP
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { name: name.trim() } },
      })
      if (error) return { error: friendly(error.message) }
      return { needsConfirm: !data.session }
    } catch (err) {
      return { error: friendly(String(err)) }
    }
  }, [])

  const signOut = useCallback(async () => {
    try {
      await supabase?.auth.signOut()
    } finally {
      remember(null)
    }
  }, [remember])

  const resetPassword = useCallback(async (email: string): Promise<Result> => {
    if (!supabase) return NOT_SET_UP
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: RESET_REDIRECT })
      return error ? { error: friendly(error.message) } : {}
    } catch (err) {
      return { error: friendly(String(err)) }
    }
  }, [])

  const openResetLink = useCallback(async (url: string): Promise<Result> => {
    if (!supabase) return NOT_SET_UP
    // Tokens come after # (default flow) or as ?code= (PKCE flow); errors come the same way.
    const params = new URLSearchParams()
    const [beforeHash, hash = ''] = url.split('#')
    const query = beforeHash.split('?')[1] ?? ''
    for (const part of [query, hash]) new URLSearchParams(part).forEach((v, k) => params.set(k, v))
    const linkError = params.get('error_description') || params.get('error')
    if (linkError) return { error: friendly(linkError.replace(/\+/g, ' ')) }
    try {
      const accessToken = params.get('access_token')
      const refreshToken = params.get('refresh_token')
      const code = params.get('code')
      if (accessToken && refreshToken) {
        const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
        return error ? { error: friendly(error.message) } : {}
      }
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code)
        return error ? { error: friendly(error.message) } : {}
      }
      return { error: 'This link is not complete. Please ask for a new one.' }
    } catch (err) {
      return { error: friendly(String(err)) }
    }
  }, [])

  const updatePassword = useCallback(async (password: string): Promise<Result> => {
    if (!supabase) return NOT_SET_UP
    try {
      const { error } = await supabase.auth.updateUser({ password })
      return error ? { error: friendly(error.message) } : {}
    } catch (err) {
      return { error: friendly(String(err)) }
    }
  }, [])

  const value = useMemo<AuthValue>(
    () => ({
      user,
      name: profile?.name || null,
      email: profile?.email || null,
      configured: !!supabase,
      loading,
      signIn,
      signUp,
      signOut,
      resetPassword,
      openResetLink,
      updatePassword,
    }),
    [user, profile, loading, signIn, signUp, signOut, resetPassword, openResetLink, updatePassword],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}

export const isEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim())
export const MIN_PASSWORD = 8
