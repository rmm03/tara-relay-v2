import { expect, test } from '@playwright/test'
import { createTrip, invite, join, signIn } from './people'

test('an invite link survives signing up', async ({ browser }) => {
  const owner = await signIn(browser, 'Reymark')
  await createTrip(owner)
  const newcomer = await signIn(browser, 'Mika', `/#join=${await invite(owner)}`)
  await newcomer.page.getByRole('dialog', { name: 'Join trip' }).getByRole('button', { name: 'Join trip' }).click()
  await expect(newcomer.page.getByRole('heading', { name: 'Baguio weekend' })).toBeVisible()
})

test('an invite link works in a tab that is already open, more than once', async ({ browser }) => {
  const [owner, mika] = await Promise.all([signIn(browser, 'Reymark'), signIn(browser, 'Mika')])
  await createTrip(owner)
  const code = await invite(owner)
  await mika.page.goto(`/#join=${code}`)
  await mika.page.getByRole('dialog', { name: 'Join trip' }).getByRole('button', { name: 'Close' }).click()
  await join(mika, code)
  await expect(mika.page.getByRole('heading', { name: 'Baguio weekend' })).toBeVisible()
  expect(mika.page.url()).not.toContain(code)
})
