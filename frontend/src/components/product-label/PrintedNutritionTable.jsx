import { AlertTriangle } from 'lucide-react'

// Schema-less: one row per line printed on the label, in label order, with the printed values,
// the value per 100 g / 100 mL (printed or worked out), and %DV when printed.
const BASIS = { per_100g: 'Per 100 g', per_100ml: 'Per 100 mL', per_serving: 'Per serving', unknown: 'As printed' }
const UNIT = { kj: 'kJ', kcal: 'kcal', mcg: 'µg', iu: 'IU' }
const CHILD_KEYS = new Set(['saturated_fat_g', 'trans_fat_g', 'sugars_g', 'added_sugars_g'])
const CHILD_NAME = /^(of which|includes|incl\.?|dont|davon|di cui|de los cuales|waarvan|saturated|trans|added sugars)\b/i
// conversion notes are shown once under the table, not as a warning on every row
const ROUTINE_FLAG = /^(converted|scaled) from per serving/i

const fmt = (v) => Number(Number(v).toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)).toString()
const unit = (u) => UNIT[u] ?? u ?? ''
// FDA 5/20 rule: 5% DV or less is low, 20% or more is high.
const dvClass = (pct) => (pct >= 20 ? 'font-semibold text-danger' : pct <= 5 ? 'text-success' : 'text-ink-2')
const show = (v) => (v ? `${v.less_than ? '< ' : ''}${fmt(v.value)} ${unit(v.unit)}`.trim() : '–')

export default function PrintedNutritionTable({ rows, serving, flags = {} }) {
  if (!rows?.length) return <p className="text-sm text-ink-2">No nutrition values were found.</p>

  const bases = [...new Set(rows.flatMap((r) => r.values.map((v) => v.basis)))]
  const printed100 = bases.some((b) => b === 'per_100g' || b === 'per_100ml')
  const worked = rows.some((r) => r.per_100 && r.per_100.how !== 'printed')
  const showWorked = !printed100 || rows.some((r) => r.per_100?.how?.startsWith('scaled') && !r.values.some((v) => v.basis.startsWith('per_100')))
  const anyDv = rows.some((r) => r.daily_value_pct != null)
  const servingText = serving?.value ? `${fmt(serving.value)} ${serving.unit || 'g'}` : null
  const head = (b) => (b === 'per_serving' && servingText ? `Per serving (${servingText})` : BASIS[b] || b)
  const th = 'border-b border-control pb-2 text-xs font-medium text-ink-2 text-right'

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Every nutrition value printed on the label, and the value per 100 g</caption>
          <thead>
            <tr>
              <th scope="col" className={`${th} text-left`}>Nutrient</th>
              {bases.map((b) => (
                <th key={b} scope="col" className={`${th} pl-3`}>{head(b)}</th>
              ))}
              {showWorked && <th scope="col" className={`${th} pl-3`}>Per 100 g</th>}
              {anyDv && <th scope="col" className={`${th} pl-3`}>% DV</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const child = CHILD_KEYS.has(r.key) || CHILD_NAME.test(r.name)
              const rowFlags = (flags[r.key] || []).filter((f) => !ROUTINE_FLAG.test(f))
              const extra = r.per_100 && !['printed', 'assumed per 100'].includes(r.per_100.how) && !r.per_100.how.startsWith('scaled')
              return (
                <tr key={`${r.name}-${i}`}>
                  <th scope="row" className={`border-b border-hairline py-2.5 pr-3 text-left ${child ? 'pl-5 font-normal text-ink-2' : 'font-medium'}`}>
                    {r.name}
                    {rowFlags.length > 0 && (
                      <span title={rowFlags.join('; ')} className="ml-1 inline-flex align-[-2px] text-warning">
                        <AlertTriangle className="size-3.5" strokeWidth={2} aria-hidden="true" />
                        <span className="sr-only">{rowFlags.join('; ')}</span>
                      </span>
                    )}
                  </th>
                  {bases.map((b) => (
                    <td key={b} className="border-b border-hairline py-2.5 pl-3 text-right whitespace-nowrap tabular-nums">
                      {show(r.values.find((v) => v.basis === b))}
                    </td>
                  ))}
                  {showWorked && (
                    <td className="border-b border-hairline py-2.5 pl-3 text-right whitespace-nowrap tabular-nums" title={r.per_100?.how}>
                      {r.per_100 ? show(r.per_100) : '–'}
                      {extra && <span className="ml-1 text-xs text-ink-2">({r.per_100.how})</span>}
                    </td>
                  )}
                  {anyDv && (
                    <td className={`border-b border-hairline py-2.5 pl-3 text-right tabular-nums ${r.daily_value_pct != null ? dvClass(r.daily_value_pct) : ''}`}>
                      {r.daily_value_pct != null ? `${fmt(r.daily_value_pct)}%` : ''}
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {anyDv && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
          <span><span className="text-success">●</span> 5% DV or less is low</span>
          <span><span className="text-danger">●</span> 20% DV or more is high</span>
        </p>
      )}
      {worked && servingText && showWorked && (
        <p className="text-xs text-ink-2">
          Per 100 g is worked out from the printed per-serving value and the {servingText} serving size. The health score uses these per-100 g values.
        </p>
      )}
      {rows.some((r) => r.per_100?.how === 'assumed per 100') && (
        <p className="text-xs text-ink-2">The column header wasn’t read, so the values are assumed to be per 100 g. Check the label.</p>
      )}
    </div>
  )
}
