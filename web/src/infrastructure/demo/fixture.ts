import type { TripState } from '@/application/trip-session'
import { splitEqually } from '@/domain/money'
import { zonedToEpoch } from '@/domain/schedule'
import type { ConvoyRole, ExpenseCategory, PackingCategory } from '@/domain/trip'
import baguio from './baguio.json'

const DAY = '2026-04-18'
const ZONE = baguio.trip.timeZone
const at = (time: string) => zonedToEpoch(`${DAY}T${time}`, ZONE)!

export const DEMO_START = at('08:04')
export const DEMO_CODE = 'TR8264'
/** Average pace that yields the reference arrivals (09:42, 09:40, 09:45) at 08:04. */
export const DEMO_DURATION_S = 11_760
export const DEMO_SAMPLES = baguio.vehicles.map((v) => ({ vehicleId: v.id, speedMps: v.speedMps, progressM: v.progressM }))

const NAMES: Record<string, string> = { you: 'You', mika: 'Mika', carlo: 'Carlo' }
const EXPENSE_CATEGORY: Record<string, ExpenseCategory> = { e1: 'Fuel', e2: 'Food', e3: 'Other' }

export function demoState(): TripState {
  const { trip } = baguio
  const options = baguio.poll.options.map((label, i) => ({ id: `option-${i}`, label }))
  return {
    trip: {
      id: trip.id, name: trip.name, origin: trip.stops[0]!.name, destination: trip.stops.at(-1)!.name, timeZone: ZONE,
      departAt: at(trip.stops[0]!.localTime), status: 'active', revision: 1, distanceKm: trip.distanceKm,
    },
    route: { revision: 1, path: [], distanceM: trip.distanceKm * 1000, durationS: DEMO_DURATION_S },
    meId: 'you',
    members: baguio.participants.map((id) => ({ id, name: NAMES[id]!, role: id === 'you' ? 'owner' : 'member', active: true })),
    vehicles: baguio.vehicles.map((v) => ({ id: v.id, driverId: v.driver, model: v.name, icon: v.icon, convoyRole: v.role as ConvoyRole })),
    positions: {},
    sharing: baguio.vehicles.map((v) => ({ id: `demo-${v.id}`, vehicleId: v.id, expiresAt: at('20:00') })),
    stops: trip.stops.map((s) => ({ id: s.id, name: s.name, activity: s.activity, scheduledAt: at(s.localTime), visited: s.visited, revision: 1 })),
    packing: baguio.packing.map((p, i) => ({ id: `p${i}`, name: p.name, category: p.category as PackingCategory, assigneeId: p.assignee, packed: p.packed, revision: 1 })),
    polls: [{ id: 'poll', question: baguio.poll.question, options, closed: false, votes: Object.fromEntries(Object.entries(baguio.poll.initialVotes).map(([id, i]) => [id, options[i]!.id])) }],
    messages: [
      { id: 'm1', authorId: 'mika', text: 'Let’s regroup in Rosario.', alert: null, sentAt: at('07:58'), acknowledgedBy: [] },
      { id: 'm2', authorId: 'carlo', text: 'Sounds good. I’ll follow the convoy.', alert: null, sentAt: at('07:59'), acknowledgedBy: [] },
    ],
    expenses: baguio.expenses.map((e) => ({ id: e.id, name: e.name, category: EXPENSE_CATEGORY[e.id]!, payerId: e.payer, amount: e.amountCentavos, shares: splitEqually(e.amountCentavos, baguio.participants), revision: 1 })),
    settlements: [],
    photos: [
      { id: 'sample-sison', authorId: 'mika', caption: 'Coffee stop', place: 'Sison', addedAt: at('07:52') },
      { id: 'sample-dagupan', authorId: 'carlo', caption: 'Ready to roll', place: 'Dagupan', addedAt: at('06:24') },
    ],
  }
}
