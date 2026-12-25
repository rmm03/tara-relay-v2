import { z } from 'zod'
import { AppError } from '@/application/errors'
import type { LatLng } from '@/domain/trip'

const HOST = 'https://api.mapbox.com'
export const lngLat = z.tuple([z.number(), z.number()]).rest(z.number())
const matches = z.object({ features: z.array(z.object({ geometry: z.object({ coordinates: lngLat }), properties: z.object({ full_address: z.string().optional(), name: z.string() }) })) })

/** One Mapbox call. Failures never include the URL, which holds the token and coordinates. */
export function mapbox(token: string, fetcher: typeof fetch = fetch) {
  async function get<T>(path: string, params: Record<string, string>, schema: z.ZodType<T>): Promise<T> {
    const url = new URL(path, HOST)
    url.search = new URLSearchParams({ ...params, access_token: token }).toString()
    let response: Response
    try {
      response = await fetcher(url, { signal: AbortSignal.timeout(12_000) })
    } catch {
      throw new AppError('NETWORK')
    }
    if (response.status === 429) throw new AppError('RATE_LIMITED')
    const parsed = response.ok ? schema.safeParse(await response.json().catch(() => null)) : null
    if (!parsed?.success) throw new AppError('UNKNOWN')
    return parsed.data
  }

  /** Finds a named place in the Philippines, preferring one close to `bias` when names repeat. */
  async function locate(query: string, bias?: LatLng): Promise<{ at: LatLng; name: string }> {
    const [match] = (await get('/search/geocode/v6/forward', { q: query, country: 'ph', limit: '1', ...(bias && { proximity: `${bias.lng},${bias.lat}` }) }, matches)).features
    if (!match) throw new AppError('INVALID_INPUT')
    const [lng, lat] = match.geometry.coordinates
    return { at: { lat, lng }, name: match.properties.full_address ?? match.properties.name }
  }
  return { get, locate }
}
