import { AppError } from '@/application/errors'
import type { LocationSource } from '@/application/trip-session'
import type { LatLng } from '@/domain/trip'
import { browserLocation } from './browser-location'

/** One reading, then stops watching. Unrelated to sharing with the trip. */
export function locateOnce(source: LocationSource = browserLocation): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    let stop: (() => void) | null = null
    let done = false
    const finish = (settle: () => void) => {
      if (done) return
      done = true
      stop?.()
      settle()
    }
    stop = source.watch(
      ({ location }) => finish(() => resolve(location)),
      (problem) => finish(() => reject(new AppError(problem === 'denied' ? 'LOCATION_DENIED' : 'LOCATION_UNAVAILABLE'))),
    )
    if (done) stop()
  })
}
