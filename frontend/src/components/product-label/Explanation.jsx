import { useEffect, useState } from 'react'
import { getProductExplanation } from '../../api/client'
import { Spinner } from '../ui'

/** The AI score + short explanation: fetched after the results, so it never delays them. */
export function useExplanation(result) {
  const ready = result.explanation_status === 'ready'
  const [state, setState] = useState(
    ready
      ? { status: 'ready', text: result.explanation, note: result.explanation_note, aiScore: result.ai_score }
      : { status: result.explanation_status === 'pending' ? 'loading' : 'none' },
  )

  useEffect(() => {
    if (result.explanation_status !== 'pending') return undefined
    const controller = new AbortController()
    getProductExplanation(result.session_id, { signal: controller.signal })
      .then((r) => setState({ status: 'ready', text: r.explanation, note: r.note, aiScore: r.ai_score }))
      .catch((err) => {
        if (err.name !== 'AbortError') setState({ status: 'error' })
      })
    return () => controller.abort()
  }, [result.session_id, result.explanation_status])

  return state
}

/** Colour set for an AI score: green 7–10, amber 4–6, red 1–3. */
export function scoreTone(score) {
  if (score >= 7) return { text: 'text-success', solid: 'bg-success', soft: 'bg-success-soft', line: 'border-success-line' }
  if (score >= 4) return { text: 'text-warning', solid: 'bg-warning', soft: 'bg-warning-soft', line: 'border-warning-line' }
  return { text: 'text-danger', solid: 'bg-danger', soft: 'bg-danger-soft', line: 'border-danger-line' }
}

/** AI health score out of 10, shown as the headline when the AI gave one. */
export function AiScoreBadge({ score, outOf = 10 }) {
  const tone = scoreTone(score)
  return (
    <div
      className={`flex size-20 flex-col items-center justify-center rounded-card border-2 ${tone.line} bg-card ${tone.text}`}
      aria-label={`Health score ${score} out of ${outOf}`}
    >
      <span className="text-4xl font-semibold leading-none tabular-nums">{score}</span>
      <span className="mt-1 text-xs font-medium">out of {outOf}</span>
    </div>
  )
}

/** Ten segments, filled up to the score, in the score's colour. */
export function ScoreMeter({ score, outOf = 10 }) {
  const tone = scoreTone(score)
  return (
    <div className="mt-3 flex gap-1" aria-hidden="true">
      {Array.from({ length: outOf }, (_, i) => (
        <span key={i} className={`h-1.5 flex-1 rounded-full ${i < score ? tone.solid : 'bg-control'}`} />
      ))}
    </div>
  )
}

/** "In plain words". */
export default function Explanation({ state }) {
  if (state.status === 'none') return null
  return (
    <div className="space-y-1" aria-busy={state.status === 'loading'}>
      <h3 className="font-medium">In plain words</h3>
      <div role="status" aria-live="polite">
        {state.status === 'loading' && (
          <p className="flex items-center gap-2 text-ink-2">
            <Spinner className="size-4" />
            Writing a short explanation…
          </p>
        )}
        {state.status === 'ready' && (
          <>
            <p>{state.text}</p>
            {state.note && <p className="text-sm text-ink-2">Short summary: the detailed explanation isn’t available right now.</p>}
          </>
        )}
        {state.status === 'error' && <p className="text-sm text-ink-2">The explanation couldn’t be loaded. Everything else above is complete.</p>}
      </div>
    </div>
  )
}
