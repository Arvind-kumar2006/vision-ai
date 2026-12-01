/**
 * Supabase client for sign in. The session (JWT + refresh token) is kept in the phone's
 * secure storage (Keychain / Keystore), never in plain files. Passwords are never stored.
 * When the env vars are missing the client is null and the app runs as a guest.
 */
import 'react-native-url-polyfill/auto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import * as SecureStore from 'expo-secure-store'
import { AppState } from 'react-native'

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim()
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim()

/** SecureStore warns above ~2 KB per value, and a session can be bigger, so split it. */
const CHUNK = 1800

const safeKey = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_')

const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const base = safeKey(key)
    const count = Number(await SecureStore.getItemAsync(`${base}.n`))
    if (!count) return SecureStore.getItemAsync(base)
    const parts: string[] = []
    for (let i = 0; i < count; i++) {
      const part = await SecureStore.getItemAsync(`${base}.${i}`)
      if (part === null) return null
      parts.push(part)
    }
    return parts.join('')
  },
  async setItem(key: string, value: string): Promise<void> {
    const base = safeKey(key)
    await secureStorage.removeItem(key)
    const count = Math.ceil(value.length / CHUNK)
    for (let i = 0; i < count; i++) {
      await SecureStore.setItemAsync(`${base}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK))
    }
    await SecureStore.setItemAsync(`${base}.n`, String(count))
  },
  async removeItem(key: string): Promise<void> {
    const base = safeKey(key)
    const count = Number(await SecureStore.getItemAsync(`${base}.n`)) || 0
    for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${base}.${i}`)
    await SecureStore.deleteItemAsync(`${base}.n`)
    await SecureStore.deleteItemAsync(base)
  },
}

export const supabase: SupabaseClient | null =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: {
          storage: secureStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null

// Refresh the token only while the app is open.
if (supabase) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh()
    else supabase.auth.stopAutoRefresh()
  })
}
