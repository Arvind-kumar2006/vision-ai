import Ionicons from '@expo/vector-icons/Ionicons'
import type { ReactNode } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { nutritionRows } from '@/lib/nutritionRows'
import { fonts, nutriColors, nutriTextColor, radii, tabular } from '@/lib/theme'
import { novaVerdict, verdict } from '@/lib/verdict'
import { AiScore, Allergens, ProductLabelResult } from '@/types/api'
import { useTheme } from '../ThemeProvider'
import { DetailSection } from '../result/ResultParts'
import { fmtNumber, hasPrintedRows, PrintedNutritionTable, servingText } from './PrintedNutritionTable'
import { Body, Banner, Bullets, Card, KeyValue, SourceTag } from '../ui'

type Tone = 'neutral' | 'accent' | 'good' | 'warn' | 'bad'

function allergenLine(allergens?: Allergens): { text: string; tone: Tone } {
  const status = allergens?.status ?? 'unknown'
  const found = (allergens?.contains ?? []).map((hit) => hit.label)
  const may = (allergens?.may_contain ?? []).map((hit) => hit.label)
  if (status === 'found' && found.length) {
    return { text: `Contains ${found.join(', ')}${may.length ? `; may contain ${may.join(', ')}` : ''}`, tone: 'bad' }
  }
  if (may.length) return { text: `May contain ${may.join(', ')}`, tone: 'warn' }
  if (status === 'none_detected') return { text: 'No listed allergen found in the ingredients', tone: 'good' }
  return { text: 'Allergens not checked: the ingredients weren’t read', tone: 'warn' }
}

function topFlags(result: ProductLabelResult): string[] {
  const out: string[] = []
  for (const flag of result.top_3_flags ?? []) {
    if (!flag.flag) continue
    const text = `${flag.ingredient}: ${flag.flag.replaceAll('_', ' ')}`
    if (!out.includes(text)) out.push(text)
  }
  for (const sugar of result.hidden_sugars ?? []) {
    if (out.length >= 3) break
    out.push(`Added sugar: ${sugar}`)
  }
  return out.slice(0, 3)
}

/**
 * The one header for a checked label: grade, verdict, NOVA, allergens and the top flags.
 * Everything else lives in the collapsible sections below it.
 */
