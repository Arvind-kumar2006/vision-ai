import Ionicons from '@expo/vector-icons/Ionicons'
import { ReactNode, useState } from 'react'
import { Alert, Image, Pressable, Text, View } from 'react-native'
import { Photo, pickPhotos } from '@/lib/photos'
import { fonts, radii } from '@/lib/theme'
import { useTheme } from './ThemeProvider'
import { Body } from './ui'

export function PickActions({
  onPick,
  multiple,
  max,
  disabled,
  fillCamera = false,
}: {
  onPick: (photos: Photo[]) => void
  multiple: boolean
  max: number
  disabled?: boolean
  fillCamera?: boolean
}) {
  const { theme } = useTheme()
  const [busy, setBusy] = useState(false)

  const tones = {
    accent: theme.accent,
    border: theme.control,
    bgFilled: theme.accent,
    textFilled: theme.onAccent,
  }

  async function choose(source: 'camera' | 'library') {
    setBusy(true)
    try {
      const photos = await pickPhotos({ source, multiple, max })
      if (photos.length) onPick(photos)
    } catch (error) {
      Alert.alert('Could not open photos', error instanceof Error ? error.message : 'Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const actions = [
    {
      source: 'library' as const,
      icon: 'image-outline' as const,
      label: 'Gallery',
      accessibilityLabel: 'Choose photo from gallery',
      isFilled: false,
    },
    {
      source: 'camera' as const,
      icon: 'camera-outline' as const,
      label: 'Take a photo',
      accessibilityLabel: 'Take a photo with camera',
      isFilled: fillCamera,
    },
  ]

  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {actions.map((action) => {
        const isFilled = action.isFilled
        return (
          <Pressable
            key={action.source}
            accessibilityRole="button"
            accessibilityLabel={action.accessibilityLabel}
            disabled={disabled || busy}
            onPress={() => choose(action.source)}
            style={({ pressed }) => [
              {
                flex: 1,
                minHeight: 48,
                paddingHorizontal: 10,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                borderRadius: radii.control,
                borderWidth: isFilled ? 0 : 1,
                borderColor: tones.border,
                backgroundColor: isFilled ? tones.bgFilled : pressed ? theme.raised : theme.card,
                overflow: 'hidden',
              },
              pressed && { opacity: 0.8 },
              (disabled || busy) && { opacity: 0.5 },
            ]}
          >
            <Ionicons
              name={action.icon}
              size={18}
              color={isFilled ? tones.textFilled : theme.ink}
            />
            <Text
              numberOfLines={1}
              style={{
                fontFamily: fonts.sans,
                fontSize: 15,
                fontWeight: '600',
                color: isFilled ? tones.textFilled : theme.ink,
                flexShrink: 1,
              }}
            >
              {busy ? 'Opening…' : action.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** Single-photo picker used by Caption, Prescription and Product Label. */
export function PhotoField({
  photo,
  onPick,
  onClear,
  disabled,
  hidePreview = false,
  fillCamera = false,
  emptyTitle,
  emptySubtitle,
}: {
  photo: Photo | null
  onPick: (photo: Photo) => void
  onClear: () => void
  disabled?: boolean
  hidePreview?: boolean
  fillCamera?: boolean
  /** No longer drawn: the design uses a plain grey photo area. Kept so callers still compile. */
  emptyIllustration?: ReactNode
  emptyTitle?: string
  emptySubtitle?: string
}) {
  const { theme } = useTheme()


  return (
    <View style={{ gap: 12 }}>
      {photo && !hidePreview ? (
        <View style={{ borderRadius: radii.media, overflow: 'hidden' }}>
          <Image
            source={{ uri: photo.uri }}
            style={{ width: '100%', aspectRatio: 4 / 3, backgroundColor: theme.raised }}
            resizeMode="contain"
          />
          {/* Remove close button */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove photo"
            onPress={onClear}
            disabled={disabled}
            hitSlop={8}
            style={({ pressed }) => ({
              position: 'absolute',
              top: 8,
              right: 8,
              width: 36,
              height: 36,
              borderRadius: radii.control,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? 'rgba(20,25,31,0.9)' : 'rgba(20,25,31,0.72)',
            })}
          >
            <Ionicons name="close" size={20} color="#FFFFFF" />
          </Pressable>
        </View>
      ) : !photo && !hidePreview ? (
        <View
          style={{
            aspectRatio: 4 / 3,
            backgroundColor: theme.raised,
            borderRadius: radii.media,
            paddingHorizontal: 24,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
          }}
        >
          <Text style={{ fontFamily: fonts.sans, fontSize: 15, fontWeight: emptyTitle ? '600' : '400', color: emptyTitle ? theme.ink : theme.ink2 }}>
            {emptyTitle ?? 'Photo'}
          </Text>
          {emptySubtitle ? (
            <Text style={{ fontFamily: fonts.sans, fontSize: 13, lineHeight: 18, color: theme.ink2, textAlign: 'center' }}>
              {emptySubtitle}
            </Text>
          ) : null}
        </View>
      ) : null}

      <PickActions
        onPick={(photos) => onPick(photos[0])}
        multiple={false}
        max={1}
        disabled={disabled}
        fillCamera={fillCamera}
      />
    </View>
  )
}

/** Up-to-five thumbnails with add/remove, used by Plants. */
export function PhotoStrip({
  photos,
  onAdd,
  onRemove,
  max,
  disabled,
}: {
  photos: Photo[]
  onAdd: (photos: Photo[]) => void
  onRemove: (index: number) => void
  max: number
  disabled?: boolean
}) {
  const { theme } = useTheme()
  const displayPhotos = photos.slice(0, 3)
  const remaining = photos.length - displayPhotos.length

  return (
    <View style={{ gap: 12 }}>
      {photos.length < max ? (
        <PickActions
          onPick={onAdd}
          multiple
          max={max - photos.length}
          disabled={disabled}
          fillCamera
        />
      ) : null}

      {photos.length > 0 ? (
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          {displayPhotos.map((photo, index) => (
            <View key={photo.uri} style={{ flex: 1, aspectRatio: 1, borderRadius: radii.media, overflow: 'hidden' }}>
              <Image
                source={{ uri: photo.uri }}
                style={{ width: '100%', height: '100%', backgroundColor: theme.raised }}
                resizeMode="cover"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove photo ${index + 1}`}
                disabled={disabled}
                onPress={() => onRemove(index)}
                hitSlop={10}
                style={({ pressed }) => ({
                  position: 'absolute',
                  top: 4,
                  right: 4,
                  width: 28,
                  height: 28,
                  borderRadius: radii.tag,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: pressed ? 'rgba(0,0,0,0.9)' : 'rgba(0,0,0,0.65)',
                })}
              >
                <Ionicons name="close" size={14} color="#FFFFFF" />
              </Pressable>
            </View>
          ))}
          {remaining > 0 ? (
            <View
              style={{
                flex: 1,
                aspectRatio: 1,
                borderRadius: radii.media,
                backgroundColor: theme.raised,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontFamily: fonts.sans, fontSize: 16, fontWeight: '600', color: theme.ink2 }}>
                +{remaining}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: theme.ink3, textAlign: 'center' }}>
        {photos.length} of {max} photos
      </Text>
    </View>
  )
}

/** Small inline label used for source tags like "from PlantNet". */
export function MonoLabel({ children }: { children: string }) {
  const { theme } = useTheme()
  return (
    <View style={{ backgroundColor: theme.raised, borderRadius: radii.tag, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Body muted>{children}</Body>
    </View>
  )
}
