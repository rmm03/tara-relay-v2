import { z } from 'zod'
import type { Place, PlaceFinder, PlaceKind } from '@/application/places'
import { distanceM } from '@/domain/route'
import type { LatLng } from '@/domain/trip'
import { lngLat, mapbox } from './request'

/** Categories checked against real Philippine results. Mapbox lists no public restrooms there. */
const CATEGORY: Record<PlaceKind, string> = { fuel: 'gas_station', food: 'restaurant', coffee: 'cafe', repair: 'auto_repair', hospital: 'hospital', police: 'police_station' }
export const SEARCH_RADIUS_KM = 15
const RADIUS_DEG = SEARCH_RADIUS_KM / 111

const results = z.object({
  features: z.array(z.object({
    geometry: z.object({ coordinates: lngLat }),
    properties: z.object({
      mapbox_id: z.string(), name: z.string(), full_address: z.string().optional(), place_formatted: z.string().optional(),
      operational_status: z.string().optional(), metadata: z.object({ phone: z.string().optional().catch(undefined) }).optional().catch(undefined),
    }),
  })),
})

interface Options {
  token: string
  /** Prefers places near the trip when a town's name is used in several provinces. */
  bias?: LatLng
  whereAmI: () => Promise<LatLng>
  fetcher?: typeof fetch
}

export function mapboxPlaces({ token, bias, whereAmI, fetcher }: Options): PlaceFinder {
  const { get, locate } = mapbox(token, fetcher)
  // About 100 m: enough to find a gas station without handing over an exact position.
  const coarse = ({ lat, lng }: LatLng) => ({ lat: Number(lat.toFixed(3)), lng: Number(lng.toFixed(3)) })
  return {
    simulated: false,
    async find(kind, near) {
      const from = near === 'me' ? { at: coarse(await whereAmI()), name: 'your location' } : await locate(near.name, bias)
      const { lat, lng } = from.at
      const { features } = await get(`/search/searchbox/v1/category/${CATEGORY[kind]}`, {
        proximity: `${lng},${lat}`, bbox: [lng - RADIUS_DEG, lat - RADIUS_DEG, lng + RADIUS_DEG, lat + RADIUS_DEG].map((n) => n.toFixed(4)).join(','), country: 'ph', language: 'en', limit: '10',
      }, results)
      const places = features
        .filter((f) => f.properties.operational_status !== 'closed')
        .map(({ geometry, properties: p }): Place => {
          const location = { lat: geometry.coordinates[1], lng: geometry.coordinates[0] }
          return { id: p.mapbox_id, name: p.name, address: p.full_address ?? p.place_formatted ?? '', phone: p.metadata?.phone ?? null, location, distanceM: distanceM(from.at, location) }
        })
        .sort((a, b) => a.distanceM - b.distanceM)
      return { near: from.name, places }
    },
  }
}
