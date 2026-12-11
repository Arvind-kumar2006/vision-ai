/**
 * Scan flow: opening this tab shows the live camera straight away (expo-camera).
 * Tap the shutter → "What do you want to scan?" → the chosen feature opens with the photo.
 * Gallery is still available for photos already on the phone.
 */
import Ionicons from '@expo/vector-icons/Ionicons'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { FEATURE_ORDER, ListCard } from '@/components/FeatureGrid'
import { useTheme } from '@/components/ThemeProvider'
import { Banner, Button, Eyebrow } from '@/components/ui'
import { FEATURES, type Feature } from '@/lib/history'
import { handOffPhoto, pickPhotos, preparePhoto, type Photo } from '@/lib/photos'
import { fonts, radii } from '@/lib/theme'

const DARK = '#0b0f17'
const WHITE = '#ffffff'
const MUTED = 'rgba(255,255,255,0.72)'

type Stage = 'camera' | 'preview' | 'choose'

export default function CameraScreen() {
  const insets = useSafeAreaInsets()
  const [permission, requestPermission] = useCameraPermissions()
  const cameraRef = useRef<CameraView>(null)
  const [focused, setFocused] = useState(false)
  const [ready, setReady] = useState(false)
  const [stage, setStage] = useState<Stage>('camera')
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [facing, setFacing] = useState<'back' | 'front'>('back')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The camera only runs while this tab is on screen; leaving it starts fresh next time.
  useFocusEffect(
    useCallback(() => {
      setFocused(true)
      return () => {
        setFocused(false)
        setReady(false)
        setStage('camera')
        setPhoto(null)
        setError(null)
      }
    }, []),
  )

  async function shoot() {
    if (!cameraRef.current || !ready || busy) return
    setBusy(true)
    setError(null)
    try {
      const shot = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        exif: false,
      })
      if (!shot?.uri) throw new Error('No photo')
      setPhoto(await preparePhoto(shot))
      setStage('choose')
    } catch {
      setError('The photo couldn’t be taken. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function fromGallery() {
    setBusy(true)
    setError(null)
    try {
      const [picked] = await pickPhotos({ source: 'library' })
      if (picked) {
        setPhoto(picked)
        setStage('choose')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The photo couldn’t be opened. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  function choose(key: Feature) {
    if (!photo) return
    router.push({
      pathname: FEATURES[key].route,
      params: { photo: handOffPhoto(photo) },
    } as never)
  }

  function retake() {
    setPhoto(null)
    setReady(false)
    setError(null)
    setStage('camera')
  }

  // Android back button: from "What do you want to scan?" go back to the camera, not out of the tab.
  useEffect(() => {
    if (stage === 'camera') return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      retake()
      return true
    })
    return () => sub.remove()
  }, [stage])

  const close = () => router.navigate('/')
  const flip = () => setFacing((f) => (f === 'back' ? 'front' : 'back'))
  const granted = !!permission?.granted
  const live = stage === 'camera' && focused && granted

  if (stage === 'choose' && photo) {
    return <ChooseScreen photo={photo} busy={busy} error={error} onSelect={choose} onRetake={retake} onGallery={fromGallery} />
  }

  return (
    <View style={{ flex: 1, backgroundColor: DARK }}>
      {live ? (
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing={facing}
          onCameraReady={() => setReady(true)}
          onMountError={() => setError('The camera couldn’t start. You can still choose a photo from the gallery.')}
        />
      ) : null}

      <View
        style={{
          flex: 1,
          paddingTop: insets.top + 8,
          paddingBottom: stage === 'choose' ? 0 : insets.bottom + 16,
        }}
      >
        {/* Top bar */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 16,
          }}
        >
          {stage === 'camera' ? (
            <RoundButton icon="close" label="Close" onPress={close} />
          ) : (
            <RoundButton icon="arrow-back" label="Back to camera" onPress={retake} />
          )}
          <Text
            style={{
              fontFamily: fonts.sans,
              fontSize: 18,
              lineHeight: 24,
              fontWeight: '600',
              color: WHITE,
            }}
          >
            {stage === 'camera' ? 'Scan' : 'Check your photo'}
          </Text>
          {stage === 'camera' && granted ? (
            <RoundButton
              icon="camera-reverse-outline"
              label={facing === 'back' ? 'Use front camera' : 'Use back camera'}
              onPress={flip}
            />
          ) : (
            <View style={{ width: 48 }} />
          )}
        </View>

        {/* Frame / preview */}
        <View
          style={{
            flex: 1,
            padding: stage === 'choose' ? 16 : 24,
            justifyContent: 'center',
          }}
        >
          <View
            style={
              photo && stage !== 'camera'
                ? { flex: 1, width: '100%' }
                : {
                    aspectRatio: 3 / 4,
                    width: '100%',
                    maxHeight: '100%',
                    alignSelf: 'center',
                  }
            }
          >
            {photo && stage !== 'camera' ? (
              <Image
                source={{ uri: photo.uri }}
                resizeMode="contain"
                accessibilityLabel="Your photo"
                style={{
                  flex: 1,
                  borderRadius: radii.card,
                  backgroundColor: 'rgba(255,255,255,0.06)',
                }}
              />
            ) : !permission ? (
              <View
                style={{
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ActivityIndicator color={WHITE} size="large" />
              </View>
            ) : !granted ? (
              <View
                style={{
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 12,
                  paddingHorizontal: 16,
                }}
              >
                <Ionicons name="camera-outline" size={48} color={MUTED} />
                <Text
                  style={{
                    fontFamily: fonts.sans,
                    fontSize: 18,
                    lineHeight: 24,
                    fontWeight: '600',
                    color: WHITE,
                    textAlign: 'center',
                  }}
                >
                  Allow camera access
                </Text>
                <Text
                  style={{
                    fontFamily: fonts.sans,
                    fontSize: 14,
                    lineHeight: 20,
                    color: MUTED,
                    textAlign: 'center',
                  }}
                >
                  Pehchaan needs the camera to take a photo of what you want to check.
                </Text>
                <View style={{ flexDirection: 'row', marginTop: 8 }}>
                  <DarkButton
                    label={permission.canAskAgain ? 'Allow camera' : 'Open settings'}
                    icon="camera"
                    primary
                    onPress={() => (permission.canAskAgain ? requestPermission() : Linking.openSettings())}
                  />
                </View>
              </View>
            ) : (
              <View
                style={{
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  paddingBottom: 16,
                }}
              >
                <Corners />
                {busy ? (
                  <ActivityIndicator color={WHITE} size="large" style={{ marginBottom: 'auto', marginTop: 'auto' }} />
                ) : null}
                <Text
                  style={{
                    fontFamily: fonts.sans,
                    fontSize: 14,
                    lineHeight: 20,
                    color: WHITE,
                    textAlign: 'center',
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 999,
                    overflow: 'hidden',
                    backgroundColor: 'rgba(0,0,0,0.45)',
                  }}
                >
                  Fit it inside the frame, in good light
                </Text>
              </View>
            )}
          </View>
        </View>

        {error ? (
          <View
            accessibilityRole="alert"
            style={{
              marginHorizontal: 16,
              marginBottom: 12,
              flexDirection: 'row',
              gap: 8,
              padding: 12,
              borderRadius: radii.control,
              backgroundColor: 'rgba(180,35,24,0.85)',
            }}
          >
            <Ionicons name="alert-circle" size={20} color={WHITE} />
            <Text
              style={{
                flex: 1,
                fontFamily: fonts.sans,
                fontSize: 14,
                lineHeight: 20,
                color: WHITE,
              }}
            >
              {error}
            </Text>
          </View>
        ) : null}

        {/* Controls */}
        {stage === 'camera' ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-around',
              paddingHorizontal: 24,
            }}
          >
            <LabelledButton icon="images-outline" label="Gallery" onPress={fromGallery} disabled={busy} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Take photo"
              disabled={busy || !ready || !live}
              onPress={shoot}
              style={{
                width: 80,
                height: 80,
                borderRadius: 40,
                borderWidth: 4,
                borderColor: WHITE,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: busy || !ready || !live ? 0.5 : 1,
              }}
            >
              {({ pressed }) => (
                <View
                  style={{
                    width: 62,
                    height: 62,
                    borderRadius: 31,
                    backgroundColor: pressed ? MUTED : WHITE,
                  }}
                />
              )}
            </Pressable>
            <LabelledButton
              icon="camera-reverse-outline"
              label={facing === 'back' ? 'Back' : 'Front'}
              onPress={flip}
              disabled={busy || !granted}
            />
          </View>
        ) : null}

        {stage === 'preview' ? (
          <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16 }}>
            <DarkButton label="Retake" icon="refresh" onPress={retake} />
            <DarkButton label="Use photo" icon="checkmark" primary onPress={() => setStage('choose')} />
          </View>
        ) : null}

      </View>
    </View>
  )
}

