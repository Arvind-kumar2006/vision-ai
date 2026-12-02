/** Plain-language verdict from the Nutri-Score result: "D: less healthy, mainly sugar" + the reason. */
const GRADE_WORDS = {
  A: 'a healthier choice',
  B: 'a healthier choice',
  C: 'middle of the range',
  D: 'less healthy',
  E: 'least healthy',
}

export const NOVA_WORDS = {
  1: 'minimally processed',
  2: 'processed culinary ingredients',
  3: 'processed',
  4: 'ultra-processed',
}

export function novaVerdict(nova) {
  const group = typeof nova === 'object' ? nova?.nova_group ?? nova?.group : nova
  if (!group) return null
  const g = Number(group)
  if (![1, 2, 3, 4].includes(g)) return null
  return { group: g, title: `NOVA ${g}`, detail: NOVA_WORDS[g] }
}
const NAMES = {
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

const num = (v) => (typeof v === 'number' ? Number(v.toFixed(1)).toString() : String(v))

function amount(b, per100) {
  if (b.component === 'energy') {
    return per100?.energy_kcal != null ? `${num(per100.energy_kcal)} kcal` : `${num(b.value)} ${b.unit}`
  }
  return b.value == null ? null : `${num(b.value)} ${b.unit}`
}

// Energy mostly comes from sugar and fat, so on equal points the nutrient is the clearer reason.
const byPoints = (a, b) => b.points - a.points || (a.component === 'energy') - (b.component === 'energy')

export function verdict(nutriscore, per100, basis) {
  const ns = nutriscore || {}
  if (!ns.grade) return null
  const breakdown = ns.breakdown ?? []
  const bad = breakdown.filter((b) => b.kind === 'negative' && b.points > 0).sort(byPoints)
  const good = breakdown.filter((b) => b.kind === 'positive' && b.points > 0).sort(byPoints)
  const top = (ns.grade <= 'B' ? good : bad)[0]
  const main = top ? NAMES[top.component] : null
  const title = `${ns.grade}: ${GRADE_WORDS[ns.grade]}${main && ns.grade > 'B' ? `, mainly ${main}` : ''}`
  let reason = null
  if (top) {
    const a = amount(top, per100)
    const what = a ? `${main} (${a} ${basis?.startsWith('per 100') ? basis : 'per 100 g'})` : main
    reason = `${ns.grade <= 'B' ? 'Helped by' : 'Mainly because of'} ${what}`
  }
  return { grade: ns.grade, title, reason }
}

// Where each value came from.
export const SOURCE_TAGS = {
  read_on_device: 'read from photo',
  read_on_device_scaled_from_serving: 'scaled from serving',
  ai_from_text: 'AI read the text',
  vlm: 'read by vision model',
  vlm_scaled_from_serving: 'scaled from serving',
  scaled_from_serving: 'scaled from serving',
  fixed_by_energy_check: 'fixed to match energy',
  zero_because_no_fat: '0 because fat is 0',
}
