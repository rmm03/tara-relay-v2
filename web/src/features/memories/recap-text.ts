import type { TripState } from '@/application/trip-session'
import { totalOf } from '@/domain/money'
import type { Stop } from '@/domain/trip'
import { formatCash } from '@/lib/format'

/** Distance is the plan, and says so: the app does not measure what was driven. */
export function recapText({ trip, vehicles, expenses }: Pick<TripState, 'trip' | 'vehicles' | 'expenses'>, stops: Stop[], spending: boolean): string {
  return [
    trip.name,
    `${trip.origin} to ${trip.destination} · ${trip.distanceKm} km planned`,
    vehicles.length > 0 && `${vehicles.length} vehicle${vehicles.length === 1 ? '' : 's'}`,
    stops.length > 0 && `Stops: ${stops.map((s) => s.name).join(', ')}`,
    spending && `${formatCash(totalOf(expenses))} spent`,
  ].filter(Boolean).join('\n')
}