const CTA: Record<Feature, string> = {
  caption: 'Describe photo',
  prescription: 'Read prescription',
  'product-label': 'Check this label',
  plants: 'Name this plant',
}

/** After a photo is taken: the photo, Gallery / Take a photo, the four checks as a radio list, one primary button. */
function ChooseScreen({
  photo,
  busy,
  error,
  onSelect,
  onRetake,
  onGallery,
}: {
  photo: Photo
  busy: boolean
  error: string | null
  onSelect: (key: Feature) => void
  onRetake: () => void
  onGallery: () => void
}) {
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const [picked, setPicked] = useState<Feature>('caption')
  return (
    <View style={{ flex: 1, backgroundColor: theme.page, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, minHeight: 56 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to camera"
          onPress={onRetake}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="chevron-back" size={24} color={theme.ink} />
        </Pressable>
        <Text style={{ fontFamily: fonts.sans, fontSize: 22, lineHeight: 28, fontWeight: '600', color: theme.ink }}>
          Scan a photo
        </Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 16 }}>
        <View style={{ aspectRatio: 4 / 3, borderRadius: radii.card, backgroundColor: theme.raised, overflow: 'hidden' }}>
          <Image source={{ uri: photo.uri }} resizeMode="contain" accessibilityLabel="Your photo" style={{ flex: 1 }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove photo"
            onPress={onRetake}
            style={{
              position: 'absolute',
              top: 8,
              right: 8,
              width: 36,
              height: 36,
              borderRadius: radii.control,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(20,25,31,0.72)',
            }}
          >
            <Ionicons name="close" size={20} color={WHITE} />
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button label="Gallery" icon="image-outline" onPress={onGallery} disabled={busy} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="Take a photo" icon="camera-outline" onPress={onRetake} disabled={busy} />
          </View>
        </View>

        {error ? <Banner tone="bad" title={error} /> : null}

        <View style={{ gap: 12 }}>
          <Eyebrow>What should we check?</Eyebrow>
          <ListCard>
            {FEATURE_ORDER.map((key) => {
              const on = picked === key
              return (
                <Pressable
                  key={key}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => setPicked(key)}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    minHeight: 64,
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    backgroundColor: pressed ? theme.raised : 'transparent',
                  })}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontFamily: fonts.sans, fontSize: 16, fontWeight: '600', color: theme.ink }}>
                      {FEATURES[key].label}
                    </Text>
                    <Text style={{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: theme.ink2 }}>
                      {FEATURES[key].text}
                    </Text>
                  </View>
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 11,
                      borderWidth: on ? 2 : 1.5,
                      borderColor: on ? theme.accent : theme.ink3,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: theme.accent }} /> : null}
                  </View>
                </Pressable>
              )
            })}
          </ListCard>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="lock-closed-outline" size={16} color={theme.ink3} />
          <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 13, lineHeight: 18, color: theme.ink2 }}>
            Your photo is only sent to check it.
          </Text>
        </View>
      </ScrollView>

      <View
        style={{
          padding: 16,
          paddingBottom: insets.bottom + 16,
          borderTopWidth: 1,
          borderTopColor: theme.hairline,
          backgroundColor: theme.card,
        }}
      >
        <Button label={CTA[picked]} icon="arrow-forward" variant="primary" onPress={() => onSelect(picked)} disabled={busy} />
      </View>
    </View>
  )
}

