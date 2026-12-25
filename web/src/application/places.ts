import type { LatLng } from '@/domain/trip'

export const PLACE_KINDS = ['fuel', 'food', 'coffee', 'repair', 'hospital', 'police'] as const
export type PlaceKind = (typeof PLACE_KINDS)[number]

export interface Place {
  id: string
  name: string
  address: string
  phone: string | null
  location: LatLng
  /** Straight line from the point searched, not driving distance. */
  distanceM: number
}

/** A named place on the trip, or the device's own position, read once for this search. */
export type Near = { name: string } | 'me'

export interface NearbyResult {
  /** What the provider took the starting point to be, so a wrong town is noticed. */
  near: string
  places: Place[]
}

export interface PlaceFinder {
  readonly simulated: boolean
  /** Nearest first. */
  find(kind: PlaceKind, near: Near): Promise<NearbyResult>
}
