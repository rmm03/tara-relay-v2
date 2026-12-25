import type { EpochMs } from './trip'

export interface GapAlertPolicy {
  triggerM: number
  clearM: number
  sustainMs: number
  cooldownMs: number
}

export const DEFAULT_GAP_POLICY: GapAlertPolicy = {
  triggerM: 2_000,
  clearM: 1_500,
  sustainMs: 30_000,
  cooldownMs: 120_000,
}

export interface GapAlertState {
  wideSince: EpochMs | null
  alerting: boolean
  lastAlertAt: EpochMs | null
}

export const INITIAL_GAP_STATE: GapAlertState = { wideSince: null, alerting: false, lastAlertAt: null }

/**
 * Advances the trailing-gap alert by one reading.
 * Pass `gapM: null` when either car is stale or unplaced: that resets the timer.
 */
export function stepGapAlert(
  state: GapAlertState,
  gapM: number | null,
  now: EpochMs,
  policy: GapAlertPolicy = DEFAULT_GAP_POLICY,
): { state: GapAlertState; raise: boolean } {
  if (gapM === null) return { state: { ...state, wideSince: null }, raise: false }
  if (gapM < policy.clearM) return { state: { ...state, wideSince: null, alerting: false }, raise: false }
  if (state.alerting) return { state, raise: false }
  if (gapM < policy.triggerM) return { state: { ...state, wideSince: null }, raise: false }

  const wideSince = state.wideSince ?? now
  const sustained = now - wideSince >= policy.sustainMs
  const cooledDown = state.lastAlertAt === null || now - state.lastAlertAt >= policy.cooldownMs
  if (!sustained || !cooledDown) return { state: { ...state, wideSince }, raise: false }
  return { state: { wideSince, alerting: true, lastAlertAt: now }, raise: true }
}
