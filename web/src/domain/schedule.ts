import type { EpochMs, Stop } from './trip'

export const sortStops = (stops: Stop[]): Stop[] => [...stops].sort((a, b) => a.scheduledAt - b.scheduledAt)

export const nextStop = (stops: Stop[]): Stop | null => sortStops(stops).find((s) => !s.visited) ?? null

/** Offset of a zone from UTC at an instant, in ms. */
function zoneOffsetMs(at: EpochMs, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(at)
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value)
  return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')) - Math.floor(at / 1000) * 1000
}

/** Converts "2026-04-18T08:15" as read on a wall clock in `timeZone` to UTC. Null when malformed. */
export function zonedToEpoch(local: string, timeZone: string): EpochMs | null {
  const asUtc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local) ? Date.parse(`${local}:00Z`) : NaN
  if (Number.isNaN(asUtc)) return null
  const guess = asUtc - zoneOffsetMs(asUtc, timeZone)
  return asUtc - zoneOffsetMs(guess, timeZone)
}

/** Inverse of `zonedToEpoch`, in the format a datetime-local input expects. */
export function epochToZoned(at: EpochMs, timeZone: string): string {
  return new Date(at + zoneOffsetMs(at, timeZone)).toISOString().slice(0, 16)
}

export function countdown(target: EpochMs, now: EpochMs): { days: number; hours: number; minutes: number } | null {
  const minutes = Math.floor((target - now) / 60_000)
  if (minutes < 0) return null
  return { days: Math.floor(minutes / 1440), hours: Math.floor((minutes % 1440) / 60), minutes: minutes % 60 }
}
