import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, View } from 'react-native'
import { PlantGuide, PlantUsesResponse } from '@/types/api'
import { statusLabel } from '@/lib/format'
import { fonts, radii } from '@/lib/theme'
import { useTheme } from '../ThemeProvider'
import { Badge, Banner, Body, Bullets, Card, SectionHeading, SourceTag } from '../ui'

const evidenceTone = (evidence: string): 'good' | 'warn' | 'neutral' => {
  if (evidence === 'moderate') return 'good'
  if (evidence === 'limited') return 'warn'
  return 'neutral'
}

export function PlantUses({
  uses,
  guide,
  lang,
  loading,
  error,
}: {
  uses: PlantUsesResponse | null
  guide?: PlantGuide | null
  lang: string
  loading: boolean
  error?: string | null
}) {
  const { theme } = useTheme()
  const translation = guide?.translations?.[lang]
  const guideUse = translation?.use || guide?.use
  const guideSafety = translation?.safety || guide?.safety

  return (
    <>
      <Card>
        <SectionHeading hint={uses?.lang && uses.lang !== 'en' ? uses.lang : undefined}>Medicinal uses</SectionHeading>

        {loading ? <Body muted>Looking up medicinal uses for this plant…</Body> : null}
        {error ? <Banner title="Uses unavailable" message={error} tone="warn" /> : null}
        {uses?.status === 'busy' ? (
          <Banner
            title="AI busy"
            message="Details couldn’t be written right now. Try again in a few minutes."
            tone="warn"
          />
        ) : null}
        {uses?.status === 'unavailable' ? (
          <Banner
            title="Unavailable"
            message="The medicinal-uses service isn’t configured on the server."
            tone="warn"
          />
        ) : null}

        {uses?.toxic ? (
          <Banner
            title="Toxic plant"
            message="This plant is marked as toxic. Do not use it without expert advice."
            tone="bad"
          />
        ) : null}

        {uses?.summary ? <Body>{uses.summary}</Body> : null}

        {uses?.uses?.length ? (
          <View>
            {uses.uses.map((use, index) => (
              <View
                key={`${use.use}-${index}`}
                style={{
                  gap: 4,
                  paddingVertical: 12,
                  borderTopWidth: 1,
                  borderTopColor: theme.hairline,
                }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <Text
                    style={{
                      flex: 1,
                      fontFamily: fonts.sans,
                      fontSize: 15,
                      lineHeight: 22,
                      fontWeight: '600',
                      color: theme.ink,
                    }}
                  >
                    {use.use}
                  </Text>
                  <Badge
                    label={statusLabel(use.evidence || 'traditional')}
                    tone={evidenceTone(use.evidence || 'traditional')}
                  />
                </View>
                {use.detail ? (
                  <Body muted style={{ fontSize: 14, lineHeight: 21 }}>
                    {use.detail}
                  </Body>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}

        {uses?.parts_used?.length ? (
          <View style={{ gap: 5 }}>
            <Body muted style={{ fontSize: 13 }}>
              Parts used
            </Body>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {uses.parts_used.map((part) => (
                <Badge key={part} label={part} />
              ))}
            </View>
          </View>
        ) : null}

        {!loading && !uses && !error ? <Body muted>Medicinal uses could not be loaded for this plant.</Body> : null}
      </Card>

      {uses?.safety?.length ? (
        <View
          style={{
            flexDirection: 'row',
            gap: 10,
            padding: 16,
            borderRadius: radii.card,
            backgroundColor: theme.warningSoft,
          }}
        >
          <Ionicons name="warning-outline" size={18} color={theme.warning} style={{ marginTop: 2 }} />
          <View style={{ flex: 1, gap: 6 }}>
            <Text
              style={{
                fontFamily: fonts.sans,
                fontSize: 15,
                lineHeight: 22,
                fontWeight: '600',
                color: theme.warning,
              }}
            >
              Safety
            </Text>
            <Bullets items={uses.safety} tone="warn" />
          </View>
        </View>
      ) : null}

      {guide?.in_guide && guideUse ? (
        <Card style={{ gap: 6 }}>
          <Body muted style={{ fontSize: 13 }}>
            From the app’s local guide
          </Body>
          <Text
            style={{
              fontFamily: fonts.sans,
              fontSize: 15,
              lineHeight: 22,
              fontWeight: '600',
              color: theme.ink,
            }}
          >
            {guideUse}
          </Text>
          {guideSafety ? (
            <Body muted style={{ fontSize: 14, lineHeight: 21 }}>
              {guideSafety}
            </Body>
          ) : null}
          <SourceTag>Hand-written guide · not a medical source</SourceTag>
        </Card>
      ) : null}
    </>
  )
}