export function LabelHeader({
  result,
  footer,
  aiScore,
  scoring,
}: {
  result: ProductLabelResult
  footer?: ReactNode
  aiScore?: AiScore | null
  scoring?: boolean
}) {
  const { theme } = useTheme()
  const grade = result.nutriscore?.grade?.trim().toLowerCase() || null
  const v = verdict(result.nutriscore, result.nutrition_per_100 ?? {}, result.nutrition_basis)
  const nova = novaVerdict(result.nova_group ?? null)
  const allergen = allergenLine(result.allergens)
  const flags = topFlags(result)
  const perServingOnly = !Object.keys(result.nutrition_per_100 ?? {}).length
    && Object.keys(result.nutrition_per_serving ?? {}).length > 0
  const title = aiScore?.verdict || v?.title || (scoring ? 'Working out the health score…' : result.product_name || 'Label read')
  const reason = aiScore
    ? aiScore.reasons?.join(' · ') || 'AI health score from everything read on the label.'
    : v?.reason || (scoring
      ? 'Looking at the ingredients and nutrition values.'
      : perServingOnly
        ? 'Only per-serving values were printed, so no health score could be worked out.'
        : 'Not enough values were read to work out a health score.')
  const scoreTone: Tone | null = aiScore ? (aiScore.score >= 7 ? 'good' : aiScore.score >= 4 ? 'warn' : 'bad') : null
  const toneColor: Record<Tone, string> = {
    neutral: theme.ink2,
    accent: theme.accent,
    good: theme.success,
    warn: theme.warning,
    bad: theme.danger,
  }
  const novaTone: Tone = nova ? (nova.group >= 4 ? 'bad' : nova.group === 3 ? 'warn' : 'good') : 'neutral'

  return (
    <Card style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        {aiScore && scoreTone ? (
          <View
            accessibilityLabel={`Health score ${aiScore.score} out of ${aiScore.out_of}`}
            style={{
              width: 56,
              height: 56,
              borderRadius: radii.control,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: toneColor[scoreTone],
            }}
          >
            <Text style={[{ fontFamily: fonts.sans, fontSize: 24, fontWeight: '600', color: '#fff', lineHeight: 28 }, tabular]}>
              {aiScore.score}
            </Text>
            <Text style={{ fontFamily: fonts.sans, fontSize: 10, color: '#fff' }}>out of {aiScore.out_of}</Text>
          </View>
        ) : (
          <View
            accessibilityLabel={grade ? `Nutri-Score ${grade.toUpperCase()}` : 'No Nutri-Score'}
            style={{
              width: 56,
              height: 56,
              borderRadius: radii.control,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: grade && nutriColors[grade] ? nutriColors[grade] : theme.raised,
            }}
          >
            <Text
              style={{
                fontFamily: fonts.sans,
                fontSize: 26,
                fontWeight: '600',
                color: grade ? nutriTextColor[grade] || theme.ink : theme.ink3,
              }}
            >
              {grade ? grade.toUpperCase() : '–'}
            </Text>
          </View>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          {v && result.product_name ? <Body muted style={{ fontSize: 13 }}>{result.product_name}</Body> : null}
          <Text style={{ fontFamily: fonts.sans, fontSize: 18, lineHeight: 24, fontWeight: '600', color: theme.ink }}>
            {title}
          </Text>
          <Body muted>{reason}</Body>
          {aiScore && grade ? (
            <Body muted style={{ fontSize: 12 }}>{`Nutri-Score ${grade.toUpperCase()} (rules)`}</Body>
          ) : null}
        </View>
      </View>

      {aiScore && scoreTone ? (
        <View style={{ flexDirection: 'row', gap: 4 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {Array.from({ length: aiScore.out_of || 10 }, (_, i) => (
            <View
              key={i}
              style={{
                flex: 1,
                height: 5,
                borderRadius: 2,
                backgroundColor: i < aiScore.score ? toneColor[scoreTone] : theme.hairline,
              }}
            />
          ))}
        </View>
      ) : null}

      <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: theme.hairline, paddingTop: 12 }}>
        {nova ? <Fact tone={novaTone} color={toneColor[novaTone]} label={nova.title} text={nova.detail} /> : null}
        <Fact tone={allergen.tone} color={toneColor[allergen.tone]} label="Allergens" text={allergen.text} />
        {flags.length ? (
          <Fact tone="warn" color={toneColor.warn} label="Watch for" text={flags.join(' · ')} />
        ) : null}
      </View>

      {footer ? <View style={{ borderTopWidth: 1, borderTopColor: theme.hairline, paddingTop: 10 }}>{footer}</View> : null}
    </Card>
  )
}

function Fact({ label, text, color }: { label: string; text: string; color: string; tone: Tone }) {
  const { theme } = useTheme()
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, marginTop: 7 }} />
      <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color: theme.ink2 }}>
        <Text style={{ fontWeight: '600', color: theme.ink }}>{`${label}  `}</Text>
        {text}
      </Text>
    </View>
  )
}


/** Card title row: name on the left, optional quiet hint or action on the right. */
function CardTitle({ title, right }: { title: string; right?: ReactNode }) {
  const { theme } = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <Text style={{ fontFamily: fonts.sans, fontSize: 16, fontWeight: '600', color: theme.ink }}>{title}</Text>
      {typeof right === 'string' ? (
        <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: theme.ink3 }}>{right}</Text>
      ) : right ?? null}
    </View>
  )
}

/** Small grey label above a group inside a card. */
function Label({ children }: { children: ReactNode }) {
  const { theme } = useTheme()
  return (
    <Text style={{ fontFamily: fonts.sans, fontSize: 12, fontWeight: '600', color: theme.ink3, letterSpacing: 0.2 }}>
      {children}
    </Text>
  )
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      {children}
    </View>
  )
}

/** Short explanation, always visible. "Rewrite" is a small text link, not a full button. */
export function ExplanationCard({
  explanation,
  loading,
  error,
  onRetry,
  note,
  tips,
}: {
  explanation?: string
  loading: boolean
  error?: string | null
  onRetry: () => void
  note?: string | null
  tips?: string[]
}) {
  const { theme } = useTheme()
  const canRewrite = !loading && Boolean(error || explanation)
  return (
    <Card style={{ gap: 10 }}>
      <CardTitle
        title="In plain words"
        right={
          loading ? 'writing…' : canRewrite ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Rewrite the explanation"
              onPress={onRetry}
              hitSlop={12}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.6 : 1 })}
            >
              <Ionicons name="refresh" size={14} color={theme.accent} />
              <Text style={{ fontFamily: fonts.sans, fontSize: 13, fontWeight: '600', color: theme.accent }}>Rewrite</Text>
            </Pressable>
          ) : undefined
        }
      />
      {loading ? <Body muted>Writing a short explanation from the values read…</Body> : null}
      {error ? <Banner title="Explanation unavailable" message={error} tone="warn" /> : null}
      {explanation ? <Body>{explanation}</Body> : null}
      {note ? <Body muted>{note}</Body> : null}
      {!loading && !explanation && !error ? <Body muted>No explanation is available for this label.</Body> : null}
      {tips?.length ? (
        <Group label="Tips">
          <Bullets items={tips} />
        </Group>
      ) : null}
    </Card>
  )
}

