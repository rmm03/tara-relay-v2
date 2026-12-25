import type { VehicleStatus } from './convoy'
import type { Centavos, Stop } from './trip'

export type Topic = 'last_vehicle' | 'fuel' | 'spending' | 'next_stop' | 'help'

/** Order matters: "fuel cost" is a fuel question. */
const PATTERNS: [Topic, RegExp][] = [
  ['fuel', /\b(fuel|gas|gasoline|liters?|litres?|refuel)\b/i],
  ['last_vehicle', /\b(behind|last|slow(est)?|far|convoy|where is everyone)\b/i],
  ['spending', /\b(spen[dt]\w*|expenses?|costs?|budget|wallet|total|owe[sd]?|balance)\b/i],
  ['next_stop', /\b(next|stops?|route|arriv\w*|when)\b/i],
]

export const topicOf = (question: string): Topic => PATTERNS.find(([, pattern]) => pattern.test(question))?.[0] ?? 'help'

/** The vehicle trailing furthest behind, from live readings only. */
export function trailingVehicle(statuses: VehicleStatus[]): VehicleStatus | null {
  const behind = statuses.filter((s) => s.freshness === 'live' && s.gapM !== null && s.gapM < 0)
  return behind.reduce<VehicleStatus | null>((last, s) => (last && last.gapM! <= s.gapM! ? last : s), null)
}

export interface AssistantFacts {
  statuses: VehicleStatus[]
  nextStop: Stop | null
  spent: Centavos
  expenseCount: number
  myBalance: Centavos
  fuel: { liters: number; cost: Centavos } | null
}

interface Phrasing {
  nameOf: (memberId: string) => string
  cash: (amount: Centavos) => string
  clock: (at: number) => string
  distance: (metres: number) => string
}

/**
 * Takumi answers from trip data with plain functions: no model, no cost, and
 * nothing leaves the device. It is read-only and says so when data is missing.
 */
export function answer(question: string, facts: AssistantFacts, say: Phrasing): string {
  switch (topicOf(question)) {
    case 'fuel':
      return facts.fuel
        ? `Budget about ${facts.fuel.liters.toFixed(1)} L per car. With tolls, that’s around ${say.cash(facts.fuel.cost)}. Adjust the numbers under Trip.`
        : 'I need a fuel efficiency above zero to estimate that.'
    case 'last_vehicle': {
      const last = trailingVehicle(facts.statuses)
      const silent = facts.statuses.filter((s) => s.freshness !== 'live').length
      const caveat = silent > 0 ? ` I have no live position for ${silent} vehicle${silent === 1 ? '' : 's'}.` : ''
      if (!last) return `No one is known to be behind you right now.${caveat}`
      const age = Math.round((last.ageMs ?? 0) / 1000)
      return `${say.nameOf(last.vehicle.driverId)} is ${say.distance(-last.gapM!)} behind you, as of ${age} seconds ago.${caveat}`
    }
    case 'spending': {
      const balance = facts.myBalance === 0 ? 'You’re settled up.' : facts.myBalance > 0 ? `You get back ${say.cash(facts.myBalance)}.` : `You owe ${say.cash(-facts.myBalance)}.`
      return `The trip has ${say.cash(facts.spent)} in ${facts.expenseCount} expense${facts.expenseCount === 1 ? '' : 's'}. ${balance}`
    }
    case 'next_stop':
      return facts.nextStop ? `Next up is ${facts.nextStop.name} at ${say.clock(facts.nextStop.scheduledAt)}${facts.nextStop.activity ? ` for ${facts.nextStop.activity.toLowerCase()}` : ''}.` : 'There are no stops left on the itinerary.'
    case 'help':
      return 'I can check who’s behind, fuel, spending or your next stop.'
  }
}
