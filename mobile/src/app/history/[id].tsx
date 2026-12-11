/**
 * One saved scan. The saved result is plain JSON from an older or newer app version,
 * so every part is checked before it is shown: a missing field hides its section.
 */
import { router, useLocalSearchParams } from 'expo-router'
import { useMemo } from 'react'
import { Alert, Image, View } from 'react-native'
import { CandidateList } from '@/components/plant/CandidateList'
import { MedicineCard } from '@/components/prescription/MedicineCard'
import {
  ExplanationCard,
  IngredientsCard,
  LabelHeader,
  MoreDetails,
  NutritionCard,
} from '@/components/product-label/Result'
import { ResultSummary } from '@/components/result/ResultParts'
import { useTheme } from '@/components/ThemeProvider'
import { radii } from '@/lib/theme'
import { Banner, Body, Bullets, Button, Card, EmptyState, Screen, SectionHeading } from '@/components/ui'
import { modelName } from '@/lib/captionModels'
import { capitalize } from '@/lib/format'
import { deleteHistory, FEATURES, getHistoryItem, type HistoryDetail } from '@/lib/history'
import { formatWhen } from '@/components/HistoryRow'
import type { MedicineItem, PlantCandidate, PlantGuide, ProductLabelResult } from '@/types/api'

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

export default function HistoryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const item = useMemo(() => (id ? getHistoryItem(String(id)) : null), [id])

  if (!item) {
    return (
      <Screen title="Scan">
        <EmptyState icon="time-outline" title="Scan not found" text="It may have been deleted." />
      </Screen>
    )
  }

  const confirmDelete = () =>
    Alert.alert('Delete this scan?', 'The result and photo will be removed from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteHistory(item.id)
          router.back()
        },
      },
    ])

  return (
    <Screen title={FEATURES[item.feature].label} subtitle={`Saved scan · ${formatWhen(item.createdAt)}`}>
      {item.thumbUri ? <SavedPhoto uri={item.thumbUri} /> : null}
      {isObj(item.result) ? (
        <SavedResult item={item} result={item.result} />
      ) : (
        <>
          <ResultSummary eyebrow={FEATURES[item.feature].label} title={item.title} subtitle={item.subtitle} icon={FEATURES[item.feature].icon} />
          <Banner title="Full result not saved" message="This scan was saved by an older version of the app." tone="neutral" />
        </>
      )}
      <Button label="Delete this scan" icon="trash-outline" variant="danger" onPress={confirmDelete} />
    </Screen>
  )
}

function SavedPhoto({ uri }: { uri: string }) {
  const { theme } = useTheme()
  return (
    <Image
      source={{ uri }}
      resizeMode="contain"
      accessibilityLabel="Saved photo"
      style={{ width: '100%', height: 300, borderRadius: radii.card, backgroundColor: theme.raised }}
    />
  )
}

function SavedResult({ item, result }: { item: HistoryDetail; result: Obj }) {
  switch (item.feature) {
    case 'caption':
      return <CaptionResult result={result} fallback={item.title} />
    case 'prescription':
      return <PrescriptionResult result={result} title={item.title} subtitle={item.subtitle} />
    case 'product-label':
      return <FoodResult result={result} />
    case 'plants':
      return <PlantResult result={result} />
    default:
      return null
  }
}

function CaptionResult({ result, fallback }: { result: Obj; fallback: string }) {
  const caption = str(result.caption)
  const model = str(result.model)
  return (
    <ResultSummary
      eyebrow="Caption"
      title={caption ? capitalize(caption) : fallback}
      badges={model ? [{ label: modelName(model), tone: 'accent' }] : undefined}
      icon="image-outline"
    />
  )
}

