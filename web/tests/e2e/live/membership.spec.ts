import { expect, test } from '@playwright/test'
import { createTrip, invite, join, signIn } from './people'

test('people join by invite, outsiders stay out, and removal takes effect while connected', async ({ browser }) => {
  const [owner, mika, outsider] = await Promise.all([signIn(browser, 'Reymark'), signIn(browser, 'Mika'), signIn(browser, 'Outsider')])
  const tripId = await createTrip(owner)

  // A new trip has only its real creator and no sample costs.
  await expect(owner.page.getByText('0 vehicles')).toBeVisible()
  await owner.tab('Wallet')
  await expect(owner.page.getByText('No expenses yet.')).toBeVisible()
  await expect(owner.page.getByText('Mika')).toHaveCount(0)

  const code = await invite(owner)
  await join(mika, code)
  await expect(mika.page.getByRole('heading', { name: 'Baguio weekend' })).toBeVisible()
  expect(mika.page.url()).not.toContain(code)
  // The owner's open wallet updates without a reload.
  await owner.tab('Wallet')
  await expect(owner.page.getByText('Mika')).toBeVisible()

  await test.step('an outsider cannot read, write or guess', async () => {
    expect(await outsider.api('get_trip_snapshot', { p_trip_id: tripId })).toBeNull()
    expect(await outsider.api('send_message', { p_trip_id: tripId, p_id: crypto.randomUUID(), p_body: 'hi' })).toMatchObject({ message: 'NOT_FOUND' })
    await join(outsider, 'WRONGCODE2')
    await expect(outsider.page.getByRole('alert').filter({ hasText: 'That code is not valid' })).toBeVisible()
  })

  await test.step('two people editing one stop get a conflict, not a lost edit', async () => {
    await owner.tab('Trip')
    await owner.page.getByRole('button', { name: 'Add stop' }).click()
    await owner.page.getByLabel('Location').fill('Sison')
    await owner.page.getByRole('button', { name: 'Save stop' }).click()
    await mika.tab('Trip')
    await mika.page.getByRole('button', { name: /Sison/ }).click()
    await owner.page.getByRole('button', { name: /Sison/ }).click()
    await mika.page.getByLabel('Location').fill('Rosario')
    await mika.page.getByRole('button', { name: 'Save stop' }).click()
    await expect(mika.page.getByRole('dialog')).toBeHidden()
    await owner.page.getByLabel('Location').fill('Pugo')
    await owner.page.getByRole('button', { name: 'Save stop' }).click()
    await expect(owner.page.getByText('Someone else changed this first')).toBeVisible()
    await owner.page.getByRole('button', { name: 'Load latest version' }).click()
    await expect(owner.page.getByLabel('Location')).toHaveValue('Rosario')
    await owner.page.getByRole('button', { name: 'Close' }).click()
  })

  await test.step('an expense and its settlement balance on both phones', async () => {
    await owner.tab('Wallet')
    await owner.page.getByRole('button', { name: 'Add expense' }).click()
    await owner.page.getByLabel('Description').fill('Gasoline')
    await owner.page.getByLabel('Amount (₱)').fill('100.01')
    await owner.page.getByRole('button', { name: 'Save expense' }).click()
    await mika.tab('Wallet')
    await mika.page.getByRole('button', { name: 'Settle up' }).click()
    await expect(mika.page.getByRole('dialog')).toContainText('₱50')
    await mika.page.getByRole('button', { name: 'I paid this' }).click()
    await expect(mika.page.getByText('Waiting for Reymark to confirm').first()).toBeVisible()
    await owner.page.getByRole('button', { name: 'I received it' }).click()
    await expect(owner.page.getByText('Settled')).toHaveCount(2)
  })

  await test.step('removing someone cuts off their open app and their old code', async () => {
    await owner.page.getByRole('button', { name: 'Trip settings' }).click()
    await owner.page.getByRole('button', { name: 'Remove', exact: true }).click()
    await owner.page.getByRole('dialog', { name: 'Remove Mika' }).getByRole('button', { name: 'Remove' }).click()
    await expect(mika.page.getByRole('heading', { name: 'You are no longer on this trip' })).toBeVisible()
    expect(await mika.api('get_trip_snapshot', { p_trip_id: tripId })).toBeNull()
    await join(mika, code)
    await expect(mika.page.getByRole('alert').filter({ hasText: 'That code is not valid' })).toBeVisible()
  })
})
