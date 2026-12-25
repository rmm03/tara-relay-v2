import { describe, expect, it } from 'vitest'
import { estimateFuel } from '@/domain/fuel'
import { balances, parsePesos, sharesMatch, splitEqually, suggestTransfers, totalOf } from '@/domain/money'
import { countdown, epochToZoned, nextStop, sortStops, zonedToEpoch } from '@/domain/schedule'
import type { Expense, Stop } from '@/domain/trip'
import fixture from '../../../reference/baguio.json'

const expenses: Expense[] = fixture.expenses.map((e) => ({
  id: e.id, name: e.name, category: 'Fuel', payerId: e.payer, amount: e.amountCentavos, shares: splitEqually(e.amountCentavos, fixture.participants), revision: 1,
}))
const sum = (net: Record<string, number>) => Object.values(net).reduce((a, b) => a + b, 0)

describe('wallet', () => {
  it('matches the Baguio reference ledger', () => {
    expect(totalOf(expenses)).toBe(fixture.expected.tripCentavos)
    expect(balances(expenses, [])).toEqual(fixture.expected.netCentavos)
  })
  it('moves balances only for confirmed settlements', () => {
    const paid = { id: 's', fromId: 'mika', toId: 'you', amount: 15_000 }
    expect(balances(expenses, [{ ...paid, confirmed: false }])).toEqual(fixture.expected.netCentavos)
    expect(balances(expenses, [{ ...paid, confirmed: true }])).toEqual({ you: 78_000, mika: 0, carlo: -78_000 })
  })
  it('gives leftover centavos to the first participants', () => {
    expect(splitEqually(10_000, ['a', 'b', 'c'])).toEqual({ a: 3334, b: 3333, c: 3333 })
    expect(splitEqually(1, ['a', 'b'])).toEqual({ a: 1, b: 0 })
  })
  it('stays zero-sum for awkward amounts and an excluded passenger', () => {
    const odd: Expense[] = [
      { ...expenses[0]!, amount: 9_999_999, shares: splitEqually(9_999_999, ['you', 'mika', 'carlo']) },
      { ...expenses[1]!, amount: 101, shares: splitEqually(101, ['you', 'mika']) },
    ]
    const net = balances(odd, [])
    expect(sum(net)).toBe(0)
    const cleared = suggestTransfers(net).map((t, i) => ({ ...t, id: String(i), confirmed: true }))
    expect(Object.values(balances(odd, cleared)).every((v) => v === 0)).toBe(true)
  })
  it('validates custom shares exactly', () => {
    expect(sharesMatch(100, { a: 100, b: 0 })).toBe(true)
    expect(sharesMatch(100, { a: 99 })).toBe(false)
    expect(sharesMatch(100, { a: 101, b: -1 })).toBe(false)
    expect(sharesMatch(0, {})).toBe(false)
  })
  it('refuses empty or non-positive splits', () => {
    expect(() => splitEqually(100, [])).toThrow()
    expect(() => splitEqually(0, ['a'])).toThrow()
  })
  it.each([['1,800.50', 180_050], ['₱90', 9_000], ['0.1', 10], ['19.99', 1_999], ['1.234', null], ['-5', null], ['abc', null], ['', null]])('parses %s', (text, value) => {
    expect(parsePesos(text)).toBe(value)
  })
})

describe('fuel', () => {
  const { distanceKm, efficiencyKmPerL, phpPerLiter, tollsCentavos } = fixture.trip
  const base = { distanceKm, kmPerLiter: efficiencyKmPerL, pricePerLiter: phpPerLiter * 100, tolls: tollsCentavos }
  it('matches the reference estimate using unrounded liters', () => {
    const estimate = estimateFuel(base)!
    expect(estimate.cost).toBe(fixture.expected.fuelCentavos)
    expect(Number(estimate.liters.toFixed(1))).toBe(fixture.expected.fuelLitersDisplay)
  })
  it.each([0, -1, NaN])('rejects efficiency of %s', (kmPerLiter) => expect(estimateFuel({ ...base, kmPerLiter })).toBeNull())
})

describe('schedule', () => {
  const stop = (id: string, local: string, visited = false): Stop => ({ id, name: id, activity: '', visited, revision: 1, scheduledAt: zonedToEpoch(local, 'Asia/Manila')! })
  it('orders overnight stops by date, not clock time', () => {
    const stops = [stop('dawn', '2026-04-19T01:00'), stop('dinner', '2026-04-18T22:00', true)]
    expect(sortStops(stops).map((s) => s.id)).toEqual(['dinner', 'dawn'])
    expect(nextStop(stops)?.id).toBe('dawn')
    expect(nextStop([])).toBeNull()
  })
  it('converts zone wall time both ways, across daylight saving', () => {
    expect(zonedToEpoch('2026-04-18T08:15', 'Asia/Manila')).toBe(Date.UTC(2026, 3, 18, 0, 15))
    for (const local of ['2026-03-08T01:30', '2026-03-08T03:30', '2026-07-01T12:00']) {
      expect(epochToZoned(zonedToEpoch(local, 'America/New_York')!, 'America/New_York')).toBe(local)
    }
    expect(zonedToEpoch('tomorrow', 'Asia/Manila')).toBeNull()
  })
  it('counts down across midnight', () => {
    const at = (local: string) => zonedToEpoch(local, 'Asia/Manila')!
    expect(countdown(at('2026-04-19T00:10'), at('2026-04-18T23:50'))).toEqual({ days: 0, hours: 0, minutes: 20 })
    expect(countdown(at('2026-04-18T00:00'), at('2026-04-18T00:01'))).toBeNull()
  })
})
