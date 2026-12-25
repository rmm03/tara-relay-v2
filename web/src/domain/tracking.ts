import type { EpochMs, PositionFix } from './trip'

export interface TrackingPolicy {
  movingIntervalMs: number
  stationaryIntervalMs: number
  staleAfterMs: number
  offlineAfterMs: number
  /** Below this a vehicle counts as stationary. */
  movingSpeedMps: number
  /** Clock skew tolerated before a timestamp is treated as implausible. */
  maxFutureSkewMs: number
}

export const DEFAULT_TRACKING_POLICY: TrackingPolicy = {
  movingIntervalMs: 5_000,
  stationaryIntervalMs: 15_000,
  staleAfterMs: 30_000,
  offlineAfterMs: 120_000,
  movingSpeedMps: 1,
  maxFutureSkewMs: 10_000,
}

export type Freshness = 'live' | 'stale' | 'offline'

/** Age uses the older of capture and receipt, so a delayed backlog never looks current. */
export function fixAgeMs(fix: Pick<PositionFix, 'capturedAt' | 'receivedAt'>, now: EpochMs): number {
  return Math.max(0, now - Math.min(fix.capturedAt, fix.receivedAt))
}

export function freshness(
  fix: Pick<PositionFix, 'capturedAt' | 'receivedAt'> | undefined,
  now: EpochMs,
  policy: TrackingPolicy = DEFAULT_TRACKING_POLICY,
): Freshness {
  if (!fix) return 'offline'
  const age = fixAgeMs(fix, now)
  if (age >= policy.offlineAfterMs) return 'offline'
  return age > policy.staleAfterMs ? 'stale' : 'live'
}

/** Whole km/h, or null when the device gave no usable reading. Zero means stopped. */
export function toKmh(speedMps: number | null | undefined): number | null {
  if (speedMps == null || !Number.isFinite(speedMps) || speedMps < 0) return null
  return Math.round(speedMps * 3.6)
}

export function isPlausibleFix(fix: PositionFix, now: EpochMs, policy: TrackingPolicy = DEFAULT_TRACKING_POLICY): boolean {
  const { location } = fix
  if (location) {
    if (!Number.isFinite(location.lat) || Math.abs(location.lat) > 90) return false
    if (!Number.isFinite(location.lng) || Math.abs(location.lng) > 180) return false
  }
  if (!Number.isFinite(fix.accuracyM) || fix.accuracyM < 0) return false
  if (!Number.isFinite(fix.capturedAt) || fix.capturedAt > now + policy.maxFutureSkewMs) return false
  return true
}

/** Newer session wins; within a session only a higher sequence is accepted. */
export function supersedes(next: PositionFix, current: PositionFix | undefined): boolean {
  if (!current) return true
  if (next.sessionId !== current.sessionId) return next.capturedAt > current.capturedAt
  return next.seq > current.seq
}

export function publishIntervalMs(speedMps: number | null, policy: TrackingPolicy = DEFAULT_TRACKING_POLICY): number {
  return (speedMps ?? 0) >= policy.movingSpeedMps ? policy.movingIntervalMs : policy.stationaryIntervalMs
}
