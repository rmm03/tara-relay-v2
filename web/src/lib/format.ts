import type { Centavos, EpochMs } from '@/domain/trip'

const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 0, maximumFractionDigits: 2 })
/** Whole pesos drop the decimals; otherwise always two digits. */
export const formatCash = (amount: Centavos) =>
  amount % 100 === 0 ? peso.format(amount / 100) : (amount / 100).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' })

export const formatClock = (at: EpochMs, timeZone: string) =>
  // Rounded to the nearest minute, so an arrival 4 seconds before 9:42 does not read 9:41.
  new Date(Math.round(at / 60_000) * 60_000).toLocaleTimeString('en-US', { timeZone, hour: 'numeric', minute: '2-digit' })

export const formatDay = (at: EpochMs, timeZone: string) => new Date(at).toLocaleDateString('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric' })

export const formatDistance = (metres: number) => (metres < 950 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1)} km`)

export function formatGap(gapM: number | null): string {
  if (gapM === null) return 'Distance unknown'
  if (Math.abs(gapM) < 50) return 'With you'
  // The convoy view always compares in kilometres, so 800 m reads 0.8 km.
  return `${(Math.abs(gapM) / 1000).toFixed(1)} km ${gapM > 0 ? 'ahead' : 'behind'}`
}

export function formatAge(ms: number): string {
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return `${seconds} s ago`
  return seconds < 3600 ? `${Math.floor(seconds / 60)} min ago` : `${Math.floor(seconds / 3600)} hr ago`
}

export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000))
  const hours = Math.floor(minutes / 60)
  return hours > 0 ? `${hours} hr ${minutes % 60} min` : `${minutes} min`
}

export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')
