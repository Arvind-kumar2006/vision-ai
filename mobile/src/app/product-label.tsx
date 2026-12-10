import Ionicons from '@expo/vector-icons/Ionicons'
import { useEffect, useRef, useState } from 'react'
import { Text, TextInput, View } from 'react-native'
import { getProductExplanation, interpretProductLabel } from '@/api/client'
import { JarIllustration, MiniNutritionLabel } from '@/components/Decorations'
import { HowItWorks, SafetyBanner } from '@/components/FeatureUI'
import { PhotoField } from '@/components/PhotoPicker'
import { SpeakButton } from '@/components/SpeakButton'
import {
  ExplanationCard,
  IngredientsCard,
  LabelHeader,
  MoreDetails,
  NutritionCard,
} from '@/components/product-label/Result'
import { LoadingResult, ResultError } from '@/components/result/ResultParts'
import { ActionButton, Banner, Card, Screen } from '@/components/ui'
import { useTheme } from '@/components/ThemeProvider'
import { fonts } from '@/lib/theme'
import { addHistory, updateHistoryResult } from '@/lib/history'
import { Photo, photoFromParams } from '@/lib/photos'
import { productLabelSpeech } from '@/lib/spokenText'
import { useLocalSearchParams } from 'expo-router'
import { AiScore, ProductLabelResult } from '@/types/api'

const LABEL_STEPS = [
  'Straightening the photo',
  'Reading the nutrition table and ingredients',
  'Checking allergens and the health score',
  'Writing a short explanation',
]

