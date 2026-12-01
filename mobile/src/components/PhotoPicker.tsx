import Ionicons from '@expo/vector-icons/Ionicons'
import { ReactNode, useState } from 'react'
import { Alert, Image, Pressable, Text, View } from 'react-native'
import { Photo, pickPhotos } from '@/lib/photos'
import { fonts } from '@/lib/theme'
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
      icon: 'images-outline' as const,
      label: 'Choose from gallery',
      accessibilityLabel: 'Choose photo from gallery',
      isFilled: false,
    },
    {
      source: 'camera' as const,
      icon: 'camera' as const,
      label: 'Take a photo',
      accessibilityLabel: 'Take a photo with camera',
      isFilled: fillCamera,
    },
  ]

  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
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
                gap: 7,
                borderRadius: 12,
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
              color={isFilled ? tones.textFilled : tones.accent}
            />
            <Text
              numberOfLines={1}
              style={{
                fontFamily: fonts.sans,
                fontSize: 13,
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
  emptyIllustration,
  emptyTitle,
  emptySubtitle,
}: {
  photo: Photo | null
  onPick: (photo: Photo) => void
  onClear: () => void
  disabled?: boolean
  hidePreview?: boolean
  fillCamera?: boolean
  emptyIllustration?: ReactNode
  emptyTitle?: string
  emptySubtitle?: string
}) {
  const { theme } = useTheme()


  return (
    <View style={{ gap: 14 }}>
      {photo && !hidePreview ? (
        <View style={{ borderRadius: 20, overflow: 'hidden' }}>
          <Image
            source={{ uri: photo.uri }}
            style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 20, backgroundColor: theme.raised }}
            resizeMode="cover"
          />
          {/* Photo selected pill */}
          <View
            style={{
              position: 'absolute',
              bottom: 12,
              left: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 14,
              backgroundColor: 'rgba(0,0,0,0.65)',
            }}
          >
            <Ionicons name="image-outline" size={15} color="#FFFFFF" />
            <Text style={{ fontFamily: fonts.sans, fontSize: 12, fontWeight: '600', color: '#FFFFFF' }}>
              Photo selected
            </Text>
          </View>

          {/* Remove close button */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove photo"
            onPress={onClear}
            disabled={disabled}
            hitSlop={8}
            style={({ pressed }) => ({
              position: 'absolute',
              top: 10,
              right: 10,
              width: 32,
              height: 32,
              borderRadius: 16,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? 'rgba(0,0,0,0.9)' : 'rgba(0,0,0,0.7)',
            })}
          >
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      ) : !photo && (emptyIllustration || emptyTitle) ? (
        <View
          style={{
            borderWidth: 1.5,
            borderStyle: 'dashed',
            borderColor: theme.control,
            backgroundColor: theme.card,
            borderRadius: 14,
            paddingVertical: 24,
            paddingHorizontal: 16,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          {emptyIllustration}
          {emptyTitle ? (
            <Text style={{ fontFamily: fonts.sans, fontSize: 16, fontWeight: '600', color: theme.ink, marginTop: 4 }}>
              {emptyTitle}
            </Text>
          ) : null}
          {emptySubtitle ? (
            <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: theme.ink2, textAlign: 'center' }}>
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
            <View key={photo.uri} style={{ flex: 1, aspectRatio: 1, borderRadius: 14, overflow: 'hidden' }}>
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
                  borderRadius: 14,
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
                borderRadius: 14,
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
    <View style={{ backgroundColor: theme.raised, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Body muted>{children}</Body>
    </View>
  )
}
