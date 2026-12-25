import { AppError, toAppError } from './errors'
import type { LocationReading, LocationSource, PublisherStatus } from './trip-session'
import { DEFAULT_TRACKING_POLICY, publishIntervalMs, type TrackingPolicy } from '@/domain/tracking'

interface Options {
  source: LocationSource
  /** Sends one reading. Rejects with AppError. */
  publish: (reading: LocationReading, seq: number) => Promise<void>
  onStatus: (status: PublisherStatus) => void
  /** The server ended the session, so publishing has stopped for good. */
  onEnded: () => void
  now: () => number
  policy?: TrackingPolicy
}

/**
 * Publishes at most one reading per interval and never two at once.
 * Readings are dropped, not queued: after a dead zone the convoy gets the
 * current position rather than a replay of old ones.
 */
export function startLocationPublisher({ source, publish, onStatus, onEnded, now, policy = DEFAULT_TRACKING_POLICY }: Options): () => void {
  let seq = 0
  let lastSentAt = -Infinity
  let sending = false
  let stopped = false

  const stop = () => {
    if (stopped) return
    stopped = true
    unwatch()
  }

  async function onReading(reading: LocationReading) {
    if (stopped || sending || now() - lastSentAt < publishIntervalMs(reading.speedMps, policy)) return
    sending = true
    lastSentAt = now()
    try {
      await publish(reading, ++seq)
      if (!stopped) onStatus({ kind: 'publishing' })
    } catch (error) {
      if (stopped) return
      const { code } = toAppError(error)
      if (ENDING_CODES.has(code)) {
        stop()
        onEnded()
      } else onStatus({ kind: 'problem', problem: 'network' })
    } finally {
      sending = false
    }
  }

  onStatus({ kind: 'waiting' })
  const unwatch = source.watch(onReading, (problem) => {
    if (!stopped) onStatus({ kind: 'problem', problem })
  })
  return stop
}

const ENDING_CODES: ReadonlySet<AppError['code']> = new Set<AppError['code']>(['SHARING_ENDED', 'NOT_FOUND', 'UNAUTHENTICATED'])