/** Nutrition exactly as printed on the label, plus per 100 g (printed or worked out). Always visible. */
export function NutritionCard({ result }: { result: ProductLabelResult }) {
  const printed = hasPrintedRows(result)
  const serving = servingText(result)
  const values = result.nutrition_per_100 && Object.keys(result.nutrition_per_100).length
    ? result.nutrition_per_100
    : result.nutrition_per_serving ?? {}
  const rows = printed ? [] : nutritionRows(values)
  const flags = result.nutrition_flags ?? {}

  return (
    <Card style={{ gap: 10 }}>
      <CardTitle title="Nutrition" right={serving ? `Serving ${serving}` : undefined} />
      {printed ? (
        <PrintedNutritionTable result={result} />
      ) : rows.length === 0 ? (
        <Body muted>No nutrition values were read from this photo.</Body>
      ) : (
        <View>
          {rows.map((row) => {
            const value = values[row.key]
            const flagged = Object.keys(flags).find((key) => flags[key]?.includes(row.key))
            return (
              <View key={row.key} style={{ paddingLeft: row.child ? 14 : 0 }}>
                <KeyValue
                  label={row.name}
                  value={row.missing ? 'not read' : `${value != null ? fmtNumber(value) : '—'}${row.unit ? ` ${row.unit}` : ''}${flagged ? ' (check)' : ''}`}
                  mono={!row.missing}
                />
              </View>
            )
          })}
        </View>
      )}
      {result.photo_notes?.length ? <Bullets items={result.photo_notes} /> : null}
    </Card>
  )
}

/** The short version of the ingredients: top 3, hidden sugars and additives. The full list is in More details. */
export function IngredientsCard({ result }: { result: ProductLabelResult }) {
  const { theme } = useTheme()
  const top3 = result.top_3_ingredients ?? []
  const flags = result.top_3_flags ?? []
  const hiddenSugars = result.hidden_sugars ?? []
  const additives = result.additives ?? []
  if (!top3.length && !hiddenSugars.length && !additives.length && !result.ingredients_text) return null

  return (
    <Card style={{ gap: 12 }}>
      <CardTitle title="Ingredients" right={additives.length ? `${additives.length} additive${additives.length === 1 ? '' : 's'}` : undefined} />
      {top3.length ? (
        <Group label="Main ingredients, by weight">
          <Bullets
            items={top3.map((ing, i) => {
              const f = flags.filter((x) => x.ingredient === ing && x.flag).map((x) => (x.flag ?? '').replaceAll('_', ' '))
              return `${i + 1}. ${ing}${f.length ? ` (${f.join(', ')})` : ''}`
            })}
          />
        </Group>
      ) : null}
      {hiddenSugars.length ? (
        <Group label="Sugars under other names">
          <Body>{hiddenSugars.join(', ')}</Body>
        </Group>
      ) : null}
      {additives.length ? (
        <Group label="Additives">
          {additives.map((additive, index) => (
            <View key={`${additive.code ?? additive.name ?? index}`} style={{ flexDirection: 'row', gap: 10, alignItems: 'baseline' }}>
              <Text style={{ width: 52, fontFamily: fonts.sans, fontSize: 12, color: theme.ink3, fontVariant: ['tabular-nums'] }}>{additive.code || '—'}</Text>
              <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: theme.ink }}>
                {additive.name || 'Unknown additive'}
                {additive.classes?.length ? (
                  <Text style={{ color: theme.ink2 }}>{` · ${additive.classes.join(', ')}`}</Text>
                ) : null}
              </Text>
            </View>
          ))}
        </Group>
      ) : null}
      {!top3.length && !hiddenSugars.length && !additives.length ? (
        <Body muted>Nothing to flag. The full ingredient list is under More details.</Body>
      ) : null}
    </Card>
  )
}

function formatFact(value: unknown): string {
  if (value == null) return '—'
  if (Array.isArray(value)) return value.map(formatFact).join(', ')
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, item]) => `${key}: ${formatFact(item)}`)
      .join(' · ')
  }
  return String(value)
}

/**
 * The one collapsible section: everything you only need to double-check —
 * score breakdown, allergen triggers, full ingredient list, how it was read and the raw text.
 */
