import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, View } from 'react-native'
import { fonts } from '@/lib/theme'
import type { NutritionRow, NutritionValue, ProductLabelResult } from '@/types/api'
import { useTheme } from '../ThemeProvider'

// One row per line printed on the label, in label order: the printed values first,
// then per 100 g (printed or worked out from the serving size), then %DV when printed.
const BASIS: Record<string, string> = {
  per_100g: 'Per 100 g',
  per_100ml: 'Per 100 mL',
  per_serving: 'Per serving',
  unknown: 'As printed',
}
const UNIT: Record<string, string> = { kj: 'kJ', kcal: 'kcal', mcg: 'µg', iu: 'IU' }
const CHILD_KEYS = new Set(['saturated_fat_g', 'trans_fat_g', 'sugars_g', 'added_sugars_g'])
const CHILD_NAME = /^(of which|includes|incl\.?|saturated|trans|added sugars)\b/i
// conversion notes are explained once under the table, not as a warning on every row
const ROUTINE_FLAG = /^(converted|scaled) from per serving/i

/** Sensible rounding: 263.158 → 263, 78.947 → 78.9, 2.632 → 2.6, 0.456 → 0.46 */
export function fmtNumber(v: number): string {
  return Number(v.toFixed(v >= 100 ? 0 : v >= 1 ? 1 : 2)).toString()
}
const unit = (u?: string | null) => (u ? (UNIT[u] ?? u) : '')
const show = (v?: { value: number; unit?: string | null; less_than?: boolean } | null) =>
  v ? `${v.less_than ? '< ' : ''}${fmtNumber(v.value)} ${unit(v.unit)}`.trim() : '–'

export function hasPrintedRows(result: ProductLabelResult): boolean {
  return Boolean(result.nutrition_rows?.length)
}

export function servingText(result: ProductLabelResult): string | null {
  const s = result.serving_size
  return s?.value ? `${fmtNumber(s.value)} ${s.unit || 'g'}` : null
}

export function PrintedNutritionTable({ result }: { result: ProductLabelResult }) {
  const { theme } = useTheme()
  const rows: NutritionRow[] = result.nutrition_rows ?? []
  const flags = result.nutrition_flags ?? {}
  const serving = servingText(result)

  const bases = [...new Set(rows.flatMap((r) => r.values.map((v) => v.basis)))]
  const printed100 = bases.some((b) => b === 'per_100g' || b === 'per_100ml')
  const worked = rows.some((r) => r.per_100 && r.per_100.how !== 'printed')
  const showWorked =
    !printed100 ||
    rows.some((r) => r.per_100?.how?.startsWith('scaled') && !r.values.some((v) => v.basis.startsWith('per_100')))
  const anyDv = rows.some((r) => r.daily_value_pct != null)
  const head = (b: string) => (b === 'per_serving' && serving ? `Per serving\n(${serving})` : BASIS[b] || b)

  const cell = { fontFamily: fonts.sans, fontSize: 14, color: theme.ink, textAlign: 'right' as const, fontVariant: ['tabular-nums' as const] }
  const headCell = { fontFamily: fonts.sans, fontSize: 12, fontWeight: '400' as const, color: theme.ink2, textAlign: 'right' as const }
  const numCol = { width: 78, paddingLeft: 6 }
  const dvCol = { width: 44, paddingLeft: 6 }

  return (
    <View style={{ gap: 8 }}>
      <View accessibilityLabel="Every nutrition value printed on the label, and the value per 100 g">
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', paddingBottom: 8, borderBottomWidth: 1, borderColor: theme.hairline }}>
          <Text style={[headCell, { flex: 1, textAlign: 'left' }]}>Nutrient</Text>
          {bases.map((b) => (
            <Text key={b} style={[headCell, numCol]}>{head(b)}</Text>
          ))}
          {showWorked ? <Text style={[headCell, numCol]}>Per 100 g</Text> : null}
          {anyDv ? <Text style={[headCell, dvCol]}>% DV</Text> : null}
        </View>
        {rows.map((r, i) => {
          const child = (r.key && CHILD_KEYS.has(r.key)) || CHILD_NAME.test(r.name)
          const rowFlags = (r.key ? flags[r.key] ?? [] : []).filter((f) => !ROUTINE_FLAG.test(f))
          return (
            <View
              key={`${r.name}-${i}`}
              style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderColor: theme.hairline }}
            >
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: child ? 14 : 0 }}>
                <Text
                  style={{
                    fontFamily: fonts.sans,
                    fontSize: 14,
                    fontWeight: '400',
                    color: child ? theme.ink2 : theme.ink,
                    flexShrink: 1,
                  }}
                >
                  {r.name}
                </Text>
                {rowFlags.length ? (
                  <Ionicons name="warning-outline" size={14} color={theme.warning} accessibilityLabel={rowFlags.join('; ')} />
                ) : null}
              </View>
              {bases.map((b) => (
                <Text key={b} style={[cell, numCol]}>{show(r.values.find((v: NutritionValue) => v.basis === b))}</Text>
              ))}
              {showWorked ? <Text style={[cell, numCol, { color: theme.ink2 }]}>{show(r.per_100)}</Text> : null}
              {anyDv ? (
                <Text style={[cell, dvCol, { color: theme.ink2 }]}>
                  {r.daily_value_pct != null ? `${fmtNumber(r.daily_value_pct)}%` : ''}
                </Text>
              ) : null}
            </View>
          )
        })}
      </View>
      {worked && serving && showWorked ? (
        <Text style={{ fontFamily: fonts.sans, fontSize: 12, lineHeight: 17, color: theme.ink2 }}>
          {`The label lists values per serving (${serving}). Per 100 g is worked out from those so products can be compared; the health score uses the per-100 g values.`}
        </Text>
      ) : null}
      {rows.some((r) => r.per_100?.how === 'assumed per 100') ? (
        <Text style={{ fontFamily: fonts.sans, fontSize: 12, lineHeight: 17, color: theme.ink2 }}>
          The column header wasn’t read, so the values are assumed to be per 100 g. Check the label.
        </Text>
      ) : null}
    </View>
  )
}
