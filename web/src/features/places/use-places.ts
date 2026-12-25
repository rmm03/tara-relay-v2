import { useMemo } from 'react'
import type { PlaceFinder } from '@/application/places'
import { useTrip } from '@/features/session/trip-context'
import { demoPlaces } from '@/infrastructure/demo/demo-places'
import { locateOnce } from '@/infrastructure/device/locate-once'
import { mapboxPlaces } from '@/infrastructure/mapbox/find-places'

/** Null when this site has no places service. */
export function usePlaces(): PlaceFinder | null {
  const { session, mapboxToken, state } = useTrip()
  const path = state.route?.path
  return useMemo(() => {
    if (session.mode === 'demo') return demoPlaces
    return mapboxToken ? mapboxPlaces({ token: mapboxToken, bias: path?.[Math.floor(path.length / 2)], whereAmI: locateOnce }) : null
  }, [session, mapboxToken, path])
}
