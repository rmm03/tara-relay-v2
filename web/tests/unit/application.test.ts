import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/application/errors'
import { startLocationPublisher } from '@/application/location-publisher'
import type { LocationProblem, LocationReading, LocationSource } from '@/application/trip-session'
import { readEnv } from '@/config/env'
import { answer, topicOf, trailingVehicle } from '@/domain/assistant'
import { convoyStatus } from '@/domain/convoy'
import { balances, totalOf } from '@/domain/money'
import { nextStop } from '@/domain/schedule'
import { createDemoSession } from '@/infrastructure/demo/demo-session'
import { DEMO_START } from '@/infrastructure/demo/fixture'
import { planRoute } from '@/infrastructure/mapbox/plan-route'
import { mapFailure } from '@/infrastructure/supabase/client'
import { parseSnapshot } from '@/infrastructure/supabase/snapshot'
import { formatCash, formatClock, formatDistance, formatGap } from '@/lib/format'
import demoCopy from '@/infrastructure/demo/baguio.json'
import reference from '../../../reference/baguio.json'

describe('location publisher', () => {
  let time: number
  let emit: (over?: Partial<LocationReading>) => void
  let problem: (p: LocationProblem) => void
  const unwatch = vi.fn()
  const source: LocationSource = {
    watch(onReading, onProblem) {
      emit = (over) => onReading({ location: { lat: 16, lng: 120 }, accuracyM: 5, speedMps: 20, headingDeg: null, capturedAt: time, ...over })
      problem = onProblem
      return unwatch
    },
  }
  const publish = vi.fn<(r: LocationReading, seq: number) => Promise<void>>()
  const onStatus = vi.fn()
  const onEnded = vi.fn()
  const flush = () => new Promise((r) => setTimeout(r))
  const start = () => startLocationPublisher({ source, publish, onStatus, onEnded, now: () => time })
  beforeEach(() => { time = 0; vi.clearAllMocks(); publish.mockReset().mockResolvedValue() })

  it('sends every 5 s moving and every 15 s stopped', async () => {
    start()
    for (time = 0; time <= 30_000; time += 1_000) { emit({ speedMps: time < 15_000 ? 20 : 0 }); await flush() }
    // 0, 5, 10 while moving; then 25 once stationary.
    expect(publish.mock.calls.map(([r, seq]) => [r.capturedAt, seq])).toEqual([[0, 1], [5_000, 2], [10_000, 3], [25_000, 4]])
  })
  it('drops readings during an outage and then sends only the current one', async () => {
    start()
    publish.mockRejectedValueOnce(new AppError('NETWORK'))
    emit(); await flush()
    expect(onStatus).toHaveBeenLastCalledWith({ kind: 'problem', problem: 'network' })
    time = 60_000
    emit({ location: { lat: 17, lng: 120 } }); await flush()
    expect(publish).toHaveBeenCalledTimes(2)
    expect(publish.mock.lastCall![0]).toMatchObject({ location: { lat: 17 }, capturedAt: 60_000 })
    expect(onStatus).toHaveBeenLastCalledWith({ kind: 'publishing' })
  })
  it('stops the device when the server ends the session', async () => {
    start()
    publish.mockRejectedValueOnce(new AppError('SHARING_ENDED'))
    emit(); await flush()
    expect(unwatch).toHaveBeenCalledOnce()
    expect(onEnded).toHaveBeenCalledOnce()
  })
  it('reports a denied permission and sends nothing after stop', async () => {
    const stop = start()
    problem('denied')
    expect(onStatus).toHaveBeenLastCalledWith({ kind: 'problem', problem: 'denied' })
    stop()
    emit(); await flush()
    expect(publish).not.toHaveBeenCalled()
  })
})

