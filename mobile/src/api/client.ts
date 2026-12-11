import Constants from 'expo-constants'
import { fetch as expoFetch } from 'expo/fetch'
import { File } from 'expo-file-system'
import { Photo } from '@/lib/photos'
import { clearSession, getSession, setSession } from '@/lib/session'
import {
  CaptionResponse,
  ExplanationResponse,
  HealthResponse,
  PlantResult,
  PlantUsesResponse,
  PrescriptionResult,
  ProductLabelResult,
} from '@/types/api'

// For the deployed backend, set:
// EXPO_PUBLIC_API_BASE_URL=https://64-176-96-57.sslip.io/api
// Otherwise use port 8000 on the computer running Expo. On a phone "localhost" is the phone
// itself, so take the computer's address from the Expo dev server (e.g. "10.0.0.5:8081").
function localApiBase(): string {
  const hostUri = Constants.expoConfig?.hostUri ?? ''
  const host = hostUri.split(':')[0]
  return `http://${host || 'localhost'}:8000/api`
}
export const API_BASE = process.env.EXPO_PUBLIC_API_BASE_URL || localApiBase()

const DEFAULT_TIMEOUT_MS = 4 * 60 * 1000 // a free Space can take a while to wake up

const SESSION_ENDED = 'Your session has ended. Please log in again.'

export type AuthUser = { id: string; name: string; email: string; created_at: string }

export type AuthTokens = {
  access_token: string
  refresh_token: string
  token_type: string
  expires_in: number
  user: AuthUser
}

async function errorDetail(response: Response): Promise<string> {
  let detail = response.statusText
  try {
    const body = await response.json()
    const value = body?.detail ?? body?.message
    if (typeof value === 'string') detail = value
    else if (Array.isArray(value)) detail = String(value[0]?.msg ?? '').replace(/^Value error, /, '')
    else detail = JSON.stringify(value ?? body)
  } catch {
    // Keep the HTTP status text when the body is not JSON.
  }
  return detail || `Request failed (${response.status})`
}

// Several requests can fail with 401 at the same time: they all wait for one refresh.
let refreshing: Promise<string | null> | null = null

/** Swap the refresh token for new tokens. Null means the login really ended. */
function refreshTokens(): Promise<string | null> {
  if (refreshing) return refreshing
  refreshing = (async () => {
    try {
      const session = await getSession()
      if (!session) return null
      const response = await expoFetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: session.refresh }),
      })
      if (response.status === 401 || response.status === 422) {
        await clearSession()
        return null
      }
      if (!response.ok) throw new Error(await errorDetail(response as unknown as Response))
      const data = (await response.json()) as AuthTokens
      await setSession({ access: data.access_token, refresh: data.refresh_token })
      return data.access_token
    } finally {
      refreshing = null
    }
  })()
  return refreshing
}

/** Seconds since 1970 when this JWT expires, or null if it cannot be read. */
function tokenExpiry(token: string): number | null {
  try {
    const part = token.split('.')[1]
    if (!part) return null
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
    const exp = JSON.parse(atob(padded))?.exp
    return typeof exp === 'number' ? exp : null
  } catch {
    return null
  }
}

const REFRESH_EARLY_S = 60

/**
 * The saved access token, swapped for a new one first if it has expired (or is about to).
 * The backend lets guests use features when AUTH_REQUIRED is off, so an expired token never
 * gets a 401 there: without this check the login would quietly go stale.
 * A refresh that fails for a network/server reason keeps the old token; the 401 path decides.
 */
async function savedAccessToken(): Promise<string | undefined> {
  const session = await getSession()
  if (!session) return undefined
  const exp = tokenExpiry(session.access)
  if (exp !== null && exp - Date.now() / 1000 > REFRESH_EARLY_S) return session.access
  try {
    const fresh = await refreshTokens()
    return fresh ?? undefined // null: the login really ended and has been cleared
  } catch {
    return session.access
  }
}

/**
 * auth: leave it out to send the saved login (refreshed when expired, and once more on a 401),
 * or pass a token / null to send exactly that (used by login, signup and logout).
 */
