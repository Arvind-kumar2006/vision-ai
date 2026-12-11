import { useState } from 'react'
import { View } from 'react-native'
import { analyzePrescription } from '@/api/client'
import { SafetyBanner } from '@/components/FeatureUI'
import { PhotoField } from '@/components/PhotoPicker'
import { SpeakButton } from '@/components/SpeakButton'
import { MedicineCard } from '@/components/prescription/MedicineCard'
import { DetailSection, LoadingResult, ResultError, ResultSummary } from '@/components/result/ResultParts'
import {
  ActionButton,
  Body,
  Banner,
  Bullets,
  Card,
  Eyebrow,
  Screen,
  SourceTag,
} from '@/components/ui'
import { addHistory } from '@/lib/history'
import { Photo, photoFromParams } from '@/lib/photos'
import { prescriptionKeep, prescriptionSpeech } from '@/lib/spokenText'
import { useLocalSearchParams } from 'expo-router'
import { MedicineItem, PrescriptionResult } from '@/types/api'

const NEEDS_CHECK = (item: MedicineItem) =>
  item.match_status === 'verify' || item.match_status === 'unmatched' || item.in_ocr_text === false

const RX_STEPS = [
  'Straightening the photo',
  'Reading the medicine lines',
  'Checking names against the medicine database',
  'Writing short descriptions',
]

