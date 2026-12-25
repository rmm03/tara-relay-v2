import { randomUUID } from 'node:crypto'
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test'

export interface Person {
  name: string
  page: Page
  context: BrowserContext
  tab: (name: 'Home' | 'Map' | 'Trip' | 'Wallet' | 'Connect') => Promise<void>
  /** This person's current access token, for checking the API without the UI. */
  token: () => Promise<string>
  /** Calls the API directly as this person, bypassing the UI. */
  api: (fn: string, args: Record<string, unknown>) => Promise<unknown>
  drive: (at: { lat: number; lng: number; speed: number }) => Promise<void>
}

export async function readCode(email: string): Promise<string> {
  let code = ''
  await expect.poll(async () => {
    const response = await fetch(`${process.env.TEST_MAIL_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
    const { messages } = (await response.json()) as { messages: { ID: string }[] }
    if (!messages[0]) return ''
    const mail = (await (await fetch(`${process.env.TEST_MAIL_URL}/api/v1/message/${messages[0].ID}`)).json()) as { HTML: string }
    code = /\b(\d{6})\b/.exec(mail.HTML)?.[1] ?? ''
    return code
  }, { timeout: 15_000 }).not.toBe('')
  return code
}

/** Each person gets an isolated browser context: separate storage, session and location. */
export async function signIn(browser: Browser, name: string, path = '/', options: { locationAllowed?: boolean } = {}): Promise<Person> {
  const context = await browser.newContext({ permissions: options.locationAllowed === false ? [] : ['geolocation'] })
  const page = await context.newPage()
  const email = `${name.toLowerCase()}-${randomUUID()}@example.test`
  await page.goto(path)
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: 'Email me a code' }).click()
  await page.getByLabel('Code').fill(await readCode(email))
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByLabel('Your name').fill(name)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: `Hi, ${name}` })).toBeVisible()
  const token = () => page.evaluate(() => { const key = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'))!; return (JSON.parse(localStorage.getItem(key)!) as { access_token: string }).access_token })
  const cdp = await context.newCDPSession(page)
  return {
    name, page, context, token,
    tab: (tab) => page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: tab }).click(),
    async api(fn, args) {
      const response = await fetch(`${process.env.TEST_SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: process.env.TEST_SUPABASE_KEY!, authorization: `Bearer ${await token()}`, 'content-type': 'application/json' }, body: JSON.stringify(args) })
      const text = await response.text()
      return text ? JSON.parse(text) : null
    },
    async drive({ lat, lng, speed }) {
      await cdp.send('Emulation.setGeolocationOverride', { latitude: lat, longitude: lng, accuracy: 5, speed, heading: 10 } as never)
    },
  }
}

export async function createTrip({ page }: Person) {
  await page.getByRole('button', { name: 'Create trip' }).click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Trip name').fill('Baguio weekend')
  await form.getByLabel('From').fill('Dagupan')
  await form.getByLabel('Destination').fill('Baguio')
  await form.getByLabel('Distance (km)').fill('76')
  await form.getByRole('button', { name: 'Create trip' }).click()
  await expect(page.getByRole('heading', { name: 'Baguio weekend' })).toBeVisible()
  return page.evaluate(() => localStorage.getItem('tararelay-last-trip')!)
}

export async function invite({ page, tab }: Person): Promise<string> {
  await tab('Connect')
  await page.getByRole('button', { name: /Invite members/ }).click()
  await page.getByRole('button', { name: 'Create invite' }).click()
  const code = page.getByText(/^[A-Z2-9]{10}$/)
  await expect(page.getByRole('img', { name: 'QR code to join this trip' })).toBeVisible()
  const text = (await code.textContent())!
  await page.getByRole('button', { name: 'Close' }).click()
  return text
}

export async function join({ page }: Person, code: string) {
  await page.goto(`/#join=${code}`)
  await page.getByRole('dialog', { name: 'Join trip' }).getByRole('button', { name: 'Join trip' }).click()
}

export async function addVehicle({ page, tab }: Person, model: string) {
  await tab('Map')
  await page.getByRole('button', { name: 'Add my vehicle' }).click()
  await page.getByLabel('Model').fill(model)
  await page.getByRole('button', { name: 'Save vehicle' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
}

export async function openSharing({ page }: Person) {
  await page.getByRole('button', { name: 'Trip settings' }).click()
  await page.getByRole('button', { name: /Location sharing/ }).click()
}

export async function share(person: Person) {
  await openSharing(person)
  await person.page.getByRole('dialog').getByRole('button', { name: 'Share my location' }).click()
  await expect(person.page.getByRole('dialog')).toBeHidden()
}
