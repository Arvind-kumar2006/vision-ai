import { router } from 'expo-router'
import { FEATURES } from '@/lib/history'
import { FeatureGrid } from './FeatureGrid'

/** The four tools as a list card; each row opens its screen. */
export function FeatureList() {
  return <FeatureGrid onSelect={(key) => router.push(FEATURES[key].route)} />
}
