import { expect, test } from '@playwright/test'
import { photoWithLocation } from '../photo'

test('opens with no keys, no external traffic and five working tabs', async ({ page, baseURL }) => {
  const external: string[] = []
  const errors: string[] = []
  page.on('request', (r) => { if (!r.url().startsWith(baseURL!) && !/^(data|blob):/.test(r.url())) external.push(r.url()) })
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page.getByText('Demo map')).toBeVisible()
  const nav = page.getByRole('navigation', { name: 'Main' })
  for (const [tab, text] of [['Home', 'Up next'], ['Trip', 'Rosario'], ['Wallet', 'Total trip expenses'], ['Connect', 'Group chat'], ['Map', 'Demo map']] as const) {
    await nav.getByRole('button', { name: tab }).click()
    await expect(page.getByText(text, { exact: true }).first()).toBeVisible()
  }
  expect(external).toEqual([])
  expect(errors).toEqual([])
})

test('speeds change on their own, and a vehicle opens its details', async ({ page }) => {
  await page.goto('/demo?view=map')
  const cars = ['You', 'Mika', 'Carlo'].map((n) => page.getByRole('button', { name: new RegExp(`^${n}, \\d+ km/h`) }))
  const read = () => Promise.all(cars.map((c) => c.getAttribute('aria-label')))
  expect(await read()).toEqual(['You, 78 km/h', 'Mika, 82 km/h', 'Carlo, 74 km/h'])
  await expect.poll(read, { timeout: 8_000 }).not.toEqual(['You, 78 km/h', 'Mika, 82 km/h', 'Carlo, 74 km/h'])
  await cars[2]!.click()
  const dialog = page.getByRole('dialog', { name: 'Carlo · Sweeper' })
  await expect(dialog).toContainText('1.2 km behind')
  await expect(dialog).toContainText('9:45 AM')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

test('panning stops auto-follow until recentered, and the sheet expands', async ({ page }) => {
  await page.goto('/demo?view=map')
  const center = page.getByRole('button', { name: 'Center convoy' })
  await expect(center).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.move(60, 250); await page.mouse.down(); await page.mouse.move(160, 330, { steps: 4 }); await page.mouse.up()
  await expect(center).toHaveAttribute('aria-pressed', 'false')
  await center.click()
  await expect(center).toHaveAttribute('aria-pressed', 'true')

  const handle = page.getByRole('button', { name: 'Convoy list' })
  const box = (await handle.boundingBox())!
  await page.mouse.move(195, box.y + 10); await page.mouse.down(); await page.mouse.move(195, box.y - 80, { steps: 4 }); await page.mouse.up()
  await expect(handle).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByText('Kona Hybrid · Sweeper')).toBeVisible()
  await handle.focus(); await page.keyboard.press('Enter')
  await expect(handle).toHaveAttribute('aria-expanded', 'false')
})

test('packing, voting and a fuel alert work and survive a reload', async ({ page }) => {
  await page.goto('/demo?view=trip&tab=packing')
  await expect(page.getByText('3 of 5 items packed')).toBeVisible()
  await page.getByText('First aid kit').click()
  await expect(page.getByText('4 of 5 items packed')).toBeVisible()
  await page.getByRole('button', { name: 'vote', exact: true }).click()
  await page.getByRole('button', { name: 'Vote for Pine forest picnic' }).click()
  await expect(page.getByText('3 votes')).toBeVisible()
  await page.getByRole('button', { name: 'Vote for Café in the city' }).click()
  await expect(page.getByText('2 votes')).toBeVisible()
  await expect(page.getByText('1 vote', { exact: true })).toBeVisible()

  await page.goto('/demo?view=map')
  await page.getByRole('button', { name: 'Alerts' }).click()
  await page.getByRole('button', { name: /Fuel stop/ }).click()
  await page.getByRole('button', { name: 'Connect' }).click()
  await expect(page.getByText('I need to refuel')).toHaveCount(1)
  await expect(page.getByText('Seen by Mika')).toBeVisible()
  await page.reload()
  await expect(page.getByText('I need to refuel')).toHaveCount(1)
})

test('completing a stop advances the next stop', async ({ page }) => {
  await page.goto('/demo?view=trip')
  await page.getByRole('button', { name: /Rosario/ }).click()
  await page.getByLabel('Visited').check()
  await page.getByRole('button', { name: 'Save stop' }).click()
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(page.getByText('3 of 4 stops visited')).toBeVisible()
  await expect(page.getByRole('button', { name: /Baguio Arrive/ })).toBeVisible()
})

test('wallet splits, recalculates and settles only after confirmation', async ({ page }) => {
  await page.goto('/demo?view=wallet')
  await expect(page.getByText('₱2,610')).toBeVisible()
  await expect(page.getByText('₱930')).toBeVisible()
  await page.getByRole('button', { name: 'Add expense' }).click()
  await page.getByLabel('Description').fill('Snacks')
  await page.getByLabel('Amount (₱)').fill('0')
  await page.getByRole('button', { name: 'Save expense' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'above zero' })).toBeVisible()
  await page.getByLabel('Amount (₱)').fill('100')
  await page.getByRole('button', { name: 'Save expense' }).click()
  await expect(page.getByText('₱2,710')).toBeVisible()
  await expect(page.getByText('₱996.66')).toBeVisible() // 930 + 100 − 33.34
  await page.getByRole('button', { name: 'Settle up' }).click()
  await expect(page.getByRole('dialog')).toContainText('TaraRelay never moves money')
})

