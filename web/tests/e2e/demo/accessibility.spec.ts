import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const VIEWS = ['home', 'map', 'trip', 'trip&tab=packing', 'trip&tab=vote', 'trip&tab=memories', 'wallet', 'connect']

async function problems(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  return violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 120)} ${n.any[0]?.message ?? ''}`))
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`every screen meets WCAG AA checks in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    for (const view of VIEWS) {
      await page.goto(`/demo?view=${view}`)
      await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
      expect.soft(await problems(page), view).toEqual([])
    }
  })

  test(`the privacy page meets WCAG AA checks and fits a phone in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await page.goto('/privacy')
    await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    expect(await problems(page)).toEqual([])
  })

  test(`dialogs meet WCAG AA checks in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    const check = async (name: string) => { await expect(page.getByRole('dialog')).toBeVisible(); expect.soft(await problems(page), name).toEqual([]) }
    await page.goto('/demo')
    await page.getByRole('button', { name: 'SOS', exact: true }).click()
    await check('SOS')
    await page.getByRole('button', { name: 'Close' }).click()
    await page.getByRole('button', { name: 'Alerts' }).click()
    await check('alerts')
    await page.getByRole('button', { name: 'Close' }).click()
    await page.getByRole('button', { name: 'Trip settings' }).click()
    await check('settings')
    await page.getByRole('button', { name: /Safety center/ }).click()
    await check('safety')
    await page.getByRole('button', { name: /Nearby help/ }).click()
    await page.getByRole('button', { name: 'Police' }).click()
    await expect(page.getByText('Sample police station 1')).toBeVisible()
    await check('nearby help')
    await page.goto('/demo?view=trip')
    await page.getByRole('button', { name: 'Add stop' }).click()
    await check('stop form')
    await page.goto('/demo?view=wallet')
    await page.getByRole('button', { name: 'Add expense' }).first().click()
    await check('expense form')
  })
}
