import { Pressable, View } from 'react-native'
import { PlantCandidate } from '@/types/api'
import { percent } from '@/lib/format'
import { radii, tabular } from '@/lib/theme'
import { useTheme } from '../ThemeProvider'
import { Body, SourceTag } from '../ui'

export function CandidateList({
  candidates,
  selectedName,
  onSelect,
}: {
  candidates: PlantCandidate[]
  selectedName?: string
  onSelect: (candidate: PlantCandidate) => void
}) {
  const { theme } = useTheme()
  return (
    <View style={{ gap: 6 }}>
      {candidates.map((candidate, index) => {
        const active = candidate.scientific_name === selectedName
        return (
          <Pressable
            key={`${candidate.scientific_name}-${index}`}
            accessibilityRole="button"
            accessibilityLabel={`Show uses for ${candidate.scientific_name}`}
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(candidate)}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              minHeight: 48,
              paddingVertical: 10,
              paddingHorizontal: 8,
              borderRadius: radii.control,
              backgroundColor: active ? theme.accentSoft : pressed ? theme.raised : 'transparent',
              borderWidth: 1,
              borderColor: active ? theme.accent : 'transparent',
            })}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Body>{candidate.scientific_name}</Body>
              {candidate.common_names?.length ? (
                <Body muted>{candidate.common_names.slice(0, 3).join(', ')}</Body>
              ) : null}
            </View>
            <Body muted style={tabular}>{percent(candidate.score)}</Body>
          </Pressable>
        )
      })}
      <SourceTag>From Pl@ntNet</SourceTag>
    </View>
  )
}