test('an offline SOS fails clearly and waits for the person to retry', async ({ page }) => {
  await page.goto('/demo?view=map')
  await page.getByRole('button', { name: 'Trip settings' }).click()
  await page.getByRole('button', { name: 'Go offline' }).click()
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByText(/Offline. Reconnecting/)).toBeVisible()
  await expect(page.getByRole('button', { name: /last known position/ })).toHaveCount(3)
  await page.getByRole('button', { name: 'SOS', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('does not contact emergency services')
  await page.getByRole('button', { name: 'Post demo SOS' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'SOS was not sent' })).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()

  await page.getByRole('button', { name: 'Trip settings' }).click()
  await page.getByRole('button', { name: 'Reconnect' }).click()
  await page.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Connect' }).click()
  await expect(page.getByText('Not sent.')).toBeVisible() // still waiting: never auto-sent
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByText('Not sent.')).toBeHidden()
  await expect(page.getByText('SOS. I need help from the group')).toHaveCount(1)
})

test('a saved itinerary opens with no network', async ({ page, context }) => {
  await page.goto('/demo?view=trip')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.getByRole('button', { name: /Save offline/ }).click()
  await expect(page.getByText(/Saved at 8:04/)).toBeVisible()
  await context.setOffline(true)
  await page.goto('/saved')
  await expect(page.getByRole('heading', { name: 'Baguio Road Trip' })).toBeVisible()
  await expect(page.getByText('Rosario')).toBeVisible()
  await expect(page.getByText(/Saved copy from/)).toBeVisible()
})

test('dark mode keeps text readable', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/demo?view=home')
  await expect(page.getByText('Up next')).toBeVisible()
  const [bg, fg] = await page.evaluate(() => { const s = getComputedStyle(document.body); return [s.backgroundColor, s.color] })
  expect([bg, fg]).toEqual(['rgb(14, 20, 36)', 'rgb(238, 242, 252)'])
  await page.screenshot({ path: test.info().outputPath('dark-home.png') })
})

