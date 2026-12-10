import { Lock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { loadHealth } from '../lib/privacy'
import { privacyText } from '../lib/privacy'

export default function PrivacyNote({ feature }) {
  const [ai, setAi] = useState(null)
  useEffect(() => {
    let live = true
    loadHealth().then((h) => live && setAi(h?.ai ?? null))
    return () => {
      live = false
    }
  }, [])
  return (
    <p className="flex gap-2.5 rounded-2xl bg-sage px-4 py-3 text-sm text-sage-ink">
      <Lock className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{feature === 'caption' || ai ? privacyText(feature, ai) : 'Checking where data goes…'}</span>
    </p>
  )
}