export default function ProductLabelScreen() {
  const { theme } = useTheme()
  const params = useLocalSearchParams<{ photo?: string; uri?: string; width?: string; height?: string }>()
  const [photo, setPhoto] = useState<Photo | null>(() => photoFromParams(params))
  const [productName, setProductName] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<ProductLabelResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [manualExplanation, setManualExplanation] = useState(false)
  const historyId = useRef<string | null>(null)
  const [fetched, setFetched] = useState<{
    key: string | null
    explanation?: string
    note?: string | null
    aiScore?: AiScore | null
    error?: string
  }>({ key: null })

  const ok = result?.status === 'ok'
  const sessionId = ok ? result?.session_id ?? null : null
  const inlineExplanation = ok && !manualExplanation ? result?.explanation ?? null : null
  const explanationKey = `${sessionId ?? ''}#${attempt}`
  const explanationFresh = fetched.key === explanationKey
  const explanationLoading = ok && !inlineExplanation && !explanationFresh
  const explanation = inlineExplanation ?? (explanationFresh ? fetched.explanation ?? null : null)
  const explanationError = !inlineExplanation && explanationFresh ? fetched.error ?? null : null
  const explanationNote = inlineExplanation
    ? result?.explanation_note ?? null
    : explanationFresh ? fetched.note ?? null : null
  const aiScore = inlineExplanation
    ? result?.ai_score ?? null
    : explanationFresh ? fetched.aiScore ?? null : null

  useEffect(() => {
    if (!ok || !sessionId || inlineExplanation) return
    let alive = true
    getProductExplanation(sessionId)
      .then((data) => {
        if (!alive) return
        setFetched({ key: explanationKey, explanation: data.explanation, note: data.note ?? null, aiScore: data.ai_score ?? null })
        // The explanation arrives after the scan was saved, so add it to the saved copy too.
        if (historyId.current && result) {
          updateHistoryResult(historyId.current, {
            ...result,
            explanation: data.explanation,
            explanation_note: data.note ?? null,
            ai_score: data.ai_score ?? null,
          })
        }
      })
      .catch((err) => {
        if (alive) setFetched({ key: explanationKey, error: err instanceof Error ? err.message : 'Please try again.' })
      })
    return () => { alive = false }
  }, [ok, sessionId, inlineExplanation, explanationKey, result])

  async function check() {
    if (!photo) return
    setLoading(true)
    setError(null)
    setResult(null)
    setManualExplanation(false)
    historyId.current = null
    try {
      const res = await interpretProductLabel(photo, productName)
      setResult(res)
      if (res.status === 'ok') {
        historyId.current = addHistory({
          feature: 'product-label',
          title: res.product_name || 'Food label',
          photoUri: photo.uri,
          result: res,
          searchText: [
            res.ingredients_text,
            ...(res.allergens?.contains ?? []).map((hit) => hit.label),
            ...(res.allergens?.may_contain ?? []).map((hit) => hit.label),
          ]
            .filter((v) => typeof v === 'string')
            .join(' '),
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The label couldn’t be read. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  function refreshExplanation() {
    setManualExplanation(true)
    setAttempt((current) => current + 1)
  }

  const unreadable = result && !ok ? result.message || 'No text was found on this photo.' : null
  const fibreNote = ok ? result.nutriscore?.notes?.find((n) => n.startsWith('Fibre not available')) : null
  const readNotes = ok
    ? [
        ...(fibreNote ? ['Fibre isn’t printed, so it was counted as 0. The real score may be slightly better.'] : []),
        ...(result.sanity_notes ?? []),
      ]
    : []

  return (
    <Screen
      title="Product Label"
      subtitle="Photograph a food pack to see its health score, allergens and what’s inside."
    >
      {!ok && !loading ? (
        <>
          <View
            style={{
              backgroundColor: theme.raised,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: theme.hairline,
              padding: 14,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <Ionicons name="bulb-outline" size={20} color={theme.ink3} />
            <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 13, color: theme.ink2, lineHeight: 19 }}>
              Best results: the nutrition table and ingredient list, flat and in focus.
            </Text>
            <MiniNutritionLabel />
          </View>
          <HowItWorks
            steps={[
              { number: 1, icon: 'camera-outline', title: 'Photograph the label' },
              { number: 2, icon: 'scan-outline', title: 'We read the values and ingredients' },
              { number: 3, icon: 'document-text-outline', title: 'See the score, allergens and flags' },
            ]}
          />
          <SafetyBanner />
        </>
      ) : null}

      <Card>
        <PhotoField
          photo={photo}
          onPick={(picked) => { setPhoto(picked); setResult(null); setError(null) }}
          onClear={() => { setPhoto(null); setResult(null); setError(null) }}
          disabled={loading}
          fillCamera
          emptyIllustration={<JarIllustration />}
          emptyTitle="Add a label photo"
          emptySubtitle="Nutrition table, ingredients, or both"
        />

        {photo ? (
          <View style={{ gap: 8 }}>
            <Text style={{ fontFamily: fonts.sans, fontSize: 13, fontWeight: '600', color: theme.ink }}>
              Product name <Text style={{ fontWeight: '400', color: theme.ink2 }}>(optional)</Text>
            </Text>
            <TextInput
              value={productName}
              onChangeText={(text) => { setProductName(text); if (ok) setResult(null) }}
              maxLength={100}
              editable={!loading}
              placeholder="For example, Maggi 2-Minute Noodles"
              placeholderTextColor={theme.ink3}
              accessibilityLabel="Product name"
              style={{
                minHeight: 46,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: theme.control,
                backgroundColor: theme.card,
                paddingHorizontal: 14,
                fontFamily: fonts.sans,
                fontSize: 14,
                color: theme.ink,
              }}
            />
          </View>
        ) : null}

        {photo ? (
          <ActionButton
            label={loading ? 'Reading label…' : 'Check this label'}
            onPress={check}
            icon="barcode-outline"
            rightIcon="arrow-forward"
            disabled={!photo}
            loading={loading}
          />
        ) : null}

      </Card>

      {loading ? <LoadingResult steps={LABEL_STEPS} title="Reading the label…" /> : null}
      {error ? <ResultError message={error} onRetry={check} /> : null}
      {unreadable ? <Banner title="This photo couldn’t be read" message={unreadable} tone="warn" /> : null}

      {ok ? (
        <>
          <LabelHeader
            result={result}
            aiScore={aiScore}
            scoring={explanationLoading}
            footer={<SpeakButton text={(lang) => productLabelSpeech(result, aiScore, explanation, lang)} />}
          />

          {readNotes.length ? (
            <Banner title="Check these values on the pack" message={readNotes.join(' ')} tone="warn" />
          ) : null}

          <ExplanationCard
            explanation={explanation ?? undefined}
            loading={explanationLoading}
            error={explanationError}
            onRetry={refreshExplanation}
            note={explanationNote}
            tips={result.tips}
          />
          <NutritionCard result={result} />
          <IngredientsCard result={result} />
          <MoreDetails result={result} />
        </>
      ) : null}
    </Screen>
  )
}
