import Ionicons from '@expo/vector-icons/Ionicons'
import { useState, type ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { MedicineCandidate, MedicineItem } from '@/types/api'
import { statusLabel } from '@/lib/format'
import { fonts, radii, tabular } from '@/lib/theme'
import { useTheme } from '../ThemeProvider'
import { DetailSection } from '../result/ResultParts'
import { Badge, Body, Bullets, Card, KeyValue, SourceTag } from '../ui'

type Tone = 'neutral' | 'accent' | 'good' | 'warn' | 'bad'

function toneFor(item: MedicineItem): Tone {
  if (item.non_medicine) return 'warn'
  switch (item.match_status) {
    case 'matched':
      return 'good'
    case 'verify':
      return 'warn'
    case 'unmatched':
      return 'bad'
    case 'known_brand':
      return 'accent'
    default:
      return 'neutral'
  }
}

// Words that don't change which medicine it is: dosage forms and filler.
const FILLER = new Set([
  'tab', 'tabs', 'tablet', 'tablets', 'cap', 'caps', 'capsule', 'capsules', 'syp', 'syrup', 'susp', 'suspension',
  'inj', 'injection', 'drop', 'drops', 'cream', 'gel', 'ointment', 'oint', 'sachet', 'powder', 'strip', 'of',
])

/** "Tab. Dolo 650mg" and "DOLO 650 Tablet" both become "650 dolo", so duplicates can be spotted. */
export function normMedicineName(text?: string | null): string {
  const words = (text ?? '')
    .toLowerCase()
    .replace(/(\d+(?:\.\d+)?)\s*(?:mg|mcg|µg|gm|g|ml|iu)\b/g, '$1')
    .split(/[^a-z0-9.]+/)
    .map((w) => w.replace(/^\.+|\.+$/g, '').replace(/\.0+$/, ''))
    .filter((w) => w && !FILLER.has(w))
  return [...new Set(words)].sort().join(' ')
}

const EVIDENCE_LABEL: Record<string, string> = {
  'vision model': 'the AI reading the photo',
  ocr: 'the text read on your phone',
  'medicine database': 'the medicine database',
}

/** One medicine, in the order you need it: name, how to take it, what it's for, then how we checked. */
export function MedicineCard({ item, index }: { item: MedicineItem; index: number }) {
  const { theme } = useTheme()
  const [selected, setSelected] = useState<MedicineCandidate | null>(null)
  const name = item.suggested_name || item.read_as || item.name
  const whatFor = selected?.what_for || item.what_for || item.db_info?.description
  const composition = selected?.composition || item.composition || item.db_info?.composition || item.known_brand?.composition
  // One chip per medicine (repeats like "Dolo 650" / "DOLO 650 Tablet" collapse), and the one that matches
  // what is written on the paper goes first, marked, so it is never hidden behind the others.
  const titleKey = normMedicineName(name)
  const exactKey = normMedicineName(item.exact_candidate) || titleKey
  const seen = new Set<string>()
  const candidates = (item.candidates ?? [])
    .filter((candidate) => {
      const key = normMedicineName(candidate.name)
      if (!key || seen.has(key)) return false
      seen.add(key)
      return true
    })
    .map((candidate) => ({ ...candidate, exact: Boolean(candidate.exact) || normMedicineName(candidate.name) === exactKey }))
    .sort((a, b) => Number(b.exact) - Number(a.exact))
  const statusText = item.non_medicine ? 'Not a medicine' : statusLabel(item.match_status)
  const dosageText = item.dosage?.text || null
  // When the line couldn't be turned into a plain instruction, show what was read rather than "not written".
  const writtenDosage = typeof item.dosage?.written === 'string' ? item.dosage.written.trim() : ''
  const checks = item.dosage_checks ?? []
  const facts = [item.strength, item.form].filter(Boolean).join(' · ')
  const notInPhoto = item.in_ocr_text === false
  const hasDatabaseDetails = Boolean(
    item.db_info ||
      item.known_brand ||
      item.other_uses?.length ||
      item.drug_class ||
      item.common_side_effects?.length,
  )
  const foundBy = (item.evidence ?? []).map((source) => EVIDENCE_LABEL[source] ?? source)

  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: theme.raised,
            alignItems: 'center',
            justifyContent: 'center',
            marginTop: 1,
          }}
        >
          <Text style={{ fontFamily: fonts.sans, fontSize: 12, fontWeight: '600', color: theme.ink2, ...tabular }}>
            {`${index + 1}`}
          </Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Body style={{ fontSize: 18, lineHeight: 24, fontWeight: '600' }}>{name}</Body>
          {facts ? <Body muted style={{ fontSize: 14 }}>{facts}</Body> : null}
        </View>
        <Badge label={notInPhoto ? 'Not in photo' : statusText} tone={notInPhoto ? 'bad' : toneFor(item)} />
      </View>

      {item.non_medicine ? <Body muted>This looks like a personal-care product or device, not a medicine.</Body> : null}

      {!item.non_medicine ? (
        <View style={{ gap: 6 }}>
          <Label>How to take</Label>
          {dosageText ? (
            <Body>{dosageText}</Body>
          ) : writtenDosage ? (
            <Body muted>{`Read from the paper: “${writtenDosage}”`}</Body>
          ) : (
            <Body style={{ color: theme.ink3 }}>Not written, or not read</Body>
          )}
          {checks.map((check, checkIndex) => (
            <View key={checkIndex} style={{ flexDirection: 'row', gap: 6 }}>
              <Ionicons
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                name={check.level === 'warning' ? 'warning-outline' : 'information-circle-outline'}
                size={16}
                color={check.level === 'warning' ? theme.warning : theme.ink3}
                style={{ marginTop: 2 }}
              />
              <Body muted style={{ flex: 1, fontSize: 13, lineHeight: 19 }}>{check.text}</Body>
            </View>
          ))}
        </View>
      ) : null}

      {whatFor ? (
        <View style={{ gap: 4 }}>
          <Label>What it’s for</Label>
          <Body>{whatFor}</Body>
        </View>
      ) : null}

      {composition ? (
        <View style={{ gap: 4 }}>
          <Label>Contains</Label>
          <Body>{composition}</Body>
        </View>
      ) : null}

      {!item.strength && (item.strength_variants ?? 0) > 1 ? (
        <Body muted>{`Strength not read. This medicine comes in ${item.strength_variants} strengths; check the paper.`}</Body>
      ) : null}
      {item.variant_mismatch ? <Body muted>The strength written doesn’t match a known pack. Check the paper.</Body> : null}

      {candidates.length > 0 && item.match_status === 'verify' ? (
        <View style={{ gap: 6 }}>
          <Label>{`Possible matches · tap one to see what it’s for`}</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {candidates.map((candidate) => {
              const active = selected?.name === candidate.name
              return (
                <Pressable
                  key={candidate.name}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${candidate.name}${candidate.exact ? ', matches the paper' : ''}`}
                  accessibilityHint="Shows what this medicine is for"
                  hitSlop={4}
                  onPress={() => setSelected(active ? null : candidate)}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: radii.control,
                    borderWidth: 1,
                    borderColor: active ? theme.accent : theme.control,
                    backgroundColor: active ? theme.accentSoft : theme.card,
                    justifyContent: 'center',
                  }}
                >
                  <Body>{candidate.name}</Body>
                  {candidate.exact ? (
                    <Text style={{ fontFamily: fonts.sans, fontSize: 12, fontWeight: '600', color: theme.accent }}>
                      Matches the paper
                    </Text>
                  ) : null}
                </Pressable>
              )
            })}
          </View>
          {selected?.manufacturer ? <Body muted>{`Made by ${selected.manufacturer}`}</Body> : null}
        </View>
      ) : null}

      <DetailSection bare title="More details" hint="how we checked" icon="information-circle-outline">
        {item.as_written ? <Body muted>{`Written on the paper as “${item.as_written}”.`}</Body> : null}
        {item.read_as && item.suggested_name && item.suggested_name !== item.read_as ? (
          <Body muted>{`Read as “${item.read_as}”, closest database name “${item.suggested_name}”.`}</Body>
        ) : null}
        {item.alternatives?.length ? <Body muted>{`Also written as ${item.alternatives.join(', ')}.`}</Body> : null}
        {foundBy.length ? <Body muted>{`Found by ${foundBy.join(' and ')}.`}</Body> : null}
        {notInPhoto ? <Body muted>This name wasn’t found in the text read from the photo, so treat it with care.</Body> : null}
        {item.match_status === 'matched' ? (
          <Body muted>The name matches an entry in the medicine database.</Body>
        ) : item.match_status === 'verify' ? (
          <Body muted>The name is close to a database entry but not certain. Confirm with a pharmacist.</Body>
        ) : item.match_status === 'unmatched' ? (
          <Body muted>No close match in the medicine database.</Body>
        ) : null}
        {item.checks?.length ? <Body muted>{`Check on the paper: ${item.checks.join(', ')}.`}</Body> : null}
        {whatFor ? (
          <SourceTag>{`“What it’s for”: ${selected?.what_for_source || item.what_for_source || 'medicine database'}`}</SourceTag>
        ) : null}

      {hasDatabaseDetails ? (
        <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: theme.hairline, paddingTop: 10 }}>
          <Label>From the medicine database</Label>
          {item.db_info ? (
            <View style={{ gap: 4 }}>
              {item.db_info.type ? <KeyValue label="Type" value={item.db_info.type} /> : null}
              {item.db_info.manufacturer ? <KeyValue label="Manufacturer" value={item.db_info.manufacturer} /> : null}
              {item.db_info.pack_size ? <KeyValue label="Pack" value={item.db_info.pack_size} /> : null}
              {item.db_info.variant_note ? <Body muted>{item.db_info.variant_note}</Body> : null}
              {item.db_info.side_effects?.length ? (
                <View style={{ gap: 4 }}>
                  <Body muted>Possible side effects</Body>
                  <Bullets items={item.db_info.side_effects} />
                </View>
              ) : null}
              {item.db_info.interactions?.length ? (
                <View style={{ gap: 4 }}>
                  <Body muted>Interactions</Body>
                  <Bullets
                    items={item.db_info.interactions.map(
                      (interaction) => `${interaction.drug}${interaction.effect ? ` — ${interaction.effect.toLowerCase()}` : ''}`,
                    )}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
          {item.other_uses?.length ? (
            <View style={{ gap: 4 }}>
              <Body muted>Other uses listed{item.drug_class ? ` · group: ${item.drug_class}` : ''}</Body>
              <Bullets items={item.other_uses} />
            </View>
          ) : item.drug_class ? (
            <Body muted>{`Group: ${item.drug_class}`}</Body>
          ) : null}
          {!item.db_info?.side_effects?.length && item.common_side_effects?.length ? (
            <View style={{ gap: 4 }}>
              <Body muted>Common side effects</Body>
              <Bullets items={item.common_side_effects} />
            </View>
          ) : null}
          {item.known_brand ? (
            <Body muted>
              {`Known brand (no database details): ${item.known_brand.name}${item.known_brand.composition ? ` — ${item.known_brand.composition}` : ''}`}
            </Body>
          ) : null}
          <SourceTag>Medicine description data: CC BY-SA 4.0</SourceTag>
        </View>
      ) : null}
      </DetailSection>
    </Card>
  )
}

function Label({ children }: { children: ReactNode }) {
  const { theme } = useTheme()
  return (
    <Text style={{ fontFamily: fonts.sans, fontSize: 12, fontWeight: '600', color: theme.ink2, letterSpacing: 0.6, textTransform: 'uppercase' }}>
      {children}
    </Text>
  )
}
