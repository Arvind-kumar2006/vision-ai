import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, View } from 'react-native'

/** Subtle organic leaf background graphic for the top-right corner of screens. */
export function HeaderDecoration({ tone = 'green' }: { tone?: 'green' | 'purple' | 'blue' }) {
  const colors = {
    green: { primary: '#86EFAC', secondary: '#BBF7D0', pill: '#6EE7B7' },
    purple: { primary: '#DDD6FE', secondary: '#EDE9FE', pill: '#C4B5FD' },
    blue: { primary: '#BFDBFE', secondary: '#DBEAFE', pill: '#93C5FD' },
  }[tone]

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        right: 0,
        width: 140,
        height: 120,
        overflow: 'hidden',
        opacity: 0.55,
      }}
    >
      {/* Decorative leaf 1 */}
      <View
        style={{
          position: 'absolute',
          top: -20,
          right: -10,
          width: 90,
          height: 120,
          borderRadius: 60,
          borderTopRightRadius: 0,
          backgroundColor: colors.primary,
          transform: [{ rotate: '35deg' }],
        }}
      />
      {/* Decorative leaf 2 */}
      <View
        style={{
          position: 'absolute',
          top: 30,
          right: 35,
          width: 60,
          height: 80,
          borderRadius: 40,
          borderTopRightRadius: 0,
          backgroundColor: colors.secondary,
          transform: [{ rotate: '50deg' }],
        }}
      />
    </View>
  )
}

/** Cute Jar illustration for the Product Label upload empty state. */
export function JarIllustration() {
  return (
    <View style={{ width: 100, height: 100, alignItems: 'center', justifyContent: 'center', marginBottom: 6 }}>
      {/* Jar Container */}
      <View style={{ alignItems: 'center' }}>
        {/* Lid */}
        <View
          style={{
            width: 58,
            height: 12,
            backgroundColor: '#8B5CF6',
            borderRadius: 6,
            marginBottom: 2,
          }}
        />
        {/* Jar Body */}
        <View
          style={{
            width: 72,
            height: 64,
            backgroundColor: '#F3F0FF',
            borderRadius: 14,
            borderWidth: 1.5,
            borderColor: '#DDD6FE',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 4,
          }}
        >
          {/* Label on Jar */}
          <View
            style={{
              width: 52,
              height: 40,
              backgroundColor: '#FFFFFF',
              borderRadius: 8,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 1,
              borderColor: '#E9D5FF',
            }}
          >
            <Ionicons name="leaf" size={18} color="#10B981" />
            <View style={{ width: 28, height: 2, backgroundColor: '#CBD5E1', marginTop: 4, borderRadius: 1 }} />
            <View style={{ width: 20, height: 2, backgroundColor: '#E2E8F0', marginTop: 3, borderRadius: 1 }} />
          </View>
        </View>
      </View>

      {/* Floating Purple Camera Badge */}
      <View
        style={{
          position: 'absolute',
          bottom: 4,
          right: 8,
          width: 32,
          height: 32,
          borderRadius: 16,
          backgroundColor: '#6366F1',
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 2,
          borderColor: '#FFFFFF',
          shadowColor: '#6366F1',
          shadowOpacity: 0.35,
          shadowRadius: 4,
          elevation: 3,
        }}
      >
        <Ionicons name="camera" size={17} color="#FFFFFF" />
      </View>
    </View>
  )
}

/** Cute Rx Document illustration for the Prescription upload empty state. */
export function RxIllustration() {
  return (
    <View style={{ width: 100, height: 100, alignItems: 'center', justifyContent: 'center', marginBottom: 6 }}>
      {/* Prescription Document Sheet */}
      <View
        style={{
          width: 66,
          height: 80,
          backgroundColor: '#FFFFFF',
          borderRadius: 10,
          borderWidth: 1.5,
          borderColor: '#A7F3D0',
          padding: 8,
          shadowColor: '#10B981',
          shadowOpacity: 0.15,
          shadowRadius: 6,
          elevation: 2,
        }}
      >
        <Text style={{ fontSize: 18, fontWeight: '700', color: '#047857', fontFamily: 'serif' }}>℞</Text>
        <View style={{ width: 36, height: 2, backgroundColor: '#94A3B8', marginTop: 8, borderRadius: 1 }} />
        <View style={{ width: 44, height: 2, backgroundColor: '#CBD5E1', marginTop: 5, borderRadius: 1 }} />
        <View style={{ width: 30, height: 2, backgroundColor: '#E2E8F0', marginTop: 5, borderRadius: 1 }} />
      </View>

      {/* Floating Green Camera Badge */}
      <View
        style={{
          position: 'absolute',
          bottom: 2,
          right: 8,
          width: 32,
          height: 32,
          borderRadius: 16,
          backgroundColor: '#059669',
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 2,
          borderColor: '#FFFFFF',
          shadowColor: '#059669',
          shadowOpacity: 0.35,
          shadowRadius: 4,
          elevation: 3,
        }}
      >
        <Ionicons name="camera" size={17} color="#FFFFFF" />
      </View>
    </View>
  )
}

/** Cute Mortar and Pestle illustration for Plants screen. */
export function MortarIllustration() {
  return (
    <View style={{ width: 80, height: 70, alignItems: 'center', justifyContent: 'center' }}>
      {/* Pestle sticking out */}
      <View
        style={{
          position: 'absolute',
          top: 6,
          right: 22,
          width: 14,
          height: 40,
          borderRadius: 7,
          backgroundColor: '#334155',
          transform: [{ rotate: '35deg' }],
        }}
      />
      {/* Leaves in bowl */}
      <View
        style={{
          position: 'absolute',
          top: 14,
          left: 20,
          width: 22,
          height: 22,
          borderRadius: 11,
          borderTopRightRadius: 0,
          backgroundColor: '#22C55E',
          transform: [{ rotate: '-25deg' }],
        }}
      />
      {/* Mortar Bowl */}
      <View
        style={{
          position: 'absolute',
          bottom: 6,
          width: 62,
          height: 34,
          borderBottomLeftRadius: 28,
          borderBottomRightRadius: 28,
          borderTopLeftRadius: 6,
          borderTopRightRadius: 6,
          backgroundColor: '#CBD5E1',
          borderWidth: 1,
          borderColor: '#94A3B8',
        }}
      />
    </View>
  )
}

/** Miniature Nutrition Facts label thumbnail. */
export function MiniNutritionLabel() {
  return (
    <View
      style={{
        width: 70,
        height: 60,
        backgroundColor: '#FFFFFF',
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        padding: 4,
        justifyContent: 'space-between',
      }}
    >
      <Text style={{ fontSize: 7, fontWeight: '700', color: '#0F172A' }}>Nutrition Facts</Text>
      <View style={{ height: 2, backgroundColor: '#0F172A' }} />
      <View style={{ height: 1, backgroundColor: '#94A3B8' }} />
      <View style={{ height: 1, backgroundColor: '#CBD5E1' }} />
      <View style={{ height: 1, backgroundColor: '#E2E8F0' }} />
      <View style={{ height: 1, backgroundColor: '#CBD5E1' }} />
    </View>
  )
}