/** Four L-shaped corner marks around the frame. */
function Corners() {
  const size = 32
  const w = 4
  const base = {
    position: 'absolute' as const,
    width: size,
    height: size,
    borderColor: WHITE,
  }
  return (
    <>
      <View
        style={[
          base,
          {
            top: 0,
            left: 0,
            borderTopWidth: w,
            borderLeftWidth: w,
            borderTopLeftRadius: radii.card,
          },
        ]}
      />
      <View
        style={[
          base,
          {
            top: 0,
            right: 0,
            borderTopWidth: w,
            borderRightWidth: w,
            borderTopRightRadius: radii.card,
          },
        ]}
      />
      <View
        style={[
          base,
          {
            bottom: 0,
            left: 0,
            borderBottomWidth: w,
            borderLeftWidth: w,
            borderBottomLeftRadius: radii.card,
          },
        ]}
      />
      <View
        style={[
          base,
          {
            bottom: 0,
            right: 0,
            borderBottomWidth: w,
            borderRightWidth: w,
            borderBottomRightRadius: radii.card,
          },
        ]}
      />
    </>
  )
}

type IconName = React.ComponentProps<typeof Ionicons>['name']

function RoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? 'rgba(0,0,0,0.7)' : 'rgba(0,0,0,0.45)',
      })}
    >
      <Ionicons name={icon} size={24} color={WHITE} />
    </Pressable>
  )
}

function LabelledButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: IconName
  label: string
  onPress: () => void
  disabled?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        gap: 4,
        minWidth: 64,
        opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
      })}
    >
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'rgba(255,255,255,0.12)',
        }}
      >
        <Ionicons name={icon} size={24} color={WHITE} />
      </View>
      <Text
        style={{
          fontFamily: fonts.sans,
          fontSize: 12,
          lineHeight: 16,
          color: MUTED,
        }}
      >
        {label}
      </Text>
    </Pressable>
  )
}

function DarkButton({
  label,
  icon,
  onPress,
  primary,
}: {
  label: string
  icon: IconName
  onPress: () => void
  primary?: boolean
}) {
  const { theme } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 48,
        borderRadius: radii.control,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: primary
          ? pressed
            ? theme.accentHover
            : theme.accent
          : pressed
            ? 'rgba(255,255,255,0.24)'
            : 'rgba(255,255,255,0.12)',
      })}
    >
      <Ionicons name={icon} size={20} color={WHITE} />
      <Text
        style={{
          fontFamily: fonts.sans,
          fontSize: 16,
          fontWeight: '600',
          color: WHITE,
        }}
      >
        {label}
      </Text>
    </Pressable>
  )
}
