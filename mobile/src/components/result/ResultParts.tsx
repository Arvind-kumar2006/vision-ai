import Ionicons from '@expo/vector-icons/Ionicons'
import { useEffect, useState, type ReactNode } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { fonts, radii, tabular } from '@/lib/theme'
import { useTheme } from '../ThemeProvider'
import { Badge, Body, Button, Card, Eyebrow } from '../ui'

type Tone = 'neutral' | 'accent' | 'good' | 'warn' | 'bad'

export interface ResultBadge {
  label: string
  tone?: Tone
}

export interface ResultAction {
  label: string
  onPress: () => void
  icon?: keyof typeof Ionicons.glyphMap
}

/** The first thing a user sees after a result arrives: a caps label, then a card with the answer and its actions. */
export function ResultSummary({
  eyebrow,
  title,
  subtitle,
  badges,
  action,
  footer,
  meta,
}: {
  eyebrow: string
  title: string
  subtitle?: string | null
  badges?: ResultBadge[]
  action?: ResultAction
  footer?: ReactNode
  /** Small line under the answer, e.g. "Saved to history · Dec 8, 3:19 PM". */
  meta?: string | null
  /** Accepted for older callers; the design keeps the label neutral. */
  icon?: keyof typeof Ionicons.glyphMap
  tone?: Tone
}) {
  const { theme } = useTheme()

  return (
    <View style={{ gap: 12 }}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <Card style={{ gap: 10 }}>
        <Text style={{ fontFamily: fonts.sans, fontSize: 20, fontWeight: '600', lineHeight: 28, color: theme.ink }}>
          {title}
        </Text>
        {subtitle ? <Body muted>{subtitle}</Body> : null}
        {badges?.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {badges.map((badge, index) => (
              <Badge key={`${badge.label}-${index}`} label={badge.label} tone={badge.tone} />
            ))}
          </View>
        ) : null}
        {meta ? (
          <Text style={{ fontFamily: fonts.sans, fontSize: 13, lineHeight: 18, color: theme.ink2, ...tabular }}>{meta}</Text>
        ) : null}
        {action || footer ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 }}>
            {action ? (
              <View style={{ flexGrow: 1 }}>
                <Button label={action.label} onPress={action.onPress} icon={action.icon} compact />
              </View>
            ) : null}
            {footer ? <View style={{ flexGrow: 1 }}>{footer}</View> : null}
          </View>
        ) : null}
      </Card>
    </View>
  )
}

