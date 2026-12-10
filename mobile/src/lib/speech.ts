import * as Speech from 'expo-speech'

/** Read-aloud for results. Slow on purpose: many users are older or hear the app in a second language. */
export const SPEECH_RATE = 0.75

export type SpeechLang = 'en' | 'hi' | 'kn'

export const SPEECH_LANGS: { id: SpeechLang; name: string; code: string }[] = [
  { id: 'en', name: 'English', code: 'en-IN' },
  { id: 'hi', name: 'हिन्दी', code: 'hi-IN' },
  { id: 'kn', name: 'ಕನ್ನಡ', code: 'kn-IN' },
]

const codeFor = (lang: SpeechLang) => SPEECH_LANGS.find((item) => item.id === lang)?.code ?? 'en-IN'

// Only one result speaks at a time. Buttons subscribe so the one that is speaking shows "Stop".
let activeId: string | null = null
const listeners = new Set<(id: string | null) => void>()

function setActive(id: string | null) {
  activeId = id
  listeners.forEach((listener) => listener(id))
}

export function subscribeSpeaking(listener: (id: string | null) => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const speakingId = () => activeId

// The language picked last is reused on the next screen.
let preferredLang: SpeechLang = 'en'
export const getPreferredLang = () => preferredLang
export const setPreferredLang = (lang: SpeechLang) => {
  preferredLang = lang
}

let voiceLangs: Promise<Set<string>> | null = null

/** Language prefixes ("en", "hi", …) that have a voice on this phone. Asked once per app run. */
function installedLangs() {
  voiceLangs ??= Speech.getAvailableVoicesAsync()
    .then((voices) => new Set(voices.map((voice) => voice.language.slice(0, 2).toLowerCase())))
    .catch(() => new Set<string>())
  return voiceLangs
}

/** True when the phone has a voice for the language. Unknown (no voice list) counts as yes. */
export async function hasVoice(lang: SpeechLang) {
  if (lang === 'en') return true
  const langs = await installedLangs()
  return langs.size === 0 || langs.has(lang)
}

/** Android and iOS refuse text past this length, so long results are cut at a sentence. */
function fit(text: string) {
  const max = Math.min(Speech.maxSpeechInputLength || 4000, 3900)
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('। '))
  return end > max / 2 ? cut.slice(0, end + 1) : cut
}

export function speak(id: string, text: string, lang: SpeechLang) {
  Speech.stop()
  setActive(id)
  const done = () => {
    if (activeId === id) setActive(null)
  }
  Speech.speak(fit(text), {
    language: codeFor(lang),
    rate: SPEECH_RATE,
    onDone: done,
    onStopped: done,
    onError: done,
  })
}

export function stopSpeaking(id?: string) {
  if (id && activeId !== id) return
  Speech.stop()
  setActive(null)
}