export function MoreDetails({ result }: { result: ProductLabelResult }) {
  const { theme } = useTheme()
  const score = result.nutriscore
  const grade = score?.grade?.trim().toLowerCase()
  const allergens = result.allergens
  const found = allergens?.contains ?? []
  const mayContain = allergens?.may_contain ?? []
  const aiValues = Object.values(result.field_sources ?? {}).filter((s) => s === 'ai_from_text').length
  const hasSources = Boolean(result.field_sources && Object.keys(result.field_sources).length)
  const facts = Object.entries(result.label_facts ?? {})
  const transcript = result.transcript ?? []
  const divider = { borderTopWidth: 1, borderTopColor: theme.hairline, paddingTop: 12 }

  return (
    <DetailSection title="More details" hint="score, allergens, full text" icon="information-circle-outline">
      {grade || score?.basis || score?.notes?.length ? (
        <Group label={`How the score was worked out${score?.category ? ` · ${score.category}` : ''}`}>
          {grade ? (
            <View
              accessible
              accessibilityLabel={`Nutri-Score ${grade.toUpperCase()} on a scale from A to E`}
              style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}
            >
              {['a', 'b', 'c', 'd', 'e'].map((letter) => (
                <View
                  key={letter}
                  style={{
                    flex: 1,
                    height: grade === letter ? 30 : 24,
                    borderRadius: 4,
                    borderWidth: grade === letter ? 2 : 0,
                    borderColor: theme.ink,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: nutriColors[letter],
                    opacity: grade === letter ? 1 : 0.3,
                  }}
                >
                  <Text style={{ fontFamily: fonts.sans, fontSize: 12, fontWeight: '600', color: nutriTextColor[letter] }}>
                    {letter.toUpperCase()}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {grade ? <Body muted>A is the best grade, E the worst.</Body> : null}
          {score?.points != null ? <KeyValue label="Total points" value={`${score.points}`} mono /> : null}
          {score?.n_points != null || score?.p_points != null ? (
            <KeyValue label="Points against / for" value={`${score?.n_points ?? '—'} / ${score?.p_points ?? '—'}`} mono />
          ) : null}
          {score?.basis ? <Body muted>{score.basis}</Body> : null}
          {score?.notes?.length ? <Bullets items={score.notes} tone="warn" /> : null}
          <SourceTag>Official Nutri-Score 2023 algorithm · NOVA processing groups</SourceTag>
        </Group>
      ) : null}

      <View style={divider}>
        <Group label="Allergens">
          {found.length ? (
            <Bullets items={found.map((hit) => `Contains ${hit.label}, found as “${hit.trigger}”`)} tone="bad" />
          ) : null}
          {mayContain.length ? <Bullets items={mayContain.map((hit) => `May contain ${hit.label}`)} tone="warn" /> : null}
          {!found.length && !mayContain.length ? <Body muted>{`${allergenLine(allergens).text}.`}</Body> : null}
          {allergens?.notes?.length ? <Bullets items={allergens.notes} tone="warn" /> : null}
          {allergens?.message ? <Body muted>{allergens.message}</Body> : null}
          <Body muted>If you have an allergy, always check the printed pack.</Body>
        </Group>
      </View>

      {result.ingredients_text ? (
        <View style={divider}>
          <Group label="Full ingredient list">
            <Body>{result.ingredients_text}</Body>
          </Group>
        </View>
      ) : null}

      {result.nutrition_basis || hasSources || facts.length ? (
        <View style={divider}>
          <Group label="How this was read">
            {result.nutrition_basis ? <KeyValue label="Nutrition values" value={result.nutrition_basis} /> : null}
            {hasSources ? (
              <Body muted>
                {aiValues > 0
                  ? `${aiValues} printed ${aiValues === 1 ? 'value was' : 'values were'} filled in from the label text because the photo was unclear.`
                  : 'All values came from the printed label.'}
              </Body>
            ) : null}
            {facts.map(([key, value]) => (
              <KeyValue key={key} label={key.replace(/_/g, ' ')} value={formatFact(value)} />
            ))}
          </Group>
        </View>
      ) : null}

      <View style={divider}>
        <Group label={`Text read from the photo${transcript.length ? ` · ${transcript.length} lines` : ''}`}>
          {transcript.length ? (
            <ScrollView nestedScrollEnabled style={{ maxHeight: 180 }}>
              {transcript.map((line, index) => <SourceTag key={index}>{line}</SourceTag>)}
            </ScrollView>
          ) : (
            <Body muted>No text was read.</Body>
          )}
        </Group>
      </View>
    </DetailSection>
  )
}
