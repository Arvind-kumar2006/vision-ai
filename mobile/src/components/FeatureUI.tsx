import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, View } from 'react-native'
import { fonts } from '@/lib/theme'
import { useTheme } from './ThemeProvider'

export interface StepItem {
  number: number
  icon: keyof typeof Ionicons.glyphMap
  title: string
}

/** Three numbered steps in one row. Same look on every tab. */
export function HowItWorks({ steps }: { steps: [StepItem, StepItem, StepItem] }) {
  const { theme } = useTheme()
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ fontFamily: fonts.sans, fontSize: 15, fontWeight: '600', color: theme.ink }}>How it works</Text>
      <View
        style={{
          backgroundColor: theme.card,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: theme.hairline,
          paddingVertical: 16,
          paddingHorizontal: 10,
          flexDirection: 'row',
          alignItems: 'flex-start',
        }}
      >
        {steps.map((step, idx) => (
          <View key={step.number} style={{ flexDirection: 'row', alignItems: 'flex-start', flex: 1 }}>
            <View style={{ flex: 1, alignItems: 'center', gap: 8 }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: theme.accentSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name={step.icon} size={20} color={theme.accent} />
              </View>
              <Text
                style={{
                  fontFamily: fonts.sans,
                  fontSize: 12,
                  color: theme.ink2,
                  textAlign: 'center',
                  lineHeight: 16,
                }}
              >
                <Text style={{ fontWeight: '600', color: theme.ink }}>{`${step.number}. `}</Text>
                {step.title}
              </Text>
            </View>
            {idx < steps.length - 1 ? (
              <Ionicons name="chevron-forward" size={14} color={theme.control} style={{ marginTop: 13 }} />
            ) : null}
          </View>
        ))}
      </View>
    </View>
  )
}

function NoteRow({
  icon,
  title,
  text,
}: {
  icon: keyof typeof Ionicons.glyphMap
  title: string
  text: string
}) {
  const { theme } = useTheme()
  return (
    <View
      style={{
        backgroundColor: theme.raised,
        borderRadius: 12,
        padding: 12,
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
      }}
    >
      <Ionicons name={icon} size={18} color={theme.ink2} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: fonts.sans, fontSize: 13, fontWeight: '600', color: theme.ink }}>{title}</Text>
        <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: theme.ink2, lineHeight: 17 }}>{text}</Text>
      </View>
    </View>
  )
}

/** Quiet privacy note shown before a photo is added. */
export function SafetyBanner() {
  return (
    <NoteRow
      icon="shield-checkmark-outline"
      title="Your photo stays private"
      text="Images are processed securely and not stored."
    />
  )
}

/** One-line photo tip. */
export function QuickTipBanner({ tip }: { tip: string }) {
  return <NoteRow icon="bulb-outline" title="Tip" text={tip} />
}

/** Short checklist of photo tips. */
export function ResultTips({ tips }: { tips: string[] }) {
  const { theme } = useTheme()
  return (
    <View style={{ backgroundColor: theme.raised, borderRadius: 12, padding: 12, gap: 6 }}>
      <Text style={{ fontFamily: fonts.sans, fontSize: 13, fontWeight: '600', color: theme.ink }}>For best results</Text>
      {tips.map((tip, idx) => (
        <View key={idx} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <Ionicons name="checkmark" size={15} color={theme.ink2} style={{ marginTop: 1 }} />
          <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 12, color: theme.ink2, lineHeight: 17 }}>{tip}</Text>
        </View>
      ))}
    </View>
  )
}

/** Divider with centred text, e.g. "── or ──". */
export function DividerWithText({ text = 'or' }: { text?: string }) {
  const { theme } = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 6, gap: 12 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: theme.hairline }} />
      <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: theme.ink3 }}>{text}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: theme.hairline }} />
    </View>
  )
}
