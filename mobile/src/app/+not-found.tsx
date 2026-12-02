import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { Button, EmptyState, Screen } from '@/components/ui'

export default function NotFound() {
  const router = useRouter()
  return (
    <Screen title="Page not found" showBack={false}>
      <View style={{ gap: 16 }}>
        <EmptyState icon="compass-outline" title="We couldn’t find that page" text="The link may be old or typed wrong." />
        <Button label="Go to Home" icon="home-outline" onPress={() => router.replace('/')} />
      </View>
    </Screen>
  )
}
