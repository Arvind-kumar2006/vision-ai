import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { identifyPlant } from '@/api/client'
import { PhotoStrip } from '@/components/PhotoPicker'
import { SpeakButton } from '@/components/SpeakButton'
import { CandidateList } from '@/components/plant/CandidateList'
import { PlantUses } from '@/components/plant/PlantUses'
import { DetailSection, LoadingResult, ResultError, ResultSummary } from '@/components/result/ResultParts'
import { useTheme } from '@/components/ThemeProvider'
import {
  ActionButton,
  Body,
  Banner,
  Button,
  Card,
  ConfidenceBar,
  Eyebrow,
  Screen,
} from '@/components/ui'
import { usePlantUses } from '@/hooks/usePlantUses'
import { addHistory } from '@/lib/history'
import { Photo, photoFromParams } from '@/lib/photos'
import { useLocalSearchParams } from 'expo-router'
import { LANGS, PlantLang, strings } from '@/lib/plantStrings'
import { plantSpeech } from '@/lib/spokenText'
import { fonts, radii, tabular } from '@/lib/theme'
import { PlantCandidate, PlantResult } from '@/types/api'

const MAX_PHOTOS = 5
const PLANT_STEPS = [
  'Preparing the photos',
  'Comparing them with Pl@ntNet',
  'Finding medicinal uses for the best match',
]
const ORGANS: { id: string; label: string }[] = [
  { id: 'auto', label: 'Not sure' },
  { id: 'leaf', label: 'Leaf' },
  { id: 'flower', label: 'Flower' },
  { id: 'fruit', label: 'Fruit' },
  { id: 'bark', label: 'Bark' },
]

