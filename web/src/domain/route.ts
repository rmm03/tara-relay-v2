import type { LatLng, Route } from './trip'

const EARTH_RADIUS_M = 6_371_000
const rad = (deg: number) => (deg * Math.PI) / 180

export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** A fix further than this from the route cannot be placed on it. */
export const MAX_ROUTE_OFFSET_M = 250
/** Two equally good matches further apart than this mean the road doubles back. */
const AMBIGUOUS_SPREAD_M = 1_000

/**
 * Metres travelled along the route, or null when the match is uncertain.
 * Returning null matters: a wrong "ahead" or "behind" is worse than none.
 */
export function progressAlongRoute(route: Pick<Route, 'path'>, point: LatLng, accuracyM = 0): number | null {
  const candidates: { offset: number; progress: number }[] = []
  let travelled = 0
  for (let i = 1; i < route.path.length; i++) {
    const start = route.path[i - 1]!
    const end = route.path[i]!
    const length = distanceM(start, end)
    // A flat projection is accurate at the length of one route segment.
    const scale = Math.cos(rad(start.lat))
    const ex = (end.lng - start.lng) * scale
    const ey = end.lat - start.lat
    const px = (point.lng - start.lng) * scale
    const py = point.lat - start.lat
    const lengthSq = ex * ex + ey * ey
    const t = lengthSq === 0 ? 0 : Math.min(1, Math.max(0, (px * ex + py * ey) / lengthSq))
    const nearest = { lat: start.lat + (end.lat - start.lat) * t, lng: start.lng + (end.lng - start.lng) * t }
    candidates.push({ offset: distanceM(point, nearest), progress: travelled + length * t })
    travelled += length
  }
  const best = candidates.reduce<(typeof candidates)[number] | null>((a, b) => (a && a.offset <= b.offset ? a : b), null)
  if (!best || best.offset > MAX_ROUTE_OFFSET_M) return null
  const tolerance = Math.max(20, accuracyM)
  const ambiguous = candidates.some(
    (c) => c.offset <= best.offset + tolerance && Math.abs(c.progress - best.progress) > AMBIGUOUS_SPREAD_M,
  )
  return ambiguous ? null : best.progress
}

/** Seconds left at the route's average pace. Null when the route has no usable pace. */
export function remainingSeconds(route: Pick<Route, 'distanceM' | 'durationS'>, progressM: number): number | null {
  if (route.distanceM <= 0 || route.durationS <= 0) return null
  return Math.max(0, 1 - progressM / route.distanceM) * route.durationS
}
