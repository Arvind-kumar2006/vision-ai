import { AlertTriangle, CheckCircle2, Download, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { reviewPrescription } from '../../api/client'
import { Banner, Button, Source, Spinner } from '../ui'

/** Allergy clashes found by the cross-check, shown above everything else. */
export function AllergyAlerts({ alerts = [] }) {
  if (!alerts.length) return null
  const conflicts = alerts.filter((a) => a.level === 'conflict')
  return (
    <Banner kind={conflicts.length ? 'error' : 'warning'} role="alert" title={conflicts.length ? 'Allergy warning' : 'Allergy caution'}>
      <ul className="list-disc space-y-1 pl-5">
        {alerts.map((a) => (
          <li key={`${a.medicine}-${a.allergy}`}>{a.text}</li>
        ))}
      </ul>
    </Banner>
  )
}

/** "How to take it": the normalized dose in plain words, plus the dosage checks. */
export function HowToTake({ med }) {
  const d = med.dosage || {}
  const checks = med.dosage_checks || []
  return (
    <div className="space-y-1">
      <p>{d.text || <span className="text-ink-2">Not written / not read</span>}</p>
      {checks.map((c) => (
        <p key={c.text} className={`flex gap-1 text-xs ${c.level === 'warning' ? 'text-warning' : 'text-ink-2'}`}>
          {c.level === 'warning' && <AlertTriangle className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />}
          {c.text}
        </p>
      ))}
    </div>
  )
}

/** Codes and evidence for the Details row. */
export function MedicineCodes({ med }) {
  const rx = med.rxnorm || {}
  const codes = rx.clinical_drug ? [rx.clinical_drug] : (rx.ingredients || []).filter((i) => i.rxcui).map((i) => ({ rxcui: i.rxcui, name: i.rxnorm_name }))
  return (
    <div className="space-y-2 text-sm">
      {med.evidence?.length > 0 && (
        <p className="flex flex-wrap items-center gap-1">
          <span className="text-ink-2">Found by</span>
          {med.evidence.map((e) => (
            <Source key={e}>{e}</Source>
          ))}
        </p>
      )}
      {codes.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-ink-2">RxNorm</span>
          {codes.map((c) => (
            <span key={c.rxcui}>
              <span className="tabular-nums">{c.rxcui}</span> <span className="text-ink-2">{c.name}</span>
            </span>
          ))}
        </p>
      )}
    </div>
  )
}

