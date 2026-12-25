import { expect, test } from '@playwright/test'
import { createTrip, invite, join, signIn, type Person } from './people'

const balance = (viewer: Person, name: string) => viewer.page.locator('section', { has: viewer.page.getByRole('heading', { name: 'Balances' }) }).locator('div', { has: viewer.page.getByText(name, { exact: true }) }).last()

async function startExpense({ page }: Person, name: string, amount: string) {
  await page.getByRole('button', { name: 'Add expense' }).click()
  await page.getByLabel('Description').fill(name)
  await page.getByLabel('Amount (₱)').fill(amount)
}

test('custom splits, an excluded passenger, a lost reply and a departed member', async ({ browser }) => {
  const [owner, mika, carlo] = await Promise.all([signIn(browser, 'Reymark'), signIn(browser, 'Mika'), signIn(browser, 'Carlo')])
  const tripId = await createTrip(owner)
  const code = await invite(owner)
  await join(mika, code)
  await join(carlo, code)
  await Promise.all([owner, mika, carlo].map((p) => p.tab('Wallet')))
  await expect(owner.page.getByText('Carlo')).toBeVisible()
  const save = owner.page.getByRole('button', { name: 'Save expense' })

  await test.step('someone left out of a split owes nothing', async () => {
    await startExpense(owner, 'Dinner', '900')
    await owner.page.getByRole('checkbox', { name: 'Carlo' }).uncheck()
    await save.click()
    await expect(balance(owner, 'You')).toContainText('Gets back₱450')
    await expect(balance(mika, 'You')).toContainText('Owes₱450')
    await expect(carlo.page.getByText('Dinner')).toBeVisible()
    await expect(balance(carlo, 'You')).toContainText('Settled₱0')
  })

  await test.step('custom shares must add up exactly', async () => {
    await startExpense(owner, 'Tolls', '100.01')
    await owner.page.getByRole('combobox', { name: /^Split/ }).selectOption('custom')
    await owner.page.getByLabel('You (₱)').fill('50')
    await owner.page.getByLabel('Carlo (₱)').fill('50')
    await save.click()
    await expect(owner.page.getByRole('alert').filter({ hasText: 'must add up to ₱100.01' })).toBeVisible()
    await owner.page.getByLabel('Carlo (₱)').fill('50.01')
    await save.click()
    await expect(balance(carlo, 'You')).toContainText('Owes₱50.01')
    await expect(balance(mika, 'You')).toContainText('Owes₱450')
    await expect(balance(owner, 'You')).toContainText('Gets back₱500.01')
  })

  await test.step('a save whose reply was lost is retried without charging twice', async () => {
    await owner.page.route('**/rpc/save_expense', async (route) => { await route.fetch(); await route.abort() }, { times: 1 })
    await startExpense(owner, 'Parking', '90')
    await save.click()
    await owner.page.getByRole('button', { name: 'Try again' }).click()
    await expect(owner.page.getByRole('dialog')).toBeHidden()
    const { expenses } = (await owner.api('get_trip_snapshot', { p_trip_id: tripId })) as { expenses: { name: string }[] }
    expect(expenses.filter((e) => e.name === 'Parking')).toHaveLength(1)
    await expect(balance(owner, 'You')).toContainText('Gets back₱560.01')
  })

  await test.step('editing recalculates everyone, and only the author or an organizer can', async () => {
    await mika.page.getByRole('button', { name: /Dinner/ }).click()
    await mika.page.getByLabel('Amount (₱)').fill('1')
    await mika.page.getByRole('button', { name: 'Save expense' }).click()
    await expect(mika.page.getByRole('alert').filter({ hasText: 'do not have permission' })).toBeVisible()
    await mika.page.getByRole('button', { name: 'Close' }).click()
    await owner.page.getByRole('button', { name: /Dinner/ }).click()
    await expect(owner.page.getByRole('checkbox', { name: 'Carlo' })).not.toBeChecked()
    await owner.page.getByLabel('Amount (₱)').fill('600')
    await save.click()
    await expect(balance(mika, 'You')).toContainText('Owes₱330')
    await expect(balance(carlo, 'You')).toContainText('Owes₱80.01')
  })

  await test.step('someone who left still owes, but cannot be added to new expenses', async () => {
    await carlo.api('leave_trip', { p_trip_id: tripId })
    await expect(carlo.page.getByRole('heading', { name: 'You are no longer on this trip' })).toBeVisible()
    await expect(balance(owner, 'Carlo')).toContainText('Owes₱80.01')
    await expect(async () => {
      await owner.page.getByRole('button', { name: 'Add expense' }).click()
      const listed = await owner.page.getByRole('checkbox', { name: 'Carlo' }).count()
      await owner.page.getByRole('button', { name: 'Close' }).click()
      expect(listed).toBe(0)
    }).toPass()
  })
})
