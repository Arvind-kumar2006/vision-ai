import { useCallback, useEffect, useState } from 'react'
import { getPlantUses } from '@/api/client'
import { PlantUsesResponse } from '@/types/api'

/** Fetches medicinal uses separately so identification never waits for the AI. */
export function usePlantUses(
  scientificName: string | undefined,
  commonNames: string[],
  lang: string,
) {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{
    key: string | null
    data?: PlantUsesResponse
    error?: string
  }>({ key: null })

  const namesKey = commonNames.join('\n')
  const key = `${scientificName ?? ''}#${lang}#${attempt}`

  useEffect(() => {
    if (!scientificName) return
    const names = namesKey ? namesKey.split('\n') : []
    let alive = true
    getPlantUses(scientificName, names, lang)
      .then((data) => { if (alive) setState({ key, data }) })
      .catch((err) => {
        if (alive) setState({ key, error: err instanceof Error ? err.message : 'Please try again.' })
      })
    return () => { alive = false }
  }, [scientificName, namesKey, lang, key])

  const retry = useCallback(() => setAttempt((current) => current + 1), [])
  const active = Boolean(scientificName)
  const loading = active && state.key !== key
  const fresh = active && !loading && state.key === key
  return {
    uses: fresh ? state.data ?? null : null,
    error: fresh ? state.error ?? null : null,
    loading,
    retry,
  }
}
