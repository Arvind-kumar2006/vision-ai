import * as Clipboard from 'expo-clipboard'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { captionImage, getHealth } from '@/api/client'
import { AttentionImage, HeatmapLegend } from '@/components/AttentionImage'
import { PhotoField } from '@/components/PhotoPicker'
import { DetailSection, LoadingResult, ResultError, ResultSummary } from '@/components/result/ResultParts'
import { ActionButton, Badge, Body, Card, Disclaimer, Eyebrow, KeyValue, Screen } from '@/components/ui'
import { SpeakButton } from '@/components/SpeakButton'
import { useTheme } from '@/components/ThemeProvider'
import { CAPTION_MODELS, HEATMAP_LABEL, modelName } from '@/lib/captionModels'
import { capitalize } from '@/lib/format'
import { captionSpeech } from '@/lib/spokenText'
import { addHistory } from '@/lib/history'
import { Photo, photoFromParams } from '@/lib/photos'
import { useLocalSearchParams } from 'expo-router'
import { fonts, radii } from '@/lib/theme'
import { CaptionResponse } from '@/types/api'

const STOP_WORDS = new Set(['a', 'an', 'the', 'of', 'in', 'on', 'at', 'to', 'with', 'and', 'is', 'are'])

const CAPTION_STEPS = [
  'Getting the photo ready',
  'Looking at the image with the AI model',
  'Choosing the words for the caption',
]

function firstContentWord(words: string[] = []): number {
  const index = words.findIndex((word) => !STOP_WORDS.has(word.toLowerCase()))
  return index >= 0 ? index : words.length ? 0 : -1
}

function formatSaved(date: Date): string {
  const day = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return `${day}, ${time}`
}

const MODEL_CONFIGS: Record<string, { subtitle: string; recommended?: boolean }> = {
  blip: { subtitle: 'Best Accuracy', recommended: true },
  catr: { subtitle: 'Quick & Simple' },
}