test('a photo joins the album and the recap includes only what was picked', async ({ page }, info) => {
  await page.addInitScript(() => {
    const shared: unknown[] = []
    Object.assign(window, { shared })
    Object.defineProperty(navigator, 'canShare', { value: () => true })
    Object.defineProperty(navigator, 'share', { value: async ({ text, files = [] }: ShareData) => { shared.push({ text, files: files.map((f) => f.type) }) } })
  })
  await page.goto('/demo?view=trip&tab=memories')
  await expect(page.getByRole('img', { name: 'Coffee stop (sample artwork)' })).toBeVisible()
  await page.getByLabel('Choose a photo').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a photo') })
  await expect(page.getByRole('alert').filter({ hasText: 'could not be used' })).toBeVisible()
  await page.getByLabel('Choose a photo').setInputFiles(await photoWithLocation(page))
  await page.getByLabel('Caption (optional)').fill('Sunset')
  await page.getByRole('button', { name: 'Add to album' }).click()
  await expect(page.getByRole('img', { name: 'Sunset' })).toBeVisible()

  await page.screenshot({ path: info.outputPath('album.png'), fullPage: true })
  await page.getByRole('button', { name: 'Create recap' }).click()
  const preview = page.getByRole('region', { name: 'Recap preview' })
  await expect(preview).toContainText('76 km planned')
  await expect(preview).not.toContainText(/Sison|spent|photo/)
  await expect(page.getByRole('checkbox', { name: /Coffee stop/ })).toHaveCount(0) // someone else's photo
  await page.getByRole('checkbox', { name: 'Sison' }).check()
  await page.getByRole('checkbox', { name: 'Include Sunset' }).check()
  await expect(preview).toContainText('Stops: Sison')
  await expect(preview).toContainText('With 1 photo')
  await page.screenshot({ path: info.outputPath('recap.png') })
  await page.getByRole('button', { name: 'Share…' }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { shared: unknown[] }).shared)).toEqual([{ text: expect.stringContaining('Stops: Sison'), files: ['image/jpeg'] }])
  await page.getByRole('button', { name: 'Close' }).click()
  await page.reload()
  await expect(page.getByRole('img', { name: 'Coffee stop (sample artwork)' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Sunset' })).toHaveCount(0)
})

test('a found place becomes a stop only after the person saves it, and demo places say they are samples', async ({ page }, info) => {
  await page.goto('/demo?view=trip')
  await page.getByRole('button', { name: /Find a stop/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Find a stop' })
  await expect(sheet.getByLabel('Near')).toHaveValue('Rosario') // the next unvisited stop
  await sheet.getByRole('button', { name: 'Coffee' }).click()
  await expect(sheet.getByText('Sample results, not real places.')).toBeVisible()
  await expect(sheet.getByRole('link')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('find-stop.png') })
  await sheet.getByRole('button', { name: 'Add Sample coffee shop 1 as a stop' }).click()
  const form = page.getByRole('dialog', { name: 'Add stop' })
  await expect(form.getByLabel('Location')).toHaveValue('Sample coffee shop 1')
  await expect(form.getByLabel('Activity')).toHaveValue('Coffee break')
  await expect(page.locator('main').getByText('Sample coffee shop 1')).toHaveCount(0)
  await form.getByRole('button', { name: 'Save stop' }).click()
  await expect(page.locator('main').getByText('Sample coffee shop 1')).toBeVisible()
})

test('nearby help puts calling first', async ({ page }) => {
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Trip settings' }).click()
  await page.getByRole('button', { name: /Safety center/ }).click()
  await page.getByRole('button', { name: /Nearby help/ }).click()
  await expect(page.getByText('In an emergency, call 911 first.')).toBeVisible()
  await page.getByRole('button', { name: 'Hospital' }).click()
  await expect(page.getByText('Sample hospital 1')).toBeVisible()
})

test('the app can be installed with real icons', async ({ page, request }) => {
  await page.goto('/demo')
  const manifest = (await (await request.get('/manifest.webmanifest')).json()) as { icons: { src: string }[] }
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
  for (const src of [...manifest.icons.map((i) => i.src), apple!]) {
    const response = await request.get(src)
    expect(response.ok(), src).toBe(true)
    expect(response.headers()['content-type'], src).toMatch(/^image\//)
  }
})
