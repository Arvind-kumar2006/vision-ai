import Ionicons from '@expo/vector-icons/Ionicons'
import { useEffect, useState, type ReactNode } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { fonts } from '@/lib/theme'
import { useTheme } from '../ThemeProvider'
import { Badge, Banner, Body, Button, Card } from '../ui'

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

/** The first thing a user sees after a result arrives: verdict, key facts, one action. */
export function ResultSummary({
  eyebrow,
  title,
  subtitle,
  badges,
  action,
  footer,
  icon = 'document-text-outline',
  tone = 'accent',
}: {
  eyebrow: string
  title: string
  subtitle?: string | null
  badges?: ResultBadge[]
  action?: ResultAction
  footer?: ReactNode
  icon?: keyof typeof Ionicons.glyphMap
  tone?: Tone
}) {
  const { theme } = useTheme()
  const accent = theme[tone === 'good' ? 'success' : tone === 'warn' ? 'warning' : tone === 'bad' ? 'danger' : 'accent']

  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name={icon} size={16} color={accent} />
        <Text style={{ fontFamily: fonts.sans, fontSize: 12, fontWeight: '700', color: accent }}>
          {eyebrow.toUpperCase()}
        </Text>
      </View>
      <Text style={{ fontFamily: fonts.sans, fontSize: 21, fontWeight: '700', lineHeight: 28, color: theme.ink }}>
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
      {action ? (
        <Button label={action.label} onPress={action.onPress} icon={action.icon} variant="primary" compact />
      ) : null}
      {footer}
    </Card>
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
        <Ionicons name={icon} size={18} color={theme.accent} />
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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <ActivityIndicator size="small" color={theme.accent} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: fonts.sans, fontSize: 15, fontWeight: '600', color: theme.ink }}>{title}</Text>
          <Body muted>{steps[step]}</Body>
        </View>
      </View>
      <Body muted>The first request can take a moment while the service wakes up.</Body>
    </Card>
  )
}

/** Error with a real retry action, instead of a dead-end banner. */
export function ResultError({
  message,
  onRetry,
  title = 'That didn’t work',
}: {
  message: string
  onRetry: () => void
  title?: string
}) {
  return (
    <Card>
      <Banner title={title} message={message} tone="bad" />
      <Button label="Try again" onPress={onRetry} icon="refresh-outline" compact />
    </Card>
  )
}
