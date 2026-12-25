import { expect, test } from '@playwright/test'
import { addVehicle, createTrip, invite, join, openSharing, share, signIn, type Person } from './people'

test.skip(!process.env.TEST_MAPBOX_TOKEN, 'Calls the real Mapbox service. Set TEST_MAPBOX_TOKEN to run it.')

type Point = { lat: number; lng: number }

const box = async (person: Person, name: RegExp) => {
  const bounds = await person.page.getByLabel('Convoy map').getByRole('button', { name }).boundingBox()
  expect(bounds).not.toBeNull()
  return bounds!
}

/** Counts pixels in the route's own blue, since a line hidden under the roads raises no error. */
async function routePixels({ page }: Person): Promise<number> {
  const png = (await page.screenshot()).toString('base64')
  return page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data: rgba } = context.getImageData(0, 0, image.width, image.height)
    let count = 0
    for (let i = 0; i < rgba.length; i += 4) if (Math.abs(rgba[i]! - 71) < 6 && Math.abs(rgba[i + 1]! - 117) < 6 && rgba[i + 2]! > 249) count++
    return count
  }, png)
}

test('two drivers see each other on a real planned route', async ({ browser }, info) => {
  const [owner, mika] = await Promise.all([signIn(browser, 'Reymark'), signIn(browser, 'Mika')])
  const problems: string[] = []
  for (const { name, page } of [owner, mika]) {
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`${name}: ${m.text().replace(/access_token=[^&\s]+/g, 'access_token=…')}`) })
    page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`))
  }
  const tripId = await createTrip(owner)
  await join(mika, await invite(owner))
  await Promise.all([addVehicle(owner, 'Xpander'), addVehicle(mika, 'Montero')])

  await owner.page.getByRole('button', { name: 'Plan route' }).click()
  await expect(owner.page.getByRole('button', { name: 'Use this route' })).toBeVisible()
  await owner.page.screenshot({ path: info.outputPath('proposal.png') })
  await owner.page.getByRole('button', { name: 'Use this route' }).click()
  await expect(owner.page.getByRole('button', { name: 'Use this route' })).toBeHidden()

  const snapshot = JSON.stringify(await mika.api('get_trip_snapshot', { p_trip_id: tripId }))
  const { path, distanceM } = JSON.parse(/"route":(\{.*?\]\s*[^}]*\})/.exec(snapshot)![1]!) as { path: Point[]; distanceM: number }
  console.log('route', path.length, 'points', Math.round(distanceM / 1000), 'km', 'start', path[0], 'end', path.at(-1))
  expect(distanceM).toBeGreaterThan(50_000)
  expect(distanceM).toBeLessThan(120_000)

  const at = (share: number) => path[Math.floor(path.length * share)]!
  await owner.drive({ ...at(0.4), speed: 20 })
  await mika.drive({ ...at(0.42), speed: 15 })
  await Promise.all([share(owner), share(mika)])
  for (const viewer of [owner, mika]) {
    const map = viewer.page.getByLabel('Convoy map')
    // Markers can exist while the map itself has collapsed, so check what is really on screen.
    expect((await map.locator('canvas').boundingBox())!.height).toBeGreaterThan(300)
    await expect(map.getByRole('button', { name: /72 km\/h/ })).toBeInViewport({ ratio: 1 })
    await expect(map.getByRole('button', { name: /54 km\/h/ })).toBeInViewport({ ratio: 1 })
    await expect(viewer.page.getByText('Live', { exact: true })).toBeVisible()
  }
  await owner.page.waitForTimeout(3_000) // tiles and camera
  for (const { page } of [owner, mika]) {
    for (const label of await page.getByLabel('Convoy map').locator('button[aria-label*="km/h"] > span:last-child').all()) await expect(label).toBeInViewport({ ratio: 1 })
    // Required by Mapbox's terms: the logo must not be hidden behind our own controls.
    const logo = (await page.locator('.mapboxgl-ctrl-logo').boundingBox())!
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.className, [logo.x + logo.width / 2, logo.y + logo.height / 2])).toContain('mapboxgl-ctrl-logo')
  }
  for (const viewer of [owner, mika]) expect(await routePixels(viewer)).toBeGreaterThan(2_000)
  await Promise.all([owner, mika].map((p) => p.page.screenshot({ path: info.outputPath(`${p.name}.png`) })))
  const [a, b] = [await box(owner, /72 km\/h/), await box(owner, /54 km\/h/)]
  expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(20)

  await openSharing(mika)
  await mika.page.getByRole('button', { name: 'Stop sharing' }).click()
  await expect(owner.page.getByLabel('Convoy map').getByRole('button', { name: /54 km\/h/ })).toHaveCount(0)
  await owner.page.setViewportSize({ width: 1280, height: 800 })
  await owner.page.waitForTimeout(2_500)
  await owner.page.screenshot({ path: info.outputPath('desktop.png') })
  const mine = await box(owner, /72 km\/h/)
  expect(mine.x).toBeGreaterThan(400) // clear of the trip panel
  expect(mine.x).toBeLessThan(1200)
  expect(problems).toEqual([])
})

test('an organizer finds real places near a stop and plans the route again', async ({ browser }, info) => {
  const owner = await signIn(browser, 'Reymark')
  await owner.context.grantPermissions(['geolocation'])
  await createTrip(owner)
  const { page } = owner
  await page.getByRole('button', { name: 'Trip settings' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Plan route/ }).click()
  await page.getByLabel('From').fill('Rosario, La Union')
  await page.getByRole('dialog').getByRole('button', { name: 'Plan route' }).click()
  await expect(page.getByRole('dialog')).toContainText(/Rosario.*La Union/)
  await page.getByRole('button', { name: 'Use this route' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  await owner.tab('Trip')
  await page.getByRole('button', { name: /Find a stop/ }).click()
  for (const kind of ['Fuel', 'Food', 'Coffee', 'Car repair']) {
    await page.getByRole('button', { name: kind, exact: true }).click()
    await expect(page.getByRole('link', { name: /^Directions to/ }).first()).toBeVisible()
    console.log(kind, await page.getByRole('link', { name: /^Directions to/ }).count())
    await page.waitForTimeout(500)
  }
  await page.screenshot({ path: info.outputPath('places.png') })
  await page.getByRole('button', { name: /as a stop$/ }).first().click()
  await page.getByRole('button', { name: 'Save stop' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  await owner.drive({ lat: 16.4023, lng: 120.596, speed: 0 })
  await page.getByRole('button', { name: 'Trip settings' }).click()
  await page.getByRole('button', { name: /Safety center/ }).click()
  await page.getByRole('button', { name: /Nearby help/ }).click()
  await page.getByRole('button', { name: 'Hospital' }).click()
  await expect(page.getByRole('link', { name: /Directions to Baguio General Hospital/ }).first()).toBeVisible()
  await page.screenshot({ path: info.outputPath('help.png') })
})
