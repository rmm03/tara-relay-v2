import { _android, expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readCode } from '../e2e/live/people'

const APP = 'com.tararelay.app'
/** Android starts slowing background pages after 5 minutes, so anything shorter would prove little. */
const LOCKED_MS = 6.5 * 60_000

interface Snapshot { positions: { receivedAt: number; location: { lat: number } }[]; sharing: unknown[]; serverNow: number }

test('location keeps reaching the trip while the phone is locked, and stops when asked', async ({}, info) => {
  const [device] = await _android.devices()
  if (!device) throw new Error('No emulator is running.')
  const sh = async (command: string) => (await device.shell(command)).toString()
  for (const permission of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS']) await sh(`pm grant ${APP} android.permission.${permission}`)
  await sh(`am start -n ${APP}/.MainActivity`)
  let page = await (await device.webView({ pkg: APP })).page()
  const shot = async (name: string) => { await device.screenshot({ path: info.outputPath(`${name}.png`) }) }
  const button = (name: string | RegExp) => page.getByRole('button', { name })

  const email = `driver-${randomUUID()}@example.test`
  await page.getByLabel('Email').fill(email)
  await shot('sign-in')
  await button('Email me a code').click()
  await page.getByLabel('Code').fill(await readCode(email))
  await button('Sign in').click()
  await page.getByLabel('Your name').fill('Reymark')
  await button('Continue').click()
  await button('Create trip').click()
  const form = page.getByRole('dialog')
  for (const [label, value] of [['Trip name', 'Baguio weekend'], ['From', 'Dagupan'], ['Destination', 'Baguio'], ['Distance (km)', '76']] as const) await form.getByLabel(label).fill(value)
  await form.getByRole('button', { name: 'Create trip' }).click()
  await expect(page.getByRole('heading', { name: 'Baguio weekend' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Map' }).click()
  await button('Add my vehicle').click()
  await page.getByLabel('Model').fill('Xpander')
  await expect.poll(() => page.locator('dialog img').evaluateAll((images: HTMLImageElement[]) => images.length > 0 && images.every((i) => i.naturalWidth > 0))).toBe(true)
  await button('Save vehicle').click()
  await button('Trip settings').click()
  await button(/Location sharing/).click()
  await expect(page.getByText('It keeps working when your phone locks')).toBeVisible()
  await shot('consent')
  await page.getByRole('dialog').getByRole('button', { name: 'Share my location' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  const { token, trip } = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'))!
    return { token: (JSON.parse(localStorage.getItem(key)!) as { access_token: string }).access_token, trip: localStorage.getItem('tararelay-last-trip')! }
  })
  const snapshot = async () => (await (await fetch(`${process.env.TEST_SUPABASE_URL}/rest/v1/rpc/get_trip_snapshot`, {
    method: 'POST', headers: { apikey: process.env.TEST_SUPABASE_KEY!, authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ p_trip_id: trip }),
  })).json()) as Snapshot
  let step = 0
  const move = async () => {
    const lat = 16 + ++step / 1000
    await device.shell(`cmd location providers set-test-provider-location gps --location ${lat},120.5 --accuracy 5`)
    return lat
  }
  await sh('appops set com.android.shell android:mock_location allow')
  await sh('cmd location providers add-test-provider gps')
  await sh('cmd location providers set-test-provider-enabled gps true')
  await expect(async () => { await move(); expect((await snapshot()).positions).toHaveLength(1) }).toPass({ timeout: 60_000, intervals: [2_000] })

  await sh('input keyevent KEYCODE_SLEEP')
  expect(await sh('dumpsys power')).toMatch(/mWakefulness=(Asleep|Dozing)/)
  const pid = async (name: string) => (await sh(`pidof ${name}`)).trim()
  const PLAY = 'com.google.android.gms.persistent'
  const SERVICE = `${APP}:sharing`
  const service = await pid(SERVICE)
  expect(service).not.toBe('')
  // Android closes the page's process for its own reasons, such as Play services restarting. Sharing must not notice.
  const closed = await pid(APP)
  expect(closed).not.toBe('')
  await sh(`su 0 kill -9 ${closed}`)
  await expect.poll(() => pid(APP)).not.toBe(closed)
  let restarts = 0
  let nextRestart = 0
  const until = Date.now() + LOCKED_MS
  let worst = 0
  while (Date.now() < until) {
    await move()
    // Play services restarts whenever it updates itself. Sharing has to survive that.
    if (Date.now() > nextRestart) {
      await sh(`su 0 kill -9 ${await pid(PLAY)}`)
      restarts += 1
      nextRestart = Date.now() + 30_000
    }
    await new Promise((resolve) => setTimeout(resolve, 3_000))
    const { positions, serverNow } = await snapshot()
    expect(await pid(SERVICE), 'Android closed the sharing service').toBe(service)
    expect(positions).toHaveLength(1)
    worst = Math.max(worst, serverNow - positions[0]!.receivedAt)
  }
  console.log(`Oldest position seen while locked: ${Math.round(worst / 1000)} s, with ${restarts} Play services restarts`)
  expect(restarts).toBeGreaterThan(8)
  // Others see a position as stale after 30 seconds.
  expect(worst).toBeLessThan(30_000)
  const last = await move()
  await expect(async () => { await move(); expect((await snapshot()).positions[0]!.location.lat).toBeGreaterThanOrEqual(last) }).toPass({ timeout: 40_000, intervals: [3_000] })

  await sh('input keyevent KEYCODE_WAKEUP')
  await sh('wm dismiss-keyguard')
  await sh('cmd statusbar expand-notifications')
  await new Promise((resolve) => setTimeout(resolve, 1_500))
  await shot('notification')
  await sh('cmd statusbar collapse')

  // Opening the app again finds the service still sharing, every time, and can stop it.
  for (let opening = 1; opening <= 4; opening++) {
    if (opening > 1) await sh(`su 0 kill -9 ${await pid(APP)}`)
    await expect(async () => {
      await sh(`am start -n ${APP}/.MainActivity`)
      page = await (await device.webView({ pkg: APP }, { timeout: 15_000 })).page()
      await button('Trip settings').click({ timeout: 15_000 })
    }).toPass({ timeout: 90_000 })
    await button(/Location sharing/).click()
    await expect(button('Stop sharing')).toBeVisible()
    await expect(page.getByText('This device is not sending updates')).toBeHidden()
    expect(await pid(SERVICE)).toBe(service)
  }
  await shot('reconnected')
  await button('Stop sharing').click()
  await expect.poll(async () => (await snapshot()).positions).toEqual([])
  await expect.poll(() => sh(`dumpsys activity services ${APP}`)).not.toContain('isForeground=true')
  await shot('stopped')
})
