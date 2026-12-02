import { NutriScoreOut } from '@/types/api'

const GRADE_WORDS: Record<string, string> = {
  A: 'a healthier choice',
  B: 'a healthier choice',
  C: 'middle of the range',
  D: 'less healthy',
  E: 'least healthy',
}

const NAMES: Record<string, string> = {
  energy: 'energy',
  sugars: 'sugar',
  saturated_fat: 'saturated fat',
  saturates_to_lipids: 'saturated fat',
  salt: 'salt',
  non_nutritive_sweeteners: 'sweeteners',
  protein: 'protein',
  fibre: 'fibre',
  fruit_veg_legumes: 'fruit and vegetables',
}

interface Breakdown {
  component?: string
  value?: number | null
  unit?: string
  points?: number
  kind?: string
  note?: string
}

const num = (value: number): string => String(Math.round(value * 10) / 10)

function amount(item: Breakdown, per100: Record<string, number> = {}): string | null {
  if (item.component === 'energy') {
    return per100.energy_kcal != null
      ? `${num(per100.energy_kcal)} kcal`
      : item.value != null ? `${num(item.value)} ${item.unit ?? ''}`.trim() : null
  }
  return item.value == null ? null : `${num(item.value)} ${item.unit ?? ''}`.trim()
}

// Energy mostly comes from sugar and fat, so on equal points the nutrient is the clearer reason.
const byPoints = (a: Breakdown, b: Breakdown) =>
  (b.points ?? 0) - (a.points ?? 0) || Number(a.component === 'energy') - Number(b.component === 'energy')

/** Plain-language verdict from the Nutri-Score result, matching the web app. Shows only the main reason. */
export function verdict(score?: NutriScoreOut, per100: Record<string, number> = {}, basis?: string | null) {
  const grade = score?.grade?.trim().toUpperCase()
  if (!grade) return null
  const breakdown = (score?.breakdown ?? []) as Breakdown[]
  const negative = breakdown.filter((b) => b.kind === 'negative' && (b.points ?? 0) > 0).sort(byPoints)
  const positive = breakdown.filter((b) => b.kind === 'positive' && (b.points ?? 0) > 0).sort(byPoints)
  const top = (grade <= 'B' ? positive : negative)[0]
  const main = top?.component ? NAMES[top.component] ?? top.component : null
  const title = `${grade}: ${GRADE_WORDS[grade] ?? 'middle of the range'}${main && grade > 'B' ? `, mainly ${main}` : ''}`
  let reason: string | null = null
  if (top) {
    const a = amount(top, per100)
    const what = a ? `${main ?? 'this'} (${a} ${basis?.startsWith('per 100') ? basis : 'per 100 g'})` : main ?? 'this'
    reason = `${grade <= 'B' ? 'Helped by' : 'Mainly because of'} ${what}`
  }
  return { grade, title, reason }
}

export const NOVA_WORDS: Record<number, string> = {
  1: 'minimally processed',
  2: 'processed culinary ingredients',
  3: 'processed',
  4: 'ultra-processed',
}

export function novaVerdict(nova?: { nova_group?: number | null; group?: number | null } | number | null) {
  const group = typeof nova === 'object' ? nova?.nova_group ?? nova?.group : nova
  if (!group || ![1, 2, 3, 4].includes(Number(group))) return null
  const g = Number(group)
  return { group: g, title: `NOVA ${g}`, detail: NOVA_WORDS[g] }
}

export const SOURCE_TAGS: Record<string, string> = {
  read_on_device: 'read from photo',
  read_on_device_scaled_from_serving: 'scaled from serving',
  ai_from_text: 'AI read the text',
  vlm: 'read by vision model',
  vlm_scaled_from_serving: 'scaled from serving',
  scaled_from_serving: 'scaled from serving',
  fixed_by_energy_check: 'fixed to match energy',
  zero_because_no_fat: '0 because fat is 0',
}