async function request<T>(
  path: string,
  options?: RequestInit,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  auth?: string | null,
): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const send = (token: string | null | undefined) => {
    const headers = new Headers(options?.headers)
    if (token) headers.set('Authorization', `Bearer ${token}`)
    return expoFetch(`${API_BASE}${path}`, { ...options, headers, signal: controller.signal } as any)
  }
  try {
    const useSaved = auth === undefined
    const token = useSaved ? await savedAccessToken() : auth
    let response = await send(token)
    if (response.status === 401 && token && useSaved) {
      // The access token lasts 15 minutes: get a new one and try once more.
      const fresh = await refreshTokens()
      if (fresh) response = await send(fresh)
      if (!fresh || response.status === 401) {
        // Clearing the login sends the user back to the login screen (see app/_layout.tsx).
        await clearSession()
        throw new Error(SESSION_ENDED)
      }
    }
    if (!response.ok) throw new Error(await errorDetail(response as unknown as Response))
    return (await response.json()) as T
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('The server took too long. A free server may be waking up — please try again.')
    }
    if (error instanceof TypeError) {
      throw new Error('Could not reach the server. Check your internet connection.')
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}

// Expo SDK 58's fetch uses WinterCG FormData, which rejects the old React Native
// { uri, name, type } file shape. A FileSystem File exposes bytes(), name and
// mime type, so it is accepted as a real multipart file part.
function appendPhoto(form: FormData, key: string, photo: Photo): void {
  form.append(key, new File(photo.uri))
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/health', undefined, 30_000)
}

export function captionImage(photo: Photo, model?: string): Promise<CaptionResponse> {
  const form = new FormData()
  appendPhoto(form, 'file', photo)
  const query = model ? `?model=${encodeURIComponent(model)}` : ''
  return request<CaptionResponse>(`/caption${query}`, { method: 'POST', body: form })
}

export function analyzePrescription(photo: Photo): Promise<PrescriptionResult> {
  const form = new FormData()
  appendPhoto(form, 'file', photo)
  return request<PrescriptionResult>('/prescription', { method: 'POST', body: form })
}

export function interpretProductLabel(photo: Photo, productName?: string): Promise<ProductLabelResult> {
  const form = new FormData()
  appendPhoto(form, 'image', photo)
  if (productName?.trim()) form.append('product_name', productName.trim())
  return request<ProductLabelResult>('/product-label/interpret', { method: 'POST', body: form })
}

export function getProductExplanation(sessionId: string): Promise<ExplanationResponse> {
  return request<ExplanationResponse>(`/product-label/${encodeURIComponent(sessionId)}/explanation`, undefined, 90_000)
}

export function identifyPlant(photos: Photo[], organ = 'auto'): Promise<PlantResult> {
  const form = new FormData()
  photos.forEach((photo) => appendPhoto(form, 'images', photo))
  form.append('organ', organ)
  return request<PlantResult>('/plant/identify', { method: 'POST', body: form })
}

export function getPlantUses(
  scientificName: string,
  commonNames: string[] = [],
  lang = 'en',
): Promise<PlantUsesResponse> {
  return request<PlantUsesResponse>('/plant/uses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scientific_name: scientificName, common_names: commonNames, lang }),
  })
}

// --- read aloud (/api/speech) ---
// English read-aloud text in Hindi or Kannada. `keep` lists terms (medicine names, strengths) that must stay as
// they are. If the server can't translate safely it returns the English text with lang 'en'.
export function translateForSpeech(
  text: string,
  lang: string,
  keep: string[] = [],
): Promise<{ text: string; lang: string }> {
  return request<{ text: string; lang: string }>(
    '/speech/translate',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, lang, keep }),
    },
    30000,
  )
}

// --- accounts (/api/auth) ---
function authPost<T>(path: string, body: unknown, token?: string): Promise<T> {
  return request<T>(
    `/auth/${path}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    30_000,
    token ?? null,
  )
}

export function authLogin(email: string, password: string): Promise<AuthTokens> {
  return authPost<AuthTokens>('login', { email, password })
}

export function authSignup(name: string, email: string, password: string): Promise<AuthTokens> {
  return authPost<AuthTokens>('signup', { name, email, password })
}

export function authLogout(refreshToken: string): Promise<{ ok: boolean }> {
  return authPost<{ ok: boolean }>('logout', { refresh_token: refreshToken })
}

/** Uses the saved login, so an expired access token is refreshed instead of ending the session. */
export function authMe(): Promise<AuthUser> {
  return request<AuthUser>('/auth/me', undefined, 30_000)
}

/** One scan as the server keeps it. Times are milliseconds since 1970. Photos are not sent. */
export type SyncedScan = {
  client_id: string
  feature: string
  title: string
  subtitle: string | null
  search_text: string
  result_json: string | null
  version: number
  created_at: number
  updated_at: number
  deleted: boolean
}

/** Sends this phone's changed scans and gets what changed on other phones since `cursor`. */
export function historySync(body: {
  cursor: string | null
  changes: SyncedScan[]
}): Promise<{ items: SyncedScan[]; cursor: string; more: boolean }> {
  return request(
    '/history/sync',
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    30_000,
  )
}