/** Diagnoses (ICD-10-CM) and allergies written on the prescription. */
export function ClinicalSummary({ diagnoses = [], allergies = {} }) {
  const shownDx = diagnoses.filter((d) => !d.removed)
  const items = (allergies.items || []).filter((a) => !a.removed)
  const allergyText = items.length
    ? items.map((a) => a.substance).join(', ')
    : allergies.status === 'none_known'
      ? 'No known drug allergy (written on the prescription)'
      : 'None written on the prescription'
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[max-content_1fr]">
      <dt className="text-ink-2">Diagnosis</dt>
      <dd>
        {shownDx.length ? (
          <ul className="space-y-1">
            {shownDx.map((d) => (
              <li key={d.text}>
                <span className="font-medium">{d.text}</span>
                {d.icd10 ? (
                  <span className="text-ink-2">
                    {' '}
                    · ICD-10 <span className="tabular-nums">{d.icd10.code}</span> {d.icd10.description}
                  </span>
                ) : (
                  <span className="text-ink-2"> · no ICD-10 code found</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-ink-2">None written, or not read</span>
        )}
      </dd>
      <dt className="text-ink-2">Allergies</dt>
      <dd className={items.length ? 'font-medium' : 'text-ink-2'}>{allergyText}</dd>
    </dl>
  )
}

export function downloadFhir(result) {
  const blob = new Blob([JSON.stringify(result.fhir, null, 2)], { type: 'application/fhir+json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `prescription-${result.id}${result.review_status === 'reviewed' ? '-reviewed' : '-draft'}.fhir.json`
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * Human-in-the-loop review: keep or remove each medicine, pick the right one where several are offered (the
 * picks from the table), correct how to take it, drop a wrong diagnosis, add an allergy. Confirming makes the
 * FHIR Bundle "reviewed".
 */
export function ReviewPanel({ result, picks, onReviewed }) {
  const meds = result.medicines ?? []
  const [removed, setRemoved] = useState({})
  const [dosage, setDosage] = useState({})
  const [dxRemoved, setDxRemoved] = useState({})
  const [allergy, setAllergy] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const reviewed = result.review_status === 'reviewed'

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      const edits = {
        medicines: meds.map((m, i) => ({
          index: i,
          ...(removed[i] ? { remove: true } : {}),
          ...(picks[i] ? { name: picks[i] } : {}),
          ...(dosage[i] !== undefined && dosage[i] !== (m.dosage?.written || '') ? { dosage: dosage[i] } : {}),
        })),
        diagnoses: Object.keys(dxRemoved).filter((k) => dxRemoved[k]).map((k) => ({ index: Number(k), remove: true })),
        allergy_add: allergy.split(',').map((s) => s.trim()).filter(Boolean),
      }
      onReviewed(await reviewPrescription(result.id, edits))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (reviewed) {
    return (
      <div className="space-y-3">
        <p className="flex items-center gap-2 text-sm text-success">
          <CheckCircle2 className="size-4" strokeWidth={2} aria-hidden="true" />
          Checked by you{result.reviewed_at ? ` at ${new Date(result.reviewed_at).toLocaleTimeString()}` : ''}. The FHIR record is marked reviewed.
        </p>
        <Button variant="secondary" onClick={() => downloadFhir(result)}>
          <Download className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Download FHIR JSON
        </Button>
      </div>
    )
  }

  const input = 'min-h-9 w-full rounded-control border border-control bg-card px-2 text-sm'
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-2">
        Compare each row with the paper prescription. Pick the right medicine in the table where several are offered,
        correct how to take it, and remove anything that isn’t on the prescription.
      </p>
      <ol className="space-y-3">
        {meds.map((m, i) => (
          <li key={`${m.read_as}-${i}`} className={`rounded-control border border-hairline p-3 ${removed[i] ? 'opacity-50' : ''}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">
                {picks[i] || m.suggested_name || m.read_as || m.name}
                {picks[i] && <span className="ml-1 text-xs text-ink-2">(your pick)</span>}
              </span>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={!!removed[i]} onChange={(e) => setRemoved((r) => ({ ...r, [i]: e.target.checked }))} />
                Not on the prescription
              </label>
            </div>
            {!removed[i] && (
              <label className="mt-2 block text-xs text-ink-2">
                How to take it, as written (for example “1-0-1 x 5 days after food”)
                <input
                  className={`${input} mt-1`}
                  value={dosage[i] ?? m.dosage?.written ?? ''}
                  onChange={(e) => setDosage((d) => ({ ...d, [i]: e.target.value }))}
                />
              </label>
            )}
          </li>
        ))}
      </ol>
      {result.diagnoses?.length > 0 && (
        <fieldset className="space-y-1 text-sm">
          <legend className="mb-1 text-ink-2">Diagnoses</legend>
          {result.diagnoses.map((d, i) => (
            <label key={d.text} className="flex items-center gap-2">
              <input type="checkbox" checked={!dxRemoved[i]} onChange={(e) => setDxRemoved((r) => ({ ...r, [i]: !e.target.checked }))} />
              {d.text}
              {d.icd10 && <span className="tabular-nums text-xs text-ink-2">{d.icd10.code}</span>}
            </label>
          ))}
        </fieldset>
      )}
      <label className="block text-sm text-ink-2">
        Add an allergy that isn’t written (comma-separated, optional)
        <input className={`${input} mt-1`} value={allergy} onChange={(e) => setAllergy(e.target.value)} placeholder="for example penicillin, sulfa" />
      </label>
      {error && <Banner kind="error" role="alert" title="Couldn’t save the review">{error}</Banner>}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={confirm} disabled={busy}>
          {busy ? <Spinner /> : <ShieldAlert className="size-4" strokeWidth={1.75} aria-hidden="true" />}
          I’ve checked it against the prescription
        </Button>
        <Button variant="secondary" onClick={() => downloadFhir(result)}>
          <Download className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Download draft FHIR
        </Button>
      </div>
    </div>
  )
}
