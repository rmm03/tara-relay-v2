import type { BackgroundGeolocationPlugin } from '@capacitor-community/background-geolocation'
import { registerPlugin } from '@capacitor/core'
import type { LocationSource } from '@/application/trip-session'

const plugin = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation')

function source(options: { backgroundTitle: string; backgroundMessage: string } | null): LocationSource {
  return {
    watch(onReading, onProblem) {
      let stopped = false
      const added = plugin.addWatcher({ ...options, requestPermissions: true, stale: false, distanceFilter: 0 }, (position, error) => {
        if (stopped) return
        if (error || !position) return onProblem(error?.code === 'NOT_AUTHORIZED' ? 'denied' : 'unavailable')
        onReading({
          location: { lat: position.latitude, lng: position.longitude }, accuracyM: position.accuracy,
          speedMps: position.speed, headingDeg: position.bearing, capturedAt: position.time ?? Date.now(),
        })
      })
      added.catch(() => { if (!stopped) onProblem('unavailable') })
      return () => {
        stopped = true
        // Waits for the watcher to exist: stopping early must never leave the phone tracking.
        void added.then((id) => plugin.removeWatcher({ id })).catch(() => {})
      }
    },
  }
}

/** Keeps working with the screen locked. The phone shows that it is on for as long as it runs. */
export const nativeBackgroundLocation = source({ backgroundTitle: 'Sharing your location', backgroundMessage: 'Your trip can see where you are. Open TaraRelay to stop.' })
/** Only while the app is open. */
export const nativeForegroundLocation = source(null)
