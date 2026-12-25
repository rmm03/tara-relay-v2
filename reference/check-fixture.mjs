// Run with node reference/check-fixture.mjs. Checks the sample, not your app.
import { readFileSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
const data = JSON.parse(readFileSync(new URL('./baguio.json', import.meta.url), 'utf8'))
const { vehicles, expected, trip, expenses, participants } = data
assert.equal(data.mode, 'demo')
assert.deepEqual(vehicles.map(v => Math.round(v.speedMps * 3.6)), expected.speedKmh)
assert.deepEqual(vehicles.map(v => v.progressM - vehicles[0].progressM), expected.relativeToYouM)
for (const v of vehicles) assert.ok(existsSync(new URL('./vehicles/' + v.icon, import.meta.url)), v.icon)
const liters = trip.distanceKm / trip.efficiencyKmPerL
assert.equal(Number(liters.toFixed(1)), expected.fuelLitersDisplay)
assert.equal(Math.round(liters * trip.phpPerLiter * 100) + trip.tollsCentavos, expected.fuelCentavos)
const total = expenses.reduce((sum, e) => sum + e.amountCentavos, 0)
assert.equal(total, expected.tripCentavos)
assert.equal(total / participants.length, expected.eachCentavos)
for (const id of participants) {
  const paid = expenses.filter(e => e.payer === id).reduce((v, e) => v + e.amountCentavos, 0)
  assert.equal(paid - expected.eachCentavos, expected.netCentavos[id])
}
assert.equal(Object.values(expected.netCentavos).reduce((a, b) => a + b), 0)
assert.equal(data.packing.filter(v => v.packed).length, 3)
console.log('Baguio fixture verified: vehicle files, speeds, gaps, fuel, balances and packing.')