export default function PrescriptionScreen() {
  const params = useLocalSearchParams<{ photo?: string; uri?: string; width?: string; height?: string }>()
  const [photo, setPhoto] = useState<Photo | null>(() => photoFromParams(params))
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<PrescriptionResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function read() {
    if (!photo) return
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const res = await analyzePrescription(photo)
      setResult(res)
      if (res.status === 'ok') {
        const meds = res.medicines ?? []
        const found = meds.filter((item) => !NEEDS_CHECK(item)).length
        addHistory({
          feature: 'prescription',
          title: `${found} of ${meds.length} medicines identified`,
          subtitle: meds.slice(0, 3).map((item) => item.name).filter(Boolean).join(', ') || undefined,
          photoUri: photo.uri,
          // Raw text lines and timings are left out: the medicine list is what the user comes back for.
          result: { ...res, ocr_lines: undefined, timings: undefined },
          searchText: meds
            .flatMap((item) => [item.name, item.composition, item.what_for, item.db_info?.composition])
            .filter(Boolean)
            .join(' '),
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The prescription couldn’t be read. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  function clearPhoto() {
    setPhoto(null)
    setResult(null)
    setError(null)
  }

  const medicines = result?.medicines ?? []
  const needsCheck = medicines.filter(NEEDS_CHECK)
  const identified = medicines.filter((item) => !NEEDS_CHECK(item))
  const toCheck = needsCheck.length
  const unreadable = result?.status === 'unreadable'
  const aiBusy = result?.status === 'ai_busy'
  const noMedicines = result?.status === 'no_medicines'

  const title = medicines.length
    ? `${identified.length} of ${medicines.length} identified`
    : noMedicines
      ? 'No medicines found'
      : 'Nothing to show yet'
  const alerts = result?.allergy_alerts ?? []
  const conflicts = alerts.filter((alert) => alert.level === 'conflict')
  const diagnoses = (result?.diagnoses ?? []).filter((diagnosis) => !diagnosis.removed)
  const allergyItems = (result?.allergies?.items ?? []).filter((allergy) => !allergy.removed)
  const allergyStatus = result?.allergies?.status
  const reviewed = result?.review_status === 'reviewed'

  const subtitle = medicines.length
    ? toCheck
      ? `Check ${toCheck} ${toCheck === 1 ? 'name' : 'names'} against the paper before you rely on ${toCheck === 1 ? 'it' : 'them'}.`
      : 'Every name matches the medicine database.'
    : result?.message || null

  return (
    <Screen
      title="Prescription"
      subtitle="Photograph a prescription to see each medicine, its dose and what it’s for."
    >
      {!result && !loading ? <SafetyBanner /> : null}

      <Card>
        <PhotoField
          photo={photo}
          onPick={(picked) => { setPhoto(picked); setResult(null); setError(null) }}
          onClear={clearPhoto}
          disabled={loading}
          fillCamera
          emptyTitle="Prescription photo"
        />

        {photo ? (
          <ActionButton
            label={loading ? 'Reading…' : 'Read prescription'}
            onPress={read}
            disabled={!photo}
            loading={loading}
          />
        ) : null}

      </Card>

      {loading ? <LoadingResult steps={RX_STEPS} title="Reading the prescription…" /> : null}
      {error ? <ResultError message={error} onRetry={read} /> : null}

      {result ? (
        <>
          {alerts.length ? (
            <Banner
              title={conflicts.length ? 'Allergy warning' : 'Allergy caution'}
              message={alerts.map((alert) => alert.text).join('\n')}
              tone={conflicts.length ? 'bad' : 'warn'}
            />
          ) : null}

          <ResultSummary
            eyebrow="Prescription"
            title={title}
            subtitle={subtitle}
            badges={[
              reviewed ? { label: 'Reviewed', tone: 'good' } : { label: 'Not yet reviewed', tone: 'neutral' },
              ...(diagnoses.length ? [{ label: `${diagnoses.length} ${diagnoses.length === 1 ? 'diagnosis' : 'diagnoses'}` }] : []),
              ...(allergyItems.length ? [{ label: `${allergyItems.length} ${allergyItems.length === 1 ? 'allergy' : 'allergies'}`, tone: 'warn' as const }] : []),
            ]}
            icon="document-text-outline"
            tone={conflicts.length ? 'bad' : toCheck > 0 ? 'warn' : 'good'}
            footer={
              <View style={{ gap: 10 }}>
                {unreadable ? null : <SpeakButton
                    text={(lang) => prescriptionSpeech(result, NEEDS_CHECK, lang)}
                    translate={{ keep: prescriptionKeep(result) }}
                  />}
                <Banner
                  tone="warn"
                  title="A reading aid, not medical advice."
                  message="Handwriting is often misread, so confirm every medicine and dose with your doctor or pharmacist."
                />
              </View>
            }
          />

          {unreadable ? (
            <Banner
              title="This photo couldn’t be read"
              message={result.message || 'A flat, well-lit photo of the whole page works best.'}
              tone="warn"
            />
          ) : null}

          {aiBusy ? (
            <Banner
              title="The AI service was busy"
              message="Fewer details were filled in. Names were still checked against the medicine database."
              tone="warn"
            />
          ) : null}

          {needsCheck.length > 0 ? (
            <View style={{ gap: 10 }}>
              <Eyebrow right={`${needsCheck.length} ${needsCheck.length === 1 ? 'medicine' : 'medicines'}`}>Check these first</Eyebrow>
              {needsCheck.map((item, index) => (
                <MedicineCard key={`check-${item.name}-${index}`} item={item} index={index} />
              ))}
            </View>
          ) : null}

          {identified.length > 0 ? (
            <View style={{ gap: 10 }}>
              <Eyebrow right={`${identified.length} ${identified.length === 1 ? 'medicine' : 'medicines'}`}>Identified</Eyebrow>
              {identified.map((item, index) => (
                <MedicineCard key={`ok-${item.name}-${index}`} item={item} index={needsCheck.length + index} />
              ))}
            </View>
          ) : null}

          {diagnoses.length || allergyStatus ? (
            <Card style={{ gap: 12 }}>
              {diagnoses.length ? (
                <View style={{ gap: 6 }}>
                  <Body muted style={{ fontSize: 13 }}>Diagnosis</Body>
                  {diagnoses.map((diagnosis, index) => (
                    <View key={index} style={{ gap: 2 }}>
                      <Body>{diagnosis.text}</Body>
                      {diagnosis.icd10?.code ? (
                        <SourceTag>{`ICD-10 ${diagnosis.icd10.code}${diagnosis.icd10.description ? ` · ${diagnosis.icd10.description}` : ''}`}</SourceTag>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}
              <View style={{ gap: 6 }}>
                <Body muted style={{ fontSize: 13 }}>Allergies</Body>
                {allergyItems.length ? (
                  <Bullets items={allergyItems.map((allergy) => allergy.substance)} tone="warn" />
                ) : allergyStatus === 'none_known' ? (
                  <Body>No known drug allergy (written on the prescription)</Body>
                ) : (
                  <Body>None written on the prescription</Body>
                )}
              </View>
            </Card>
          ) : null}

          <DetailSection title="More details" hint="notes, full text" icon="information-circle-outline">
            {result.already_taking?.length ? (
              <View style={{ gap: 6 }}>
                <Body muted>{`Already taking · not part of this prescription`}</Body>
                <Bullets items={result.already_taking} />
              </View>
            ) : null}
            {result.review_notes?.length ? (
              <View style={{ gap: 6 }}>
                <Body muted>Review notes</Body>
                <Bullets items={result.review_notes} tone="warn" />
              </View>
            ) : null}
            <View style={{ gap: 6 }}>
              <Body muted>{`Text read from the photo${result.ocr_lines?.length ? ` · ${result.ocr_lines.length} lines` : ''}`}</Body>
              {result.ocr_lines?.length ? (
                <View style={{ gap: 3 }}>
                  {result.ocr_lines.map((line, index) => (
                    <SourceTag key={index}>
                      {line.text}{line.sent_to_ai ? '' : ' · kept private'}
                    </SourceTag>
                  ))}
                </View>
              ) : (
                <Body muted>No text was read.</Body>
              )}
              {result.ocr_engine ? <SourceTag>{result.ocr_engine}</SourceTag> : null}
            </View>
          </DetailSection>
        </>
      ) : null}
    </Screen>
  )
}
