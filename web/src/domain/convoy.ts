import { progressAlongRoute, remainingSeconds } from './route'
import { DEFAULT_TRACKING_POLICY, fixAgeMs, freshness, toKmh, type Freshness, type TrackingPolicy } from './tracking'
import type { EpochMs, Id, PositionFix, Route, Vehicle } from './trip'

export interface VehicleStatus {
  vehicle: Vehicle
  fix: PositionFix | null
  freshness: Freshness
  ageMs: number | null
  /** Only present for a live fix. */
  speedKmh: number | null
  /** Signed: positive is ahead of the reference vehicle. Null when unknown. */
  gapM: number | null
  arriveAt: EpochMs | null
}

interface ConvoyInput {
  vehicles: Vehicle[]
  positions: Record<Id, PositionFix>
  route: Route | null
  referenceVehicleId: Id | null
  now: EpochMs
  /** False while this device is disconnected: nothing it holds can be called live. */
  connected: boolean
  policy?: TrackingPolicy
}

/** Matching a point to a long route is the costly step, and status is recomputed every second. */
const matched = new WeakMap<PositionFix, { route: Route; progress: number | null }>()

function matchToRoute(route: Route, fix: PositionFix): number | null {
  if (!fix.location) return null
  const known = matched.get(fix)
  if (known?.route === route) return known.progress
  const progress = progressAlongRoute(route, fix.location, fix.accuracyM)
  matched.set(fix, { route, progress })
  return progress
}

export function convoyStatus(input: ConvoyInput): VehicleStatus[] {
  const { vehicles, positions, route, referenceVehicleId, now, connected, policy = DEFAULT_TRACKING_POLICY } = input

  const progressOf = (fix: PositionFix | undefined): number | null => {
    if (!fix || freshness(fix, now, policy) === 'offline') return null
    if (fix.progressM !== null) return fix.progressM
    return route ? matchToRoute(route, fix) : null
  }
  const reference = referenceVehicleId ? progressOf(positions[referenceVehicleId]) : null

  return vehicles.map((vehicle) => {
    const fix = positions[vehicle.id]
    const state = freshness(fix, now, policy)
    const shown: Freshness = state === 'live' && !connected ? 'stale' : state
    const progress = progressOf(fix)
    const remaining = shown === 'live' && route && progress !== null ? remainingSeconds(route, progress) : null
    return {
      vehicle,
      fix: state === 'offline' ? null : (fix ?? null),
      freshness: shown,
      ageMs: fix ? fixAgeMs(fix, now) : null,
      speedKmh: shown === 'live' ? toKmh(fix?.speedMps) : null,
      gapM: vehicle.id === referenceVehicleId || progress === null || reference === null ? null : progress - reference,
      arriveAt: remaining === null ? null : now + remaining * 1000,
    }
  })
}
