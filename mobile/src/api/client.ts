import Constants from 'expo-constants'
import { fetch as expoFetch } from 'expo/fetch'
import { File } from 'expo-file-system'
import { Photo } from '@/lib/photos'
import {
  CaptionResponse,
  ExplanationResponse,
  HealthResponse,
  PlantResult,
  PlantUsesResponse,
  PrescriptionResult,
  ProductLabelResult,
} from '@/types/api'

// For deployed Hugging Face backend, set:
// EXPO_PUBLIC_API_BASE_URL=https://arvind112-vision-ai.hf.space/api
// Otherwise use port 8000 on the computer running Expo. On a phone "localhost" is the phone
// itself, so take the computer's address from the Expo dev server (e.g. "10.0.0.5:8081").
function localApiBase(): string {
  const hostUri = Constants.expoConfig?.hostUri ?? ''
  const host = hostUri.split(':')[0]
  return `http://${host || 'localhost'}:8000/api`
}
export const API_BASE = process.env.EXPO_PUBLIC_API_BASE_URL || localApiBase()

const DEFAULT_TIMEOUT_MS = 4 * 60 * 1000 // a free Space can take a while to wake up

async function request<T>(path: string, options?: RequestInit, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await expoFetch(`${API_BASE}${path}`, { ...options, signal: controller.signal })
    if (!response.ok) {
      let detail = response.statusText
      try {
        const body = await response.json()
        const value = body?.detail ?? body?.message
        detail = typeof value === 'string' ? value : JSON.stringify(value ?? body)
      } catch {
        // Keep the HTTP status text when the body is not JSON.
      }
      throw new Error(detail || `Request failed (${response.status})`)
    }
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
