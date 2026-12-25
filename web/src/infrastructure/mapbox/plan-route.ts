import { z } from 'zod'
import { AppError } from '@/application/errors'
import type { PlannedRoute } from '@/application/trip-session'
import type { LatLng } from '@/domain/trip'

const lngLat = z.tuple([z.number(), z.number()]).rest(z.number())
const places = z.object({ features: z.array(z.object({ geometry: z.object({ coordinates: lngLat }), properties: z.object({ full_address: z.string().optional(), name: z.string() }) })) })
const directions = z.object({ routes: z.array(z.object({ distance: z.number(), duration: z.number(), geometry: z.object({ coordinates: z.array(lngLat) }) })) })

export interface RouteProposal {
  route: PlannedRoute
  /** What the provider understood, for the organizer to check. */
  from: string
  to: string
}

async function get<T>(url: URL, schema: z.ZodType<T>, fetcher: typeof fetch): Promise<T> {
  let response: Response
  try {
    response = await fetcher(url, { signal: AbortSignal.timeout(12_000) })
  } catch {
    throw new AppError('NETWORK')
  }
  if (response.status === 429) throw new AppError('RATE_LIMITED')
  const parsed = response.ok ? schema.safeParse(await response.json()) : null
  if (!parsed?.success) throw new AppError('UNKNOWN')
  return parsed.data
}

/** Three requests per planned trip, made only when the organizer asks. */
export async function planRoute(token: string, origin: string, destination: string, fetcher: typeof fetch = fetch): Promise<RouteProposal> {
  async function locate(query: string): Promise<{ at: LatLng; name: string }> {
    const url = new URL('https://api.mapbox.com/search/geocode/v6/forward')
    url.search = new URLSearchParams({ q: query, country: 'ph', limit: '1', access_token: token }).toString()
    const [match] = (await get(url, places, fetcher)).features
    if (!match) throw new AppError('INVALID_INPUT')
    const [lng, lat] = match.geometry.coordinates
    return { at: { lat, lng }, name: match.properties.full_address ?? match.properties.name }
  }
  const [from, to] = await Promise.all([locate(origin), locate(destination)])
  const url = new URL(`https://api.mapbox.com/directions/v5/mapbox/driving/${from.at.lng},${from.at.lat};${to.at.lng},${to.at.lat}`)
  url.search = new URLSearchParams({ geometries: 'geojson', overview: 'full', access_token: token }).toString()
  const [best] = (await get(url, directions, fetcher)).routes
  if (!best) throw new AppError('INVALID_INPUT')
  return {
    from: from.name,
    to: to.name,
    route: { path: best.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })), distanceM: best.distance, durationS: best.duration },
  }
}
