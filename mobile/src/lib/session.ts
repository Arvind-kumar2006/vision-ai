/**
 * The two login tokens from the backend, kept in the phone's secure storage (Keychain / Keystore).
 * access: short-lived JWT sent with each request. refresh: swaps for a new pair when access expires.
 */
import * as SecureStore from 'expo-secure-store'

const ACCESS_KEY = 'pehchaan.access'
const REFRESH_KEY = 'pehchaan.refresh'

export type Session = { access: string; refresh: string }

type Listener = (session: Session | null) => void

let cached: Session | null | undefined // undefined = not read from storage yet
const listeners = new Set<Listener>()

function notify(session: Session | null) {
  listeners.forEach((listener) => listener(session))
}

export async function getSession(): Promise<Session | null> {
  if (cached !== undefined) return cached
  try {
    const [access, refresh] = await Promise.all([
      SecureStore.getItemAsync(ACCESS_KEY),
      SecureStore.getItemAsync(REFRESH_KEY),
    ])
    cached = access && refresh ? { access, refresh } : null
  } catch {
    cached = null
  }
  return cached
}

export async function setSession(session: Session): Promise<void> {
  cached = session
  notify(session)
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_KEY, session.access),
    SecureStore.setItemAsync(REFRESH_KEY, session.refresh),
  ]).catch(() => {})
}

export async function clearSession(): Promise<void> {
  const had = cached !== null
  cached = null
  if (had) notify(null)
  await Promise.all([SecureStore.deleteItemAsync(ACCESS_KEY), SecureStore.deleteItemAsync(REFRESH_KEY)]).catch(() => {})
}

/** Called whenever the tokens are saved or cleared. Returns a function that stops listening. */
export function onSessionChange(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
