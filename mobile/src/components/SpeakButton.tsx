import { useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useId, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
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

/**
 * Reads a result aloud, slowly. `text` builds what is said in a language.
 * Give `lang` when the screen already has its own language choice; otherwise a small picker is shown.
 */
export function SpeakButton({
  text,
  langs = ['en', 'hi'],
  lang: fixedLang,
}: {
  text: (lang: SpeechLang) => string
  langs?: SpeechLang[]
  lang?: SpeechLang
}) {
  const { theme } = useTheme()
  const id = useId()
  const [speaking, setSpeaking] = useState(speakingId() === id)
  const [picked, setPicked] = useState<SpeechLang>(() => {
    const preferred = getPreferredLang()
    return langs.includes(preferred) ? preferred : langs[0]
  })
  const [missingVoice, setMissingVoice] = useState<SpeechLang | null>(null)
  const lang = fixedLang ?? picked

  useEffect(() => subscribeSpeaking((active) => setSpeaking(active === id)), [id])
  // Stop when the result goes away or the user leaves the screen.
  useEffect(() => () => stopSpeaking(id), [id])
  useFocusEffect(useCallback(() => () => stopSpeaking(id), [id]))

  async function toggle() {
    if (speaking) {
      stopSpeaking(id)
      return
    }
    // Without a voice for the language the phone would mumble or stay silent, so read English instead.
    const available = await hasVoice(lang)
    setMissingVoice(available ? null : lang)
    const sayLang = available ? lang : 'en'
    const words = text(sayLang).trim()
    if (words) speak(id, words, sayLang)
  }

  function choose(next: SpeechLang) {
    if (next === picked) return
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