describe('demo trip', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  function open(storage: Storage | null = null) {
    let elapsed = 0
    const session = createDemoSession({ elapsed: () => elapsed, storage })
    const state = () => session.getView().state!
    const convoy = () => convoyStatus({ vehicles: state().vehicles, positions: state().positions, route: state().route, referenceVehicleId: 'v1', now: session.now(), connected: session.getView().connection === 'online' })
    const wait = (ms: number) => { for (let t = 0; t < ms; t += 500) { elapsed += 500; vi.advanceTimersByTime(500) } }
    return { session, state, convoy, wait }
  }

  it('ships the same fixture as the reference', () => expect(demoCopy).toEqual(reference))
  it('opens on the reference speeds, gaps and arrivals', () => {
    const { convoy } = open()
    expect(convoy().map((s) => s.speedKmh)).toEqual(reference.expected.speedKmh)
    expect(convoy().map((s) => formatGap(s.gapM))).toEqual(['Distance unknown', '0.8 km ahead', '1.2 km behind'])
    expect(convoy().map((s) => formatClock(s.arriveAt!, 'Asia/Manila'))).toEqual(['9:42 AM', '9:40 AM', '9:45 AM'])
  })
  it('varies each speed independently and holds arrivals steady', () => {
    const { convoy, wait } = open()
    const seen = Array.from({ length: 6 }, () => { wait(3_000); return convoy().map((s) => s.speedKmh!) })
    const offsets = new Set(seen.map(([a, b]) => b! - a!))
    expect(offsets.size).toBeGreaterThan(1)
    wait(600_000)
    expect(formatClock(convoy()[0]!.arriveAt!, 'Asia/Manila')).toBe('9:42 AM')
  })
  it('shows no speeds offline, drops cars after two minutes, then recovers', () => {
    const { session, convoy, wait } = open()
    session.simulation!.setOffline(true)
    expect(convoy().every((s) => s.speedKmh === null && s.freshness === 'stale')).toBe(true)
    wait(120_000)
    expect(convoy().every((s) => s.freshness === 'offline')).toBe(true)
    session.simulation!.setOffline(false)
    expect(convoy().every((s) => s.speedKmh !== null)).toBe(true)
  })
  it('posts one alert for repeated sends, then a crew member acknowledges', async () => {
    const { session, state, wait } = open()
    const alert = { id: 'x', text: 'I need to refuel', alert: 'fuel' as const, composedAt: session.now() }
    await session.chat.send(alert); await session.chat.send(alert)
    expect(state().messages.filter((m) => m.alert === 'fuel')).toHaveLength(1)
    wait(2_000)
    expect(state().messages.at(-1)!.acknowledgedBy).toEqual(['mika'])
  })
  it('refuses changes while offline', async () => {
    const { session } = open()
    session.simulation!.setOffline(true)
    await expect(session.chat.send({ id: 'x', text: 'SOS', alert: 'sos', composedAt: 0 })).rejects.toMatchObject({ code: 'NETWORK', retryable: true })
  })
  it('reports conflicting edits like the server does', async () => {
    const { session, state } = open()
    const stop = state().stops[2]!
    await session.plan.saveStop({ ...stop, visited: true }, 'a')
    await expect(session.plan.saveStop({ ...stop, name: 'Pugo' }, 'b')).rejects.toMatchObject({ code: 'CONFLICT' })
    expect(nextStop(state().stops)?.name).toBe('Baguio')
  })
  it('moves a vote from the picnic to the café', async () => {
    const { session, state } = open()
    const tally = () => state().polls[0]!.options.map((o) => Object.values(state().polls[0]!.votes).filter((v) => v === o.id).length)
    expect(tally()).toEqual([2, 0])
    await session.plan.vote('poll', 'option-0')
    expect(tally()).toEqual([3, 0])
    await session.plan.vote('poll', 'option-1')
    expect(tally()).toEqual([2, 1])
  })
  it('keeps changes across a reload and clears them on reset', async () => {
    const memory = new Map<string, string>()
    const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) } as unknown as Storage
    const first = open(storage)
    await first.session.plan.savePackingItem({ ...first.state().packing[3]!, packed: true }, 'a')
    const second = open(storage)
    expect(second.state().packing.filter((p) => p.packed)).toHaveLength(4)
    second.session.simulation!.reset()
    expect(second.state().packing.filter((p) => p.packed)).toHaveLength(3)
  })
  it('pausing my sharing removes only my position', async () => {
    const { session, state } = open()
    await session.convoy.stopSharing()
    expect(Object.keys(state().positions)).toEqual(['v2', 'v3'])
    expect(session.now()).toBe(DEMO_START)
  })
})