function Segmented<T extends string>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: { id: T; label: string }[]
  value: T
  onChange: (id: T) => void
  disabled?: boolean
}) {
  const { theme } = useTheme()
  return (
    <View
      accessibilityRole="radiogroup"
      style={{ flexDirection: 'row', padding: 3, gap: 2, borderRadius: radii.control, backgroundColor: theme.raised }}
    >
      {options.map((item) => {
        const active = item.id === value
        return (
          <Pressable
            key={item.id}
            accessibilityRole="radio"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: active, disabled }}
            disabled={disabled}
            onPress={() => onChange(item.id)}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: 44,
              paddingHorizontal: 4,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radii.control - 2,
              borderWidth: 1,
              borderColor: active ? theme.hairline : 'transparent',
              backgroundColor: active ? theme.card : 'transparent',
              opacity: pressed && !active ? 0.7 : 1,
            })}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{ fontFamily: fonts.sans, fontSize: 13, fontWeight: active ? '600' : '400', color: active ? theme.ink : theme.ink2 }}
            >
              {item.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

export default function PlantsScreen() {
  const { theme } = useTheme()
  const params = useLocalSearchParams<{ photo?: string; uri?: string; width?: string; height?: string }>()
  const [photos, setPhotos] = useState<Photo[]>(() => { const p = photoFromParams(params); return p ? [p] : [] })
  const [organ, setOrgan] = useState('auto')
  const [lang, setLang] = useState<PlantLang>('en')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<PlantResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<PlantCandidate | null>(null)

  const best = selected ?? result?.best ?? null
  const { uses, error: usesError, loading: usesLoading, retry } = usePlantUses(
    best?.scientific_name,
    best?.common_names ?? [],
    lang,
  )
  const s = strings(lang)

  async function identify() {
    if (!photos.length) return
    setLoading(true)
    setError(null)
    setResult(null)
    setSelected(null)
    try {
      const res = await identifyPlant(photos, organ)
      setResult(res)
      if (res.status === 'ok' && res.best) {
        addHistory({
          feature: 'plants',
          title: res.best.common_names?.[0] || res.best.scientific_name,
          subtitle: res.best.common_names?.[0] ? res.best.scientific_name : undefined,
          photoUri: photos[0]?.uri,
          result: res,
          searchText: [res.best.family, ...(res.best.common_names ?? [])].filter(Boolean).join(' '),
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The plant couldn’t be identified. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const ok = result?.status === 'ok'

  return (
    <Screen
      title="Plants"
      subtitle="Find out what a plant is and how it’s used in traditional medicine."
    >
      <Card>
        <View style={{ gap: 4 }}>
          <Text style={{ fontFamily: fonts.sans, fontSize: 18, lineHeight: 24, fontWeight: '600', color: theme.ink }}>
            Photos of one plant
          </Text>
          <Text style={{ fontFamily: fonts.sans, fontSize: 14, color: theme.ink2 }}>
            Up to 5. More angles give a better match.
          </Text>
        </View>

        <PhotoStrip
          photos={photos}
          onAdd={(added) => { setPhotos((current) => [...current, ...added].slice(0, MAX_PHOTOS)); setResult(null); setError(null) }}
          onRemove={(index) => { setPhotos((current) => current.filter((_, i) => i !== index)); setResult(null) }}
          max={MAX_PHOTOS}
          disabled={loading}
        />

        <View style={{ gap: 8 }}>
          <Text style={{ fontFamily: fonts.sans, fontSize: 14, fontWeight: '600', color: theme.ink }}>
            What do the photos show?
          </Text>
          <Segmented
            options={ORGANS}
            value={organ}
            onChange={(id) => { setOrgan(id); setResult(null) }}
            disabled={loading}
          />
        </View>

        <ActionButton
          label={loading ? 'Identifying…' : 'Identify this plant'}
          onPress={identify}
          disabled={!photos.length}
          loading={loading}
        />

      </Card>

      {loading ? <LoadingResult steps={PLANT_STEPS} title="Identifying the plant…" /> : null}
      {error ? <ResultError message={error} onRetry={identify} /> : null}
      {result && !ok ? <Banner title={s.noMatchTitle} message={s.noMatchBody} tone="warn" /> : null}

      {ok && best ? (
        <>
          <ResultSummary
            eyebrow={selected ? s.others : s.bestMatch(result.images ?? photos.length)}
            title={best.scientific_name}
            subtitle={[best.common_names?.slice(0, 4).join(', '), best.family ? `${s.family}: ${best.family}` : null]
              .filter(Boolean)
              .join(' · ')}
            icon="leaf-outline"
            tone={result.low_confidence ? 'warn' : 'good'}
            footer={
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Body muted style={{ fontSize: 14 }}>{s.confidence}</Body>
                  <Text
                    style={[
                      { fontFamily: fonts.sans, fontSize: 14, fontWeight: '600', color: result.low_confidence ? theme.warning : theme.success },
                      tabular,
                    ]}
                  >
                    {`${Math.round(best.score * 100)}% match`}
                  </Text>
                </View>
                <ConfidenceBar value={best.score} warning={result.low_confidence} />
                {result.low_confidence ? <Banner title={s.lowTitle} message={s.lowBody} tone="warn" /> : null}
              </View>
            }
          />

          <View style={{ gap: 8 }}>
            <Eyebrow>{s.language}</Eyebrow>
            <Segmented
              options={LANGS.map((item) => ({ id: item.id, label: item.name }))}
              value={lang}
              onChange={setLang}
            />
            <SpeakButton
              lang={lang}
              langs={['en', 'hi', 'kn']}
              text={(sayLang) =>
                plantSpeech(
                  best,
                  { lowConfidence: result.low_confidence, guide: selected ? null : result.guide, uses },
                  sayLang,
                )
              }
            />
          </View>

          <PlantUses
            uses={uses}
            guide={result.guide}
            lang={lang}
            loading={usesLoading}
            error={usesError}
          />
          {usesLoading || usesError ? (
            <Button label="Try again for uses" onPress={retry} compact disabled={usesLoading} icon="refresh-outline" />
          ) : null}

          {(result.candidates?.length ?? 0) > 1 ? (
            <DetailSection title={s.others} hint={`${result.candidates!.length}`} icon="apps-outline">
              <CandidateList
                candidates={result.candidates!}
                selectedName={best.scientific_name}
                onSelect={(candidate) => setSelected(candidate)}
              />
              {selected ? (
                <Button label="Show best match again" onPress={() => setSelected(null)} compact icon="arrow-undo-outline" />
              ) : null}
            </DetailSection>
          ) : null}
        </>
      ) : null}
    </Screen>
  )
}
