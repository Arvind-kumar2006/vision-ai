import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'

export interface Photo {
  uri: string
  width: number
  height: number
}

const MAX_SIDE = 2000
const COMPRESS = 0.78

/** Pick one or more photos. Every returned image is a JPEG small enough for the API's 10 MB limit. */
export async function pickPhotos({
  source,
  multiple = false,
  max = 1,
  facing = 'back',
}: {
  source: 'camera' | 'library'
  multiple?: boolean
  max?: number
  /** Which camera opens first (camera source only). */
  facing?: 'back' | 'front'
}): Promise<Photo[]> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync()
    if (!permission.granted) {
      throw new Error('Camera access is needed to take a photo. Enable it in your device settings.')
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      exif: false,
      cameraType: facing === 'front' ? ImagePicker.CameraType.front : ImagePicker.CameraType.back,
    })
    return result.canceled ? [] : [await prepare(result.assets[0])]
  }

  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!permission.granted) {
    throw new Error('Photo access is needed to choose an image. Enable it in your device settings.')
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.9,
    exif: false,
    allowsMultipleSelection: multiple,
    selectionLimit: multiple ? max : 1,
  })
  if (result.canceled) return []
  return Promise.all(result.assets.slice(0, max).map(prepare))
}

/** Shrink and re-save a photo taken with the in-app camera, same as picked photos. */
export function preparePhoto(asset: { uri: string; width: number; height: number }): Promise<Photo> {
  return prepare(asset)
}

async function prepare(asset: { uri: string; width: number; height: number }): Promise<Photo> {
  // maxWidth/maxHeight downsample while decoding, so even a 12 MP camera photo
  // never has to be held in memory at full resolution.
  const context = ImageManipulator.manipulate(asset.uri, {
    maxWidth: MAX_SIDE,
    maxHeight: MAX_SIDE,
  })
  const rendered = await context.renderAsync()
  const saved = await rendered.saveAsync({
    format: SaveFormat.JPEG,
    compress: COMPRESS,
  })
  return {
    uri: saved.uri,
    width: saved.width || asset.width || 0,
    height: saved.height || asset.height || 0,
  }
}

// Photos handed from the Scan tab to a feature screen. Only a short id travels in the
// route: file paths can contain %-escapes that the router would decode and break.
const handoff = new Map<string, Photo>()

/** Keep a photo for the next screen and return the id to pass as the `photo` param. */
export function handOffPhoto(photo: Photo): string {
  handoff.clear()
  const id = String(Date.now())
  handoff.set(id, photo)
  return id
}

/** Read a photo handed over by the Scan screen ({photo: id}, or legacy {uri, width, height}). */
export function photoFromParams(params: {
  photo?: string | string[]
  uri?: string | string[]
  width?: string | string[]
  height?: string | string[]
}): Photo | null {
  const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v)
  const id = one(params.photo)
  if (id && handoff.has(id)) return handoff.get(id)!
  const uri = one(params.uri)
  if (!uri) return null
  return { uri, width: Number(one(params.width)) || 0, height: Number(one(params.height)) || 0 }
}