/** Collapsible section: keeps the important result short, details one tap away. */
export function DetailSection({
  title,
  hint,
  children,
  defaultOpen = false,
  icon = 'list-outline',
  bare = false,
}: {
  title: string
  hint?: string
  children: ReactNode
  defaultOpen?: boolean
  icon?: keyof typeof Ionicons.glyphMap
  /** Use inside an existing Card instead of drawing a second card around it. */
  bare?: boolean
}) {
  const { theme } = useTheme()
  const [open, setOpen] = useState(defaultOpen)

  const content = (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${open ? 'Hide' : 'Show'} ${title}`}
        onPress={() => setOpen((current) => !current)}
        style={({ pressed }) => [
          {
            minHeight: 48,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            opacity: pressed ? 0.7 : 1,
          },
        ]}
      >
        <Ionicons name={icon} size={18} color={theme.ink2} />
        <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 15, fontWeight: '600', color: theme.ink }}>
          {title}
        </Text>
        {hint ? (
          <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: theme.ink3 }}>{hint}</Text>
        ) : null}
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={theme.ink3} />
      </Pressable>
      {open ? <View style={{ gap: 10 }}>{children}</View> : null}
    </>
  )

  if (bare) {
    return (
      <View style={{ gap: open ? 10 : 0, borderTopWidth: 1, borderTopColor: theme.hairline, paddingTop: 4 }}>
        {content}
      </View>
    )
  }

  return (
    <Card style={{ paddingVertical: open ? 16 : 8, gap: open ? 12 : 0 }}>{content}</Card>
  )
}

/** Staged progress for the slow first request (the hosted backend wakes up on demand). */
export function LoadingResult({ steps, title = 'Working on your photo…' }: { steps: string[]; title?: string }) {
  const { theme } = useTheme()
  const [step, setStep] = useState(0)

  useEffect(() => {
    const timer = setInterval(() => setStep((current) => Math.min(current + 1, steps.length - 1)), 5000)
    return () => clearInterval(timer)
  }, [steps.length])

  return (
    <Card>
      <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
        <Text style={{ fontFamily: fonts.sans, fontSize: 18, lineHeight: 24, fontWeight: '600', color: theme.ink }}>{title}</Text>
        <Body muted>This usually takes a few seconds.</Body>
      </View>
      <View style={{ gap: 12 }}>
        {steps.map((label, i) => {
          const state = i < step ? 'done' : i === step ? 'active' : 'todo'
          return (
            <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: state === 'done' ? theme.success : state === 'active' ? theme.accentSoft : theme.raised,
                }}
              >
                {state === 'done' ? (
                  <Ionicons name="checkmark" size={16} color={theme.onAccent} />
                ) : state === 'active' ? (
                  <ActivityIndicator size="small" color={theme.accent} />
                ) : null}
              </View>
              <Text
                style={{
                  flex: 1,
                  fontFamily: fonts.sans,
                  fontSize: 16,
                  lineHeight: 24,
                  fontWeight: state === 'active' ? '600' : '400',
                  color: state === 'todo' ? theme.ink3 : theme.ink,
                }}
              >
                {label}
              </Text>
            </View>
          )
        })}
      </View>
      <Body muted>The first request can take a moment while the service wakes up.</Body>
    </Card>
  )
}

type ErrorKind = 'offline' | 'busy' | 'unreadable' | 'other'

/** Guess which kind of problem a message describes, so the card can show the right help. */
function errorKind(message: string): ErrorKind {
  const m = message.toLowerCase()
  if (/internet|reach the server|network|offline/.test(m)) return 'offline'
  if (/busy|too long|too many|rate limit|429|waking up|try again later/.test(m)) return 'busy'
  if (/blurry|unclear|can.t read|couldn.t read|could not read|no text|not found in the photo|unreadable|too dark|no plant|not a plant/.test(m)) return 'unreadable'
  return 'other'
}

const ERROR_COPY: Record<ErrorKind, { icon: keyof typeof Ionicons.glyphMap; title: string; tip: string | null }> = {
  offline: {
    icon: 'cloud-offline-outline',
    title: 'No internet connection',
    tip: 'Your photo is kept. Connect to Wi-Fi or mobile data, then try again.',
  },
  busy: {
    icon: 'hourglass-outline',
    title: 'The AI is busy right now',
    tip: 'Lots of people are scanning. Wait a few seconds, then try again.',
  },
  unreadable: {
    icon: 'eye-off-outline',
    title: 'We couldn’t read this photo',
    tip: 'Try a sharper photo in good light, with the text or object filling the frame.',
  },
  other: { icon: 'alert-circle-outline', title: 'That didn’t work', tip: null },
}

/** Error with a real retry action, instead of a dead-end banner. Picks offline / busy / unreadable help from the message. */
export function ResultError({
  message,
  onRetry,
  title,
}: {
  message: string
  onRetry: () => void
  title?: string
}) {
  const { theme } = useTheme()
  const kind = errorKind(message)
  const copy = ERROR_COPY[kind]
  const tone = kind === 'other' ? { bg: theme.dangerSoft, fg: theme.danger } : { bg: theme.warningSoft, fg: theme.warning }
  return (
    <Card>
      <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: radii.control, backgroundColor: tone.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={copy.icon} size={20} color={tone.fg} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontFamily: fonts.sans, fontSize: 18, lineHeight: 24, fontWeight: '600', color: theme.ink }}>
            {title ?? copy.title}
          </Text>
          <Body muted>{message}</Body>
          {copy.tip ? <Body>{copy.tip}</Body> : null}
        </View>
      </View>
      <Button label="Try again" variant="primary" onPress={onRetry} icon="refresh-outline" />
    </Card>
  )
}
