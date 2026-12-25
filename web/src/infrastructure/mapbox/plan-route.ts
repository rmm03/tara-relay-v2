import { z } from 'zod'
import { AppError } from '@/application/errors'
import type { PlannedRoute } from '@/application/trip-session'
import { lngLat, mapbox } from './request'

const directions = z.object({ routes: z.array(z.object({ distance: z.number(), duration: z.number(), geometry: z.object({ coordinates: z.array(lngLat) }) })) })

export interface RouteProposal {
  route: PlannedRoute
  /** What the provider understood, for the organizer to check. */
  from: string
  to: string
}

/** Three requests per planned trip, made only when the organizer asks. */
export async function planRoute(token: string, origin: string, destination: string, fetcher?: typeof fetch): Promise<RouteProposal> {
  const { get, locate } = mapbox(token, fetcher)
  const [from, to] = await Promise.all([locate(origin), locate(destination)])
  const [best] = (await get(`/directions/v5/mapbox/driving/${from.at.lng},${from.at.lat};${to.at.lng},${to.at.lat}`, { geometries: 'geojson', overview: 'full' }, directions)).routes
  if (!best) throw new AppError('INVALID_INPUT')
  return {
    from: from.name,
    to: to.name,
    route: { path: best.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })), distanceM: best.distance, durationS: best.duration },
  }
}
