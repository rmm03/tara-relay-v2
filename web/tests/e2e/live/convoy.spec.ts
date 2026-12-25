import { expect, test } from '@playwright/test'
import { addVehicle, createTrip, invite, join, openSharing, share, signIn, type Person } from './people'

const row = (viewer: Person, driver: string) => viewer.page.getByRole('main').getByRole('button', { name: new RegExp(`^${driver} `) })

test('two drivers see each other, exchange alerts, lose signal and stop sharing', async ({ browser }) => {
  const [owner, mika, carlo] = await Promise.all([signIn(browser, 'Reymark'), signIn(browser, 'Mika'), signIn(browser, 'Carlo', '/', { locationAllowed: false })])
  const tripId = await createTrip(owner)
  const code = await invite(owner)
  await Promise.all([join(mika, code), join(carlo, code)])
  await Promise.all([addVehicle(owner, 'Xpander'), addVehicle(mika, 'Montero'), addVehicle(carlo, 'Kona')])

  // A straight 20 km test route north, so gaps and arrivals can be computed.
  await owner.api('set_route', { p_trip_id: tripId, p_expected_revision: 0, p_route: { path: [{ lat: 16, lng: 120.4 }, { lat: 16.18, lng: 120.4 }], distanceM: 20_015, durationS: 1_200 } })
  await Promise.all([owner, mika, carlo].map((p) => p.tab('Home')))

  await test.step('each vehicle shows its own speed and signed gap on both phones', async () => {
    await expect(row(mika, 'Reymark')).toContainText('Not sharing')
    await owner.drive({ lat: 16.05, lng: 120.4, speed: 20 })
    await mika.drive({ lat: 16.06, lng: 120.4, speed: 0 })
    await Promise.all([share(owner), share(mika)])
    await expect(row(mika, 'Reymark')).toContainText('72 km/h')
    await expect(row(mika, 'Reymark')).toContainText('1.1 km behind')
    await expect(row(owner, 'Mika')).toContainText('0 km/h')
    await expect(row(owner, 'Mika')).toContainText('1.1 km ahead')
    await expect(row(carlo, 'Reymark')).toContainText('72 km/h') // a viewer who shares nothing
  })

  await test.step('a denied permission is explained and shares nothing', async () => {
    await openSharing(carlo)
    await carlo.page.getByRole('dialog').getByRole('button', { name: 'Share my location' }).click()
    await openSharing(carlo)
    await expect(carlo.page.getByText(/Location permission is off/)).toBeVisible()
    await carlo.page.getByRole('button', { name: 'Close' }).click()
    await expect(row(owner, 'Carlo')).toContainText('Not sharing')
  })

  await test.step('an alert arrives once and its acknowledgement returns', async () => {
    await mika.tab('Map')
    await mika.page.getByRole('button', { name: 'Alerts' }).click()
    await mika.page.getByRole('button', { name: /Fuel stop/ }).click()
    await owner.page.getByRole('button', { name: 'Notifications, 1 waiting' }).click()
    await owner.page.getByRole('button', { name: 'Got it' }).click()
    await owner.page.getByRole('button', { name: 'Close' }).click()
    await mika.tab('Connect')
    await expect(mika.page.getByText('I need to refuel')).toHaveCount(1)
    await expect(mika.page.getByText('Seen by Reymark')).toBeVisible()
  })

  await test.step('losing signal ages the marker, fails an SOS visibly, and recovers', async () => {
    await mika.context.setOffline(true)
    await expect(mika.page.getByText(/Offline. Reconnecting/)).toBeVisible()
    await mika.tab('Map')
    await mika.page.getByRole('button', { name: 'SOS', exact: true }).click()
    await mika.page.getByRole('button', { name: 'Send SOS to group' }).click()
    await expect(mika.page.getByText(/SOS was not sent/)).toBeVisible()
    await mika.page.getByRole('button', { name: 'Close' }).click()
    await expect(row(owner, 'Mika')).toContainText(/— km\/h.*Seen \d+ s ago/, { timeout: 45_000 })
    await mika.context.setOffline(false)
    await expect(mika.page.getByText(/Offline. Reconnecting/)).toBeHidden()
    await mika.drive({ lat: 16.07, lng: 120.4, speed: 10 })
    await expect(row(owner, 'Mika')).toContainText('36 km/h', { timeout: 20_000 })
    await owner.tab('Connect')
    await expect(owner.page.getByText(/SOS\. I need help/)).toHaveCount(0) // never sent on its own
    await owner.tab('Home')
  })

  await test.step('stopping clears the marker, and ending the trip stops everyone', async () => {
    await openSharing(mika)
    await mika.page.getByRole('button', { name: 'Stop sharing' }).click()
    await expect(row(owner, 'Mika')).toContainText('Not sharing')
    await owner.page.getByRole('button', { name: 'Trip settings' }).click()
    await owner.page.getByRole('button', { name: 'End trip' }).click()
    await owner.page.getByRole('dialog', { name: 'End trip' }).getByRole('button', { name: 'End trip' }).click()
    await expect(row(carlo, 'Reymark')).toContainText('Not sharing')
    await mika.tab('Map')
    await expect(mika.page.getByText('Ended')).toBeVisible()
    expect(await mika.api('get_trip_snapshot', { p_trip_id: tripId })).toMatchObject({ positions: [], sharing: [], trip: { status: 'ended' } })
  })
})