describe('Takumi', () => {
  const session = createDemoSession({ elapsed: () => 0 })
  const state = session.getView().state!
  session.close()
  const statuses = convoyStatus({ vehicles: state.vehicles, positions: state.positions, route: state.route, referenceVehicleId: 'v1', now: DEMO_START, connected: true })
  const facts = { statuses, nextStop: nextStop(state.stops), spent: totalOf(state.expenses), expenseCount: 3, myBalance: balances(state.expenses, [])['you']!, fuel: { liters: 6.33, cost: 39_267 } }
  const say = { nameOf: (id: string) => state.members.find((m) => m.id === id)!.name, cash: formatCash, clock: (t: number) => formatClock(t, 'Asia/Manila'), distance: formatDistance }
  it.each([
    ['Who’s behind?', 'Carlo is 1.2 km behind you, as of 0 seconds ago.'],
    ['Fuel needed?', 'Budget about 6.3 L per car. With tolls, that’s around ₱392.67. Adjust the numbers under Trip.'],
    ['Trip spending?', 'The trip has ₱2,610 in 3 expenses. You get back ₱930.'],
    ['Next stop?', 'Next up is Rosario at 8:15 AM for fuel stop.'],
  ])('answers %s from trip data', (q, a) => expect(answer(q, facts, say)).toBe(a))
  it('admits missing positions instead of guessing', () => {
    const silent = statuses.map((s) => ({ ...s, freshness: 'stale' as const }))
    expect(trailingVehicle(silent)).toBeNull()
    expect(answer('who is last', { ...facts, statuses: silent }, say)).toContain('no live position for 3 vehicles')
  })
  it('has no way to act on a request to send an SOS', () => expect(topicOf('send an SOS and pay Mika')).toBe('help'))
})

describe('configuration', () => {
  it('reports incomplete live settings by name', () => {
    const result = readEnv({ mode: 'live' })
    expect(result.ok || result.problems.join()).toMatch(/NEXT_PUBLIC_SUPABASE_URL.*NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/)
  })
  it('refuses a secret key or secret map token in the browser', () => {
    const base = { mode: 'live', supabaseUrl: 'https://x.supabase.co', supabaseKey: 'sb_publishable_1234567890' }
    expect(readEnv(base).ok).toBe(true)
    expect(readEnv({ ...base, supabaseKey: 'sb_secret_1234567890abcdef' }).ok).toBe(false)
    expect(readEnv({ ...base, mapboxToken: 'sk.secret' }).ok).toBe(false)
  })
})

describe('server adapters', () => {
  it.each([
    [{ message: 'TRIP_ENDED', code: 'P0001' }, 400, 'TRIP_ENDED'], [{ message: 'TypeError: fetch failed' }, 0, 'NETWORK'], [{ message: 'JWT expired', code: 'PGRST301' }, 401, 'UNAUTHENTICATED'],
    [{ message: 'violates check constraint "x"', code: '23514' }, 400, 'INVALID_INPUT'], [{ message: 'boom', code: 'XX000' }, 500, 'UNKNOWN'],
  ])('maps %j', (failure, status, code) => expect(mapFailure(failure, status)).toBe(code))
  it('rejects a malformed snapshot and treats null as no access', () => {
    expect(parseSnapshot(null)).toBeNull()
    expect(() => parseSnapshot({ trip: {} })).toThrow()
  })

  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
  const place = (name: string, lng: number) => ({ features: [{ geometry: { coordinates: [lng, 16] }, properties: { name, full_address: `${name}, Philippines` } }] })
  it('turns directions into a route with latitude and longitude the right way round', async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input))
      if (url.pathname.includes('geocode')) return json(place(url.searchParams.get('q')!, url.searchParams.get('q') === 'Dagupan' ? 120.3 : 120.6))
      return json({ routes: [{ distance: 76_000, duration: 7_000, geometry: { coordinates: [[120.3, 16], [120.6, 16.4]] } }] })
    })
    const plan = await planRoute('pk.x', 'Dagupan', 'Baguio', fetcher as typeof fetch)
    expect(plan).toMatchObject({ from: 'Dagupan, Philippines', route: { path: [{ lat: 16, lng: 120.3 }, { lat: 16.4, lng: 120.6 }], distanceM: 76_000 } })
    expect(fetcher).toHaveBeenCalledTimes(3)
  })
  it('explains an unknown place and a dead connection', async () => {
    await expect(planRoute('pk.x', 'a', 'b', (async () => json({ features: [] })) as typeof fetch)).rejects.toMatchObject({ code: 'INVALID_INPUT' })
    await expect(planRoute('pk.x', 'a', 'b', (async () => { throw new TypeError() }) as typeof fetch)).rejects.toMatchObject({ code: 'NETWORK' })
  })
})
