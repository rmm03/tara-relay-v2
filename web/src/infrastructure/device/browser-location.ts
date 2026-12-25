import type { LocationSource } from '@/application/trip-session'

const finite = (value: number | null) => (value !== null && Number.isFinite(value) ? value : null)

/** Foreground only: browsers pause this when the screen locks. */
export const browserLocation: LocationSource = {
  watch(onReading, onProblem) {
    if (!('geolocation' in navigator)) {
      onProblem('unsupported')
      return () => {}
    }
    const id = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) =>
        onReading({ location: { lat: coords.latitude, lng: coords.longitude }, accuracyM: coords.accuracy, speedMps: finite(coords.speed), headingDeg: finite(coords.heading), capturedAt: timestamp }),
      (error) => onProblem(error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: true, maximumAge: 2_000, timeout: 20_000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  },
}