export default function CaptionScreen() {
  const { theme } = useTheme()
  const params = useLocalSearchParams<{ photo?: string; uri?: string; width?: string; height?: string }>()
  const [photo, setPhoto] = useState<Photo | null>(() => photoFromParams(params))
  const [model, setModel] = useState('blip')
  const [availability, setAvailability] = useState<Record<string, string>>({})
  const [result, setResult] = useState<CaptionResponse | null>(null)
  const [active, setActive] = useState(-1)
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    getHealth()
      .then((health) => {
        if (!alive) return
        setAvailability(health.caption_models ?? {})
        if (health.caption_model && CAPTION_MODELS.some((m) => m.id === health.caption_model)) {
          setModel(health.caption_model)
        }
      })
      .catch(() => {
        // Built-in default works fine
      })
    return () => { alive = false }
  }, [])

  const words = result?.words ?? []
  const grid = result && active >= 0 ? result.alphas[active] : null

  async function describe() {
    if (!photo) return
    setLoading(true)
    setError(null)
    setResult(null)
    setCopied(false)
    setSavedAt(null)
    try {
      const data = await captionImage(photo, model)
      setResult(data)
      addHistory({
        feature: 'caption',
        title: capitalize(data.caption),
        photoUri: photo.uri,
        // The attention grid is large and only used live, so it is not kept.
        result: { caption: data.caption, model: data.model, words: data.words },
        searchText: modelName(data.model),
      })
      setSavedAt(new Date())
      setActive(firstContentWord(data.words))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The photo couldn’t be described. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  async function copy() {
    if (!result) return
    await Clipboard.setStringAsync(result.caption)
    setCopied(true)
  }

  return (
    <Screen
      title="Caption"
      subtitle="Describe any photo in one line."
    >
      <Card>
        <AttentionImage
          photo={photo}
          grid={loading ? null : grid}
          onClear={() => { setPhoto(null); setResult(null); setError(null) }}
          disabled={loading}
        />
        {grid ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Badge label={HEATMAP_LABEL} tone="accent" />
            {words[active] ? <Badge label={`“${words[active]}”`} /> : null}
          </View>
        ) : null}
        <PhotoField
          photo={photo}
          hidePreview
          onPick={(picked) => { setPhoto(picked); setResult(null); setError(null) }}
          onClear={() => { setPhoto(null); setResult(null); setError(null) }}
          disabled={loading}
        />

        <View style={{ gap: 8 }}>
          <Eyebrow>Model</Eyebrow>
          <View
            accessibilityRole="radiogroup"
            style={{
              flexDirection: 'row',
              padding: 3,
              gap: 3,
              borderRadius: radii.control,
              backgroundColor: theme.raised,
            }}
          >
            {CAPTION_MODELS.map((item) => {
              // "not_loaded" just means the server loads this model on first use, so it stays selectable.
              const unavailable = availability[item.id] === 'unavailable'
              const selected = item.id === model
              const config = MODEL_CONFIGS[item.id]
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="radio"
                  accessibilityLabel={item.name}
                  accessibilityHint={unavailable ? 'Unavailable right now' : config?.subtitle ?? item.hint}
                  accessibilityState={{ selected, disabled: loading || Boolean(unavailable) }}
                  disabled={loading || Boolean(unavailable)}
                  onPress={() => { setModel(item.id); setResult(null) }}
                  style={[
                    {
                      flex: 1,
                      minHeight: 44,
                      paddingVertical: 6,
                      paddingHorizontal: 8,
                      borderRadius: radii.control - 2,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: selected ? theme.card : 'transparent',
                      borderWidth: 1,
                      borderColor: selected ? theme.hairline : 'transparent',
                    },
                    unavailable && { opacity: 0.5 },
                  ]}
                >
                  <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: 14, fontWeight: '600', color: selected ? theme.ink : theme.ink2 }}>
                    {item.name}
                  </Text>
                  <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: 12, color: theme.ink2 }}>
                    {unavailable ? 'Unavailable' : config?.subtitle ?? item.hint}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </View>

        <ActionButton
          label={loading ? 'Describing…' : 'Describe photo'}
          onPress={describe}
          disabled={!photo}
          loading={loading}
        />
      </Card>

      {loading ? <LoadingResult steps={CAPTION_STEPS} title="Writing a caption…" /> : null}
      {error ? <ResultError message={error} onRetry={describe} /> : null}

      {result ? (
        <>
          <ResultSummary
            eyebrow="Caption"
            title={capitalize(result.caption)}
            meta={savedAt ? `Saved to history · ${formatSaved(savedAt)}` : `Written by ${modelName(result.model)}`}
            action={{
              label: copied ? 'Copied' : 'Copy caption',
              onPress: copy,
              icon: copied ? 'checkmark' : 'copy-outline',
            }}
            footer={<SpeakButton text={(lang) => captionSpeech(result.caption, lang)} translate={{}} />}
          />

          <Eyebrow>Where the model looked</Eyebrow>
          <Card style={{ gap: 10 }}>
            {words.length > 0 ? (
              <View style={{ gap: 10 }}>
                <Body muted>Tap a word to highlight where the model looked in the photo above.</Body>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {words.map((word, index) => {
                      const selected = index === active
                      return (
                        <Pressable
                          key={`${word}-${index}`}
                          accessibilityRole="button"
                          accessibilityLabel={`Highlight “${word}”`}
                          accessibilityState={{ selected }}
                          onPress={() => setActive(selected ? -1 : index)}
                          style={({ pressed }) => ({
                            minHeight: 44,
                            paddingHorizontal: 12,
                            borderRadius: radii.control,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: selected ? theme.accent : pressed ? theme.raised : theme.card,
                            borderWidth: 1,
                            borderColor: selected ? theme.accent : theme.control,
                          })}
                        >
                          <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: selected ? theme.onAccent : theme.ink }}>
                            {word}
                          </Text>
                        </Pressable>
                      )
                    })}
                  </View>
                </ScrollView>
                <HeatmapLegend word={words[active]} />
              </View>
            ) : (
              <Body muted>No word highlights were returned for this caption.</Body>
            )}
          </Card>

          <DetailSection title="More details · how it works" hint="model, grid" icon="information-circle-outline">
            <KeyValue label="Model" value={modelName(result.model)} />
            <KeyValue
              label="Attention grid"
              value={`${result.grid_shape?.[0] ?? '—'} × ${result.grid_shape?.[1] ?? '—'}`}
              mono
            />
            <Disclaimer>
              Captions are written by a model and can be wrong. The overlay shows what the model focused on, not why.
            </Disclaimer>
          </DetailSection>
        </>
      ) : null}

    </Screen>
  )
}
