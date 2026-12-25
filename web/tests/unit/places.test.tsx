import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LocationProblem, LocationReading, LocationSource } from '@/application/trip-session'
import { useWakeLock } from '@/hooks/use-wake-lock'
import { locateOnce } from '@/infrastructure/device/locate-once'
import { mapboxPlaces } from '@/infrastructure/mapbox/find-places'

afterEach(cleanup)

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const poi = (id: string, lng: number, extra = {}) => ({ geometry: { coordinates: [lng, 16] }, properties: { mapbox_id: id, name: id, full_address: `${id} Road`, ...extra } })
function finder(features: unknown, status = 200) {
  const urls: URL[] = []
  const fetcher = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    urls.push(url)
    if (url.pathname.includes('geocode')) return json({ features: url.searchParams.get('q') === 'Nowhere' ? [] : [{ geometry: { coordinates: [120.5, 16] }, properties: { name: 'Rosario', full_address: 'Rosario, La Union' } }] })
    return json({ features }, status)
  }) as typeof fetch
  return { urls, places: mapboxPlaces({ token: 'pk.x', bias: { lat: 16.2, lng: 120.4 }, whereAmI: async () => ({ lat: 16.123456, lng: 120.654321 }), fetcher }) }
}

describe('nearby places', () => {
  it('lists open places nearest first and names the town it searched', async () => {
    const { places, urls } = finder([poi('far', 120.6), poi('near', 120.51, { metadata: { phone: '+63 74 123' } }), poi('shut', 120.501, { operational_status: 'closed' })])
    const result = await places.find('fuel', { name: 'Rosario' })
    expect(result.near).toBe('Rosario, La Union')
    expect(result.places.map((p) => [p.name, p.phone, Math.round(p.distanceM / 100)])).toEqual([['near', '+63 74 123', 11], ['far', null, 107]])
    expect(urls[0]!.searchParams.get('proximity')).toBe('120.4,16.2') // the trip decides between towns that share a name
    expect(urls[1]!.pathname).toMatch(/category\/gas_station$/)
  })
  it('sends only a rounded position, and no place name, when searching around the person', async () => {
    const { places, urls } = finder([])
    expect(await places.find('hospital', 'me')).toEqual({ near: 'your location', places: [] })
    expect(urls).toHaveLength(1)
    expect(urls[0]!.searchParams.get('proximity')).toBe('120.654,16.123')
    expect(urls[0]!.href).not.toMatch(/16\.1234|120\.6543/)
  })
  it('explains an unknown town, a rate limit and a broken answer', async () => {
    await expect(finder([]).places.find('food', { name: 'Nowhere' })).rejects.toMatchObject({ code: 'INVALID_INPUT' })
    await expect(finder([], 429).places.find('food', 'me')).rejects.toMatchObject({ code: 'RATE_LIMITED' })
    await expect(finder('nonsense').places.find('food', 'me')).rejects.toMatchObject({ code: 'UNKNOWN' })
  })
})

describe('one-off location', () => {
  const stop = vi.fn()
  const source = (act: (reading: (r: LocationReading) => void, problem: (p: LocationProblem) => void) => void): LocationSource => ({ watch: (r, p) => { act(r, p); return stop } })
  const reading = { location: { lat: 1, lng: 2 }, accuracyM: 5, speedMps: null, headingDeg: null, capturedAt: 0 }
  it('stops the device after one reading or a refusal', async () => {
    await expect(locateOnce(source((r) => setTimeout(() => { r(reading); r(reading) })))).resolves.toEqual({ lat: 1, lng: 2 })
    expect(stop).toHaveBeenCalledTimes(1)
    await expect(locateOnce(source((_, p) => p('denied')))).rejects.toMatchObject({ code: 'LOCATION_DENIED' })
    expect(stop).toHaveBeenCalledTimes(2)
  })
})

describe('screen lock while sharing', () => {
  afterEach(() => { Reflect.deleteProperty(navigator, 'wakeLock') })
  const flush = () => new Promise((r) => setTimeout(r))
  it('holds the screen only while sharing, and again after the app returns', async () => {
    const locks: { released: boolean; release: () => Promise<void> }[] = []
    const request = vi.fn(async () => { const lock = { released: false, release: async () => { lock.released = true } }; locks.push(lock); return lock })
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
    const { rerender } = renderHook(({ on }) => useWakeLock(on), { initialProps: { on: false } })
    expect(request).not.toHaveBeenCalled()
    rerender({ on: true }); await flush()
    locks[0]!.released = true // what the browser does when the page is hidden
    document.dispatchEvent(new Event('visibilitychange')); await flush()
    expect(request).toHaveBeenCalledTimes(2)
    rerender({ on: false }); await flush()
    expect(locks[1]!.released).toBe(true)
  })
  it('does nothing harmful when the browser refuses or lacks it', async () => {
    renderHook(() => useWakeLock(true))
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { throw new DOMException('no') } }, configurable: true })
    renderHook(() => useWakeLock(true)); await flush()
  })
})
