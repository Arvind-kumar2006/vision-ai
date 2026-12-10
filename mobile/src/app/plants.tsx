import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { identifyPlant } from '@/api/client'
import { MortarIllustration } from '@/components/Decorations'
import { QuickTipBanner } from '@/components/FeatureUI'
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
  Screen,
  SourceTag,
} from '@/components/ui'
import { usePlantUses } from '@/hooks/usePlantUses'
import { addHistory } from '@/lib/history'
import { Photo, photoFromParams } from '@/lib/photos'
import { useLocalSearchParams } from 'expo-router'
import { LANGS, PlantLang, strings } from '@/lib/plantStrings'
import { plantSpeech } from '@/lib/spokenText'
import { fonts } from '@/lib/theme'
import { PlantCandidate, PlantResult } from '@/types/api'

const MAX_PHOTOS = 5
const PLANT_STEPS = [
  'Preparing the photos',
  'Comparing them with Pl@ntNet',
  'Finding medicinal uses for the best match',
]
const ORGANS: { id: string; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'auto', label: 'Not sure', icon: 'help-outline' },
  { id: 'leaf', label: 'Leaf', icon: 'leaf-outline' },
  { id: 'flower', label: 'Flower', icon: 'flower-outline' },
  { id: 'fruit', label: 'Fruit', icon: 'nutrition-outline' },
  { id: 'bark', label: 'Bark', icon: 'layers-outline' },
]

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
      titleIcon="leaf"
    >
      {!result && !loading ? <QuickTipBanner tip="Include a clear leaf and, if there is one, a flower." /> : null}

      {!result && !loading ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ fontFamily: fonts.sans, fontSize: 15, fontWeight: '600', color: theme.ink }}>
              What you’ll get
            </Text>
            <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: theme.ink2 }}>
              The plant’s name, how sure the match is, and its medicinal uses.
            </Text>
          </View>
          <MortarIllustration />
        </Card>
      ) : null}

      <Card>
        <View style={{ gap: 4 }}>
          <Text style={{ fontFamily: fonts.sans, fontSize: 15, fontWeight: '600', color: theme.ink }}>
            Photos of one plant
          </Text>
          <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: theme.ink2 }}>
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

        <View style={{ height: 1, backgroundColor: theme.hairline, marginVertical: 2 }} />

        <View style={{ gap: 10 }}>
          <Text style={{ fontFamily: fonts.sans, fontSize: 14, fontWeight: '600', color: theme.ink }}>
            What do the photos show?
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {ORGANS.map((item) => {
              const active = item.id === organ
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="radio"
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected: active, disabled: loading }}
                  disabled={loading}
                  onPress={() => { setOrgan(item.id); setResult(null) }}
                  style={({ pressed }) => ({
                    opacity: pressed && !active ? 0.7 : 1,
                    minHeight: 44,
                    paddingHorizontal: 12,
                    borderRadius: 8,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    borderWidth: 1,
                    borderColor: active ? theme.accent : theme.control,
                    backgroundColor: active ? theme.accentSoft : theme.card,
                  })}
                >
                  <Ionicons name={item.icon} size={15} color={active ? theme.accent : theme.ink3} />
                  <Text
                    style={{
                      fontFamily: fonts.sans,
                      fontSize: 13,
                      fontWeight: active ? '600' : '400',
                      color: theme.ink,
                    }}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </View>

        <ActionButton
          label={loading ? 'Identifying…' : 'Identify this plant'}
          onPress={identify}
          icon="leaf-outline"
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
            badges={[
              { label: `${Math.round(best.score * 100)}% match`, tone: result.low_confidence ? 'warn' : 'good' },
              { label: s.fromPlantNet },
            ]}
            icon="leaf-outline"
            tone={result.low_confidence ? 'warn' : 'good'}
            footer={
              <View style={{ gap: 6 }}>
                <Body muted>{s.confidence}</Body>
                <ConfidenceBar value={best.score} warning={result.low_confidence} />
                {result.low_confidence ? <Banner title={s.lowTitle} message={s.lowBody} tone="warn" /> : null}
                <SourceTag>{`${Math.round(best.score * 100)}%`}</SourceTag>
              </View>
            }
          />

          <Card style={{ gap: 10 }}>
            <Text style={{ fontFamily: fonts.sans, fontSize: 16, fontWeight: '600', color: theme.ink }}>{s.language}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {LANGS.map((item) => {
                const active = item.id === lang
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="radio"
                    accessibilityLabel={item.name}
                    accessibilityState={{ selected: active }}
                    onPress={() => setLang(item.id)}
                    style={({ pressed }) => ({
                      opacity: pressed && !active ? 0.7 : 1,
                      minHeight: 44,
                      paddingHorizontal: 12,
                      borderRadius: 10,
                      justifyContent: 'center',
                      borderWidth: 1,
                      borderColor: active ? theme.accent : theme.control,
                      backgroundColor: active ? theme.accentSoft : theme.card,
                    })}
                  >
                    <Body>{item.name}</Body>
                  </Pressable>
                )
              })}
            </View>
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
          </Card>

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
