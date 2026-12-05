/**
 * Login state for the app.
 * Tokens (access + refresh) live in SecureStore (see src/lib/session.ts). The user's name and
 * email are cached in AsyncStorage so the profile shows offline. No password is ever stored.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { authLogin, authLogout, authMe, authSignup, type AuthUser } from '@/api/client'
import { resumeHistorySync, startHistorySync, stopHistorySync, syncHistory } from '@/lib/history'
import { clearSession, getSession, onSessionChange, setSession } from '@/lib/session'

const PROFILE_KEY = 'pehchaan.profile'

type Profile = { name: string; email: string }
type Result = { error?: string }

type AuthValue = {
  user: AuthUser | null
  name: string | null
  email: string | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<Result>
  signUp: (name: string, email: string, password: string) => Promise<Result>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

function friendly(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err)
  const lower = message.toLowerCase()
  if (lower.includes('network') || lower.includes('fetch') || lower.includes('could not reach')) {
    return 'No internet connection. Please try again.'
  }
  return message
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const remember = useCallback((u: AuthUser | null) => {
    setUser(u)
    if (u) {
      const p = { name: u.name, email: u.email }
      setProfile(p)
      AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(p)).catch(() => {})
      if (u.id) startHistorySync(u.id)
    } else {
      stopHistorySync()
      setProfile(null)
      AsyncStorage.removeItem(PROFILE_KEY).catch(() => {})
    }
  }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      let cached: Profile | null = null
      try {
        const raw = await AsyncStorage.getItem(PROFILE_KEY)
        cached = raw ? (JSON.parse(raw) as Profile) : null
      } catch {
        cached = null
      }
      const session = await getSession()
      if (!alive) return
      if (session) {
        setProfile(cached)
        setUser({ id: '', name: cached?.name ?? '', email: cached?.email ?? '', created_at: '' })
      }
      setLoading(false)
      if (!session) return
      // Sync with the account that last logged in here, even before the server answers.
      resumeHistorySync()
      try {
        // authMe refreshes an expired access token first. Only a refused refresh token ends the
        // login (request() clears it, and onSessionChange below resets the state); a network or
        // server problem keeps the user logged in with the cached profile.
        const me = await authMe()
        if (alive) remember(me)
      } catch {
        // Nothing to do here: see above.
      }
    })()
    const stop = onSessionChange((s) => {
      if (!s) {
        stopHistorySync()
        setUser(null)
        setProfile(null)
        AsyncStorage.removeItem(PROFILE_KEY).catch(() => {})
      }
    })
    return () => {
      alive = false
      stop()
    }
  }, [remember])

  const signIn = useCallback(
    async (email: string, password: string): Promise<Result> => {
      try {
        const data = await authLogin(email.trim().toLowerCase(), password)
        await setSession({ access: data.access_token, refresh: data.refresh_token })
        remember(data.user)
        return {}
      } catch (err) {
        return { error: friendly(err) }
      }
    },
    [remember],
  )

  const signUp = useCallback(
    async (name: string, email: string, password: string): Promise<Result> => {
      try {
        const data = await authSignup(name.trim(), email.trim().toLowerCase(), password)
        await setSession({ access: data.access_token, refresh: data.refresh_token })
        remember(data.user)
        return {}
      } catch (err) {
        return { error: friendly(err) }
      }
    },
    [remember],
  )

  const signOut = useCallback(async () => {
    const s = await getSession()
    if (s) {
      // Send scans not yet saved to the account, but don't keep the user waiting long.
      await Promise.race([syncHistory(), new Promise((resolve) => setTimeout(resolve, 5000))])
      try {
        await authLogout(s.refresh)
      } catch {
        // Logging out on this phone still works when the server cannot be reached.
      }
    }
    await clearSession()
    remember(null)
  }, [remember])

  const value = useMemo<AuthValue>(
    () => ({
      user,
      name: profile?.name ?? null,
      email: profile?.email ?? null,
      loading,
      signIn,
      signUp,
      signOut,
    }),
    [user, profile, loading, signIn, signUp, signOut],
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
