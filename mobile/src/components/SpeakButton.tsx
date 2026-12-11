import { useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { translateForSpeech } from '@/api/client'
import {
  getPreferredLang,
  hasVoice,
  setPreferredLang,
  speak,
  speakingId,
  SPEECH_LANGS,
  SpeechLang,
  stopSpeaking,
  subscribeSpeaking,
} from '@/lib/speech'
import { fonts } from '@/lib/theme'
import { useTheme } from './ThemeProvider'
import { Body, Button } from './ui'

const LABELS: Record<SpeechLang, { listen: string; stop: string }> = {
  en: { listen: 'Listen', stop: 'Stop' },
  hi: { listen: 'सुनें', stop: 'रोकें' },
  kn: { listen: 'ಕೇಳಿ', stop: 'ನಿಲ್ಲಿಸಿ' },
}

// Translations already fetched, by language + English text, so a second Listen starts at once.
const translated = new Map<string, string>()

/** The words to say: the server's translation of the English text when `translate` is set, else text(lang). */
async function wordsFor(
  text: (lang: SpeechLang) => string,
  lang: SpeechLang,
  translate?: { keep?: string[] },
): Promise<string> {
  const local = text(lang).trim()
  if (lang === 'en' || !translate) return local
  const english = text('en').trim()
  if (!english) return local
  const key = `${lang}\n${english}`
  const cached = translated.get(key)
  if (cached) return cached
  try {
    const out = await translateForSpeech(english, lang, translate.keep ?? [])
    if (out.lang === lang && out.text.trim()) {
      translated.set(key, out.text.trim())
      return out.text.trim()
    }
  } catch {
    // Offline or the AI is busy: fall back to the phrases the app has in this language.
  }
  return local
}

/**
 * Reads a result aloud, slowly. `text` builds what is said in a language.
 * Give `lang` when the screen already has its own language choice; otherwise a small picker is shown.
 * Give `translate` when the result itself is English (captions, medicine details): the English text is then
 * translated on the server, keeping the `keep` terms (medicine names, strengths) unchanged, so Hindi is read in
 * Hindi and not as English words.
 */
export function SpeakButton({
  text,
  langs = ['en', 'hi'],
  lang: fixedLang,
  translate,
}: {
  text: (lang: SpeechLang) => string
  langs?: SpeechLang[]
  lang?: SpeechLang
  translate?: { keep?: string[] }
}) {
  const { theme } = useTheme()
  const id = useId()
  const [speaking, setSpeaking] = useState(speakingId() === id)
  const [picked, setPicked] = useState<SpeechLang>(() => {
    const preferred = getPreferredLang()
    return langs.includes(preferred) ? preferred : langs[0]
  })
  const [missingVoice, setMissingVoice] = useState<SpeechLang | null>(null)
  const [preparing, setPreparing] = useState(false)
  // Bumped on stop, language change or unmount, so a translation that arrives late isn't read out.
  const attempt = useRef(0)
  const lang = fixedLang ?? picked

  useEffect(() => subscribeSpeaking((active) => setSpeaking(active === id)), [id])
  // Stop when the result goes away or the user leaves the screen.
  useEffect(
    () => () => {
      attempt.current += 1
      stopSpeaking(id)
    },
    [id],
  )
  useFocusEffect(
    useCallback(
      () => () => {
        attempt.current += 1
        stopSpeaking(id)
      },
      [id],
    ),
  )

  async function toggle() {
    if (speaking) {
      attempt.current += 1
      stopSpeaking(id)
      return
    }
    const mine = ++attempt.current
    // Without a voice for the language the phone would mumble or stay silent, so read English instead.
    const available = await hasVoice(lang)
    setMissingVoice(available ? null : lang)
    const sayLang = available ? lang : 'en'
    setPreparing(sayLang !== 'en' && !!translate)
    const words = await wordsFor(text, sayLang, translate)
    if (mine !== attempt.current) return
    setPreparing(false)
    if (words) speak(id, words, sayLang)
  }

  function choose(next: SpeechLang) {
    if (next === picked) return
    attempt.current += 1
    setPreparing(false)
    stopSpeaking(id)
    setMissingVoice(null)
    setPicked(next)
    setPreferredLang(next)
  }

  const labels = LABELS[lang]
  const missingName = SPEECH_LANGS.find((item) => item.id === missingVoice)?.name

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Button
          label={speaking ? labels.stop : labels.listen}
          onPress={toggle}
          loading={preparing}
          icon={speaking ? 'stop-circle-outline' : 'volume-high-outline'}
          compact
        />
        {!fixedLang && langs.length > 1
          ? langs.map((item) => {
              const active = item === picked
              const name = SPEECH_LANGS.find((entry) => entry.id === item)?.name ?? item
              return (
                <Pressable
                  key={item}
                  accessibilityRole="radio"
                  accessibilityLabel={`Read in ${name}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => choose(item)}
                  style={({ pressed }) => ({
                    opacity: pressed && !active ? 0.7 : 1,
                    minHeight: 40,
                    paddingHorizontal: 12,
                    borderRadius: 10,
                    justifyContent: 'center',
                    borderWidth: 1,
                    borderColor: active ? theme.accent : theme.control,
                    backgroundColor: active ? theme.accentSoft : theme.card,
                  })}
                >
                  <Text
                    style={{
                      fontFamily: fonts.sans,
                      fontSize: 14,
                      fontWeight: active ? '600' : '400',
                      color: theme.ink,
                    }}
                  >
                    {name}
                  </Text>
                </Pressable>
              )
            })
          : null}
      </View>
      {missingName ? (
        <Body muted>
          {`No ${missingName} voice on this phone, so this was read in English. Add one in Settings → Text-to-speech.`}
        </Body>
      ) : null}
    </View>
  )
}
