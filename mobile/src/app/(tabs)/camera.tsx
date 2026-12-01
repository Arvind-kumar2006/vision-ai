import { FeatureList } from '@/components/FeatureList'
import { ProfileButton } from '@/components/ProfileButton'
import { Screen } from '@/components/ui'

export default function ScanScreen() {
  return (
    <Screen title="Scan" subtitle="What do you want to scan?" showBack={false} headerRight={<ProfileButton />}>
      <FeatureList />
    </Screen>
  )
}
