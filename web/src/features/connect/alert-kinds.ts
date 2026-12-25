import { Bath, CircleCheck, Fuel, Gauge, OctagonAlert, Siren, Utensils, Wrench, type LucideIcon } from 'lucide-react'
import type { Tone } from '@/components/ui/card'
import type { AlertKind } from '@/domain/trip'

export const ALERTS: Record<AlertKind, { icon: LucideIcon; name: string; text: string; tone: Tone }> = {
  fuel: { icon: Fuel, name: 'Fuel stop', text: 'I need to refuel', tone: 'orange' },
  restroom: { icon: Bath, name: 'Restroom', text: 'Can we stop for a restroom?', tone: 'blue' },
  food: { icon: Utensils, name: 'Food', text: 'Let’s stop for food', tone: 'orange' },
  slow_down: { icon: Gauge, name: 'Slow down', text: 'I’m falling behind', tone: 'blue' },
  breakdown: { icon: Wrench, name: 'Breakdown', text: 'I need vehicle assistance', tone: 'orange' },
  ready: { icon: CircleCheck, name: 'Ready', text: 'Ready to go!', tone: 'green' },
  emergency_stop: { icon: OctagonAlert, name: 'Emergency stop', text: 'Please stop when safe', tone: 'red' },
  sos: { icon: Siren, name: 'SOS', text: 'SOS. I need help from the group', tone: 'red' },
}

/** SOS lives in the safety flow, with its own confirmation. */
export const QUICK_ALERTS = (Object.keys(ALERTS) as AlertKind[]).filter((kind) => kind !== 'sos')
