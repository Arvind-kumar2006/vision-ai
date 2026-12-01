export interface NutritionRow {
  key: string
  name: string
  unit: string
  child: boolean
  missing: boolean
}

const GROUPS: { key: string; name: string; unit: string; children?: [string, string, string][] }[] = [
  { key: 'energy_kcal', name: 'Energy', unit: 'kcal' },
  { key: 'energy_kj', name: 'Energy', unit: 'kJ' },
  {
    key: 'fat_g',
    name: 'Fat',
    unit: 'g',
    children: [
      ['saturated_fat_g', 'of which saturated', 'g'],
      ['trans_fat_g', 'of which trans', 'g'],
    ],
  },
  {
    key: 'carbohydrate_g',
    name: 'Carbohydrate',
    unit: 'g',
    children: [
      ['sugars_g', 'of which sugars', 'g'],
      ['added_sugars_g', 'of which added sugars', 'g'],
    ],
  },
  { key: 'fibre_g', name: 'Fibre', unit: 'g' },
  { key: 'protein_g', name: 'Protein', unit: 'g' },
  { key: 'salt_g', name: 'Salt', unit: 'g' },
  { key: 'sodium_mg', name: 'Sodium', unit: 'mg' },
  { key: 'cholesterol_mg', name: 'Cholesterol', unit: 'mg' },
]

const has = (values: Record<string, number>, key: string): boolean =>
  values[key] !== undefined && values[key] !== null

/** Display order from the web app; sub-rows stay under their own parent. */
export function nutritionRows(values: Record<string, number> = {}): NutritionRow[] {
  const rows: NutritionRow[] = []
  const known = new Set<string>()

  for (const group of GROUPS) {
    known.add(group.key)
    const children = (group.children ?? []).filter(([key]) => {
      known.add(key)
      return has(values, key)
    })
    if (has(values, group.key) || children.length) {
      rows.push({ key: group.key, name: group.name, unit: group.unit, child: false, missing: !has(values, group.key) })
      for (const [key, name, unit] of children) rows.push({ key, name, unit, child: true, missing: false })
    }
  }

  for (const key of Object.keys(values)) {
    if (known.has(key) || !has(values, key)) continue
    rows.push({
      key,
      name: key.replace(/_(g|mg|kcal|kj)$/, '').replace(/_/g, ' '),
      unit: key.split('_').pop() ?? '',
      child: false,
      missing: false,
    })
  }
  return rows
}
