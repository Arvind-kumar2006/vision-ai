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
}: {
  source: 'camera' | 'library'
  multiple?: boolean
  max?: number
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

async function prepare(asset: ImagePicker.ImagePickerAsset): Promise<Photo> {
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
