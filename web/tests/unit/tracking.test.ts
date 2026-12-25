import { describe, expect, it } from 'vitest'
import { convoyStatus } from '@/domain/convoy'
import { INITIAL_GAP_STATE, stepGapAlert, type GapAlertState } from '@/domain/gap-alert'
import { distanceM, progressAlongRoute } from '@/domain/route'
import { freshness, isPlausibleFix, publishIntervalMs, supersedes, toKmh } from '@/domain/tracking'
import type { PositionFix, Vehicle } from '@/domain/trip'

const NOW = 1_800_000_000_000
const fix = (over: Partial<PositionFix> = {}): PositionFix => ({
  sessionId: 's', vehicleId: 'a', seq: 1, capturedAt: NOW, receivedAt: NOW, location: null, accuracyM: 5, speedMps: 20, headingDeg: null, progressM: 0, ...over,
})
const vehicle = (id: string): Vehicle => ({ id, driverId: id, model: id, icon: 'civic.png', convoyRole: 'member' })

describe('speed', () => {
  it.each([[0, 0], [22.7777778, 82], [null, null], [undefined, null], [NaN, null], [-1, null], [Infinity, null]])('%s m/s reads as %s', (mps, kmh) => {
    expect(toKmh(mps)).toBe(kmh)
  })
  it('publishes faster while moving', () => {
    expect([publishIntervalMs(20), publishIntervalMs(0), publishIntervalMs(null)]).toEqual([5_000, 15_000, 15_000])
  })
})

describe('freshness', () => {
  it.each([[0, 'live'], [30_000, 'live'], [30_001, 'stale'], [119_999, 'stale'], [120_000, 'offline']])('%s ms old is %s', (age, expected) => {
    expect(freshness(fix({ capturedAt: NOW - age }), NOW)).toBe(expected)
  })
  it('treats a freshly received but old reading as old', () => {
    expect(freshness(fix({ capturedAt: NOW - 60_000, receivedAt: NOW }), NOW)).toBe('stale')
  })
})

describe('sample validation', () => {
  it.each([
    [{ location: { lat: 91, lng: 0 } }], [{ location: { lat: 0, lng: 181 } }], [{ location: { lat: NaN, lng: 0 } }], [{ accuracyM: -1 }], [{ capturedAt: NOW + 60_000 }],
  ])('rejects %j', (over) => expect(isPlausibleFix(fix(over), NOW)).toBe(false))
  it('ignores duplicates and out-of-order samples', () => {
    expect(supersedes(fix({ seq: 1 }), fix({ seq: 1 }))).toBe(false)
    expect(supersedes(fix({ seq: 1 }), fix({ seq: 2 }))).toBe(false)
    expect(supersedes(fix({ seq: 3 }), fix({ seq: 2 }))).toBe(true)
    expect(supersedes(fix({ sessionId: 'old', seq: 99, capturedAt: NOW - 5 }), fix())).toBe(false)
  })
})

describe('route progress', () => {
  const path = [{ lat: 16, lng: 120 }, { lat: 16.1, lng: 120 }, { lat: 16.2, lng: 120 }]
  it('places a point along the route', () => {
    expect(progressAlongRoute({ path }, { lat: 16.15, lng: 120.0001 })).toBeCloseTo(distanceM(path[0]!, { lat: 16.15, lng: 120 }), -1)
  })
  it('refuses to guess off-route or where the road doubles back', () => {
    expect(progressAlongRoute({ path }, { lat: 16.1, lng: 120.1 })).toBeNull()
    expect(progressAlongRoute({ path: [...path, path[1]!] }, { lat: 16.15, lng: 120 })).toBeNull()
  })
})

describe('convoy status', () => {
  const positions = {
    a: fix({ progressM: 38_000 }),
    b: fix({ vehicleId: 'b', progressM: 38_800, speedMps: 0 }),
    c: fix({ vehicleId: 'c', progressM: 36_800, capturedAt: NOW - 45_000 }),
  }
  const route = { revision: 1, path: [], distanceM: 76_000, durationS: 7_600 }
  const run = (connected = true) =>
    convoyStatus({ vehicles: ['a', 'b', 'c', 'd'].map(vehicle), positions, route, referenceVehicleId: 'a', now: NOW, connected })

  it('gives each vehicle its own signed gap and speed', () => {
    const [a, b, c, d] = run()
    expect(a).toMatchObject({ gapM: null, speedKmh: 72, arriveAt: NOW + 3_800_000 })
    expect(b).toMatchObject({ gapM: 800, speedKmh: 0 })
    expect(c).toMatchObject({ gapM: -1200, speedKmh: null, freshness: 'stale', arriveAt: null })
    expect(d).toMatchObject({ gapM: null, speedKmh: null, freshness: 'offline', fix: null })
  })
  it('never calls anything live while disconnected', () => {
    expect(run(false).some((s) => s.freshness === 'live' || s.speedKmh !== null)).toBe(false)
  })
})

describe('gap alert', () => {
  const play = (readings: [seconds: number, gapM: number | null][]) => {
    let state: GapAlertState = INITIAL_GAP_STATE
    return readings.flatMap(([s, gap]) => {
      const step = stepGapAlert(state, gap, s * 1000)
      state = step.state
      return step.raise ? [s] : []
    })
  }
  it('fires once after 30 seconds beyond 2 km', () => expect(play([[0, 2000], [29, 2100], [30, 2100], [60, 2500]])).toEqual([30]))
  it('resets when a car goes stale or closes up', () => {
    expect(play([[0, 2100], [20, null], [30, 2100], [59, 2100], [60, 2100]])).toEqual([60])
    expect(play([[0, 2100], [20, 1900], [31, 2100]])).toEqual([])
  })
  it('does not repeat between 1.5 and 2 km, and waits two minutes after clearing', () => {
    expect(play([[0, 2100], [30, 2100], [40, 1600], [80, 2100]])).toEqual([30])
    expect(play([[0, 2100], [30, 2100], [40, 1400], [50, 2100], [149, 2100], [150, 2100]])).toEqual([30, 150])
  })
})
