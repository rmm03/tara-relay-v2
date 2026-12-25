import { expect, test } from '@playwright/test'
import { photoWithLocation } from '../photo'
import { createTrip, invite, join, signIn } from './people'

test('deleting an account erases the person, hands over the trip and keeps the money', async ({ browser }, info) => {
  const [owner, mika] = await Promise.all([signIn(browser, 'Reymark'), signIn(browser, 'Mika')])
  const tripId = await createTrip(owner)
  await join(mika, await invite(owner))
  await expect(mika.page.getByRole('heading', { name: 'Baguio weekend' })).toBeVisible()
  const token = await owner.token()
  const headers = { apikey: process.env.TEST_SUPABASE_KEY!, authorization: `Bearer ${token}` }
  const snapshot = async () => (await mika.api('get_trip_snapshot', { p_trip_id: tripId })) as { members: { id: string; name: string; role: string; active: boolean }[]; photos: { id: string }[]; expenses: unknown[] }

  await owner.tab('Trip')
  await owner.page.getByRole('button', { name: 'Memories' }).or(owner.page.getByRole('tab', { name: 'Memories' })).click()
  await owner.page.getByLabel('Choose a photo').setInputFiles(await photoWithLocation(owner.page))
  await owner.page.getByRole('button', { name: 'Add to album' }).click()
  await expect.poll(async () => (await snapshot()).photos.length).toBe(1)
  const { members, photos } = await snapshot()
  const [me, her] = ['Reymark', 'Mika'].map((name) => members.find((m) => m.name === name)!.id) as [string, string]
  await owner.api('save_expense', { p_trip_id: tripId, p_id: crypto.randomUUID(), p_name: 'Fuel', p_category: 'Fuel', p_payer_id: me, p_amount: 1000, p_shares: { [me]: 500, [her]: 500 }, p_expected_revision: 0, p_request_id: crypto.randomUUID() })
  const { expenses } = await snapshot()
  expect(expenses).toHaveLength(1)

  await owner.page.evaluate(() => localStorage.removeItem('tararelay-last-trip'))
  await owner.page.goto('/')
  await owner.page.getByRole('button', { name: 'Delete my account' }).click()
  const dialog = owner.page.getByRole('dialog', { name: 'Delete your account?' })
  const confirm = dialog.getByRole('button', { name: 'Delete my account' })
  await expect(confirm).toBeDisabled()
  await dialog.getByRole('checkbox').check()
  await owner.page.screenshot({ path: info.outputPath('delete-account.png') })
  // The account is deleted but the reply is lost. Pressing the button again must finish cleanly.
  await owner.page.route('**/rpc/delete_account', async (route) => { await route.fetch(); await route.abort() }, { times: 1 })
  await confirm.click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await confirm.click()
  await expect(owner.page.getByLabel('Email')).toBeVisible()
  expect(await owner.page.evaluate(() => Object.keys(localStorage).filter((k) => k.endsWith('-auth-token')))).toEqual([])

  const after = await snapshot()
  expect(after.expenses).toEqual(expenses)
  expect(after.photos).toEqual([])
  expect(after.members.find((m) => m.id === me)).toMatchObject({ name: 'Deleted member', active: false })
  expect(after.members.find((m) => m.id === her)).toMatchObject({ role: 'owner', active: true })
  // The old token has not expired yet, but opens nothing.
  const url = process.env.TEST_SUPABASE_URL
  expect(await (await fetch(`${url}/rest/v1/trips?select=id`, { headers })).json()).toEqual([])
  expect((await fetch(`${url}/storage/v1/object/authenticated/trip-photos/${tripId}/${photos[0]!.id}.jpg`, { headers })).ok).toBe(false)
  expect((await fetch(`${url}/auth/v1/user`, { headers })).ok).toBe(false)
})