function PrescriptionResult({ result, title, subtitle }: { result: Obj; title: string; subtitle?: string }) {
  // Keep only rows that at least have a name, so old or partial saves never crash the table.
  const medicines = list(result.medicines).filter(
    (m): m is MedicineItem => isObj(m) && typeof m.name === 'string' && m.name.trim() !== '',
  )
  const diagnoses = list(result.diagnoses)
    .map((d) => (isObj(d) ? str(d.text) : str(d)))
    .filter((d): d is string => !!d)
  const alerts = list(result.allergy_alerts)
    .map((a) => (isObj(a) ? str(a.text) : null))
    .filter((a): a is string => !!a)
  const notes = list(result.review_notes).filter((n): n is string => !!str(n))

  return (
    <>
      {alerts.length ? <Banner title="Allergy warning" message={alerts.join('\n')} tone="warn" /> : null}
      <ResultSummary eyebrow="Prescription" title={title} subtitle={subtitle} icon="medkit-outline" />
      {medicines.length ? (
        <View style={{ gap: 10 }}>
          <SectionHeading>Medicines</SectionHeading>
          {medicines.map((med, index) => (
            <MedicineCard key={`${str(med.name) ?? 'med'}-${index}`} item={med} index={index} />
          ))}
        </View>
      ) : null}
      {diagnoses.length ? (
        <Card style={{ gap: 6 }}>
          <Body muted>Diagnosis</Body>
          <Bullets items={diagnoses} />
        </Card>
      ) : null}
      {notes.length ? (
        <Card style={{ gap: 6 }}>
          <Body muted>Review notes</Body>
          <Bullets items={notes} tone="warn" />
        </Card>
      ) : null}
    </>
  )
}

function FoodResult({ result }: { result: Obj }) {
  // The label parts already handle missing values; give them a safe base shape.
  const label = {
    ...result,
    status: 'ok',
    tips: list(result.tips).filter((t): t is string => !!str(t)),
  } as unknown as ProductLabelResult
  const explanation = str(result.explanation)
  return (
    <>
      <LabelHeader result={label} aiScore={isObj(result.ai_score) ? (label.ai_score ?? null) : null} />
      {explanation ? (
        <ExplanationCard
          explanation={explanation}
          loading={false}
          onRetry={() => {}}
          note={str(result.explanation_note)}
          tips={label.tips}
        />
      ) : null}
      <NutritionCard result={label} />
      <IngredientsCard result={label} />
      <MoreDetails result={label} />
    </>
  )
}

function PlantResult({ result }: { result: Obj }) {
  const best = isObj(result.best) && str(result.best.scientific_name) ? (result.best as unknown as PlantCandidate) : null
  const candidates = list(result.candidates).filter(
    (c): c is PlantCandidate => isObj(c) && !!str(c.scientific_name),
  )
  const guide = isObj(result.guide) ? (result.guide as PlantGuide) : null
  const guideUse = str(guide?.use)
  const guideSafety = str(guide?.safety)
  if (!best) return null
  const names = list(best.common_names).filter((n): n is string => !!str(n))
  const score = typeof best.score === 'number' ? best.score : null

  return (
    <>
      <ResultSummary
        eyebrow="Best match"
        title={best.scientific_name}
        subtitle={[names.slice(0, 4).join(', '), str(best.family) ? `Family: ${best.family}` : null].filter(Boolean).join(' · ')}
        badges={score !== null ? [{ label: `${Math.round(score * 100)}% match`, tone: result.low_confidence ? 'warn' : 'good' }] : undefined}
        icon="leaf-outline"
        tone={result.low_confidence ? 'warn' : 'good'}
      />
      {guideUse || guideSafety ? (
        <Card style={{ gap: 6 }}>
          {guideUse ? <Body>{guideUse}</Body> : null}
          {guideSafety ? <Body muted>{guideSafety}</Body> : null}
        </Card>
      ) : null}
      {candidates.length > 1 ? (
        <View style={{ gap: 10 }}>
          <SectionHeading>Other matches</SectionHeading>
          <CandidateList candidates={candidates} selectedName={best.scientific_name} onSelect={() => {}} />
        </View>
      ) : null}
    </>
  )
}
