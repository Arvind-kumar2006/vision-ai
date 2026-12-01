import { useRouter } from 'expo-router'
import { Body, Button, Card, Screen, SectionHeading } from '@/components/ui'

export default function NotFound() {
  const router = useRouter()
  return (
    <Screen title="Page not found" subtitle="This screen doesn’t exist in the mobile app.">
      <Card>
        <SectionHeading>Pehchaan</SectionHeading>
        <Body>Use the bottom navigation to choose one of the four tools.</Body>
        <Button label="Go to Home" onPress={() => router.replace('/')} icon="arrow-forward" />
      </Card>
    </Screen>
  )
}
