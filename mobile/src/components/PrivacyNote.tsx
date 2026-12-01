import Ionicons from '@expo/vector-icons/Ionicons'
import { View } from 'react-native'
import { useTheme } from './ThemeProvider'
import { Body } from './ui'

const NOTES: Record<string, string> = {
  caption: 'The photo is processed by the Pehchaan server to write the caption. It is not sent to any other service.',
  prescription:
    'The photo is read by the server. Only the medicine lines — never your name or the doctor’s details — are sent as text to the AI that structures them.',
  label: 'The label photo is read by the server. The AI only receives text: unread printed values, or the parsed values for an explanation.',
  plant: 'Plant photos are sent to Pl@ntNet for identification. The medicinal-uses AI sees only the plant’s name, never a photo.',
}

export function PrivacyNote({ feature }: { feature: keyof typeof NOTES }) {
  const { theme } = useTheme()
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      <Ionicons name="lock-closed-outline" size={16} color={theme.ink3} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Body muted>{NOTES[feature]}</Body>
      </View>
    </View>
  )
}
