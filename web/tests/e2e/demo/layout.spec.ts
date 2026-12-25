import { expect, test, type Page } from '@playwright/test'

const VIEWS = ['home', 'map', 'trip', 'trip&tab=packing', 'trip&tab=vote', 'trip&tab=memories', 'wallet', 'connect']

async function open(page: Page, view: string) {
  await page.goto(`/demo?view=${view}`)
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
}

for (const view of VIEWS) {
  test(`${view} fits the screen with usable controls`, async ({ page }, info) => {
    await open(page, view)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const problems = await page.evaluate(() => {
      const found: string[] = []
      for (const el of document.querySelectorAll<HTMLElement>('button, a, select')) {
        const box = el.getBoundingClientRect()
        if (!box.width || !box.height) continue
        const name = el.getAttribute('aria-label') || el.innerText.trim()
        if (!name) found.push(`unnamed ${el.outerHTML.slice(0, 80)}`)
        const isHandle = name === 'Convoy list'
        if (!isHandle && (box.height < 43.5 || box.width < 40)) found.push(`${name}: ${Math.round(box.width)}x${Math.round(box.height)}`)
        if (box.right > innerWidth + 1 && !el.closest('[class*="cursor-grab"]')) found.push(`${name} runs off screen`)
      }
      return found
    })
    expect(problems).toEqual([])
    await page.screenshot({ path: info.outputPath(`${view.replace(/\W/g, '-')}.png`) })
  })
}

test('map labels never cover each other, SOS, Takumi, recenter or the sheet', async ({ page }) => {
  await open(page, 'map')
  await expect(page.getByRole('button', { name: /Mika, 82 km\/h/ })).toBeVisible()
  await page.waitForTimeout(300) // let the size observer settle
  const boxes = await page.evaluate(() => {
    const box = (name: string, el: Element) => { const r = el.getBoundingClientRect(); return { name, l: r.left, t: r.top, r: r.right, b: r.bottom } }
    const labels = [...document.querySelectorAll('button[aria-label*="km/h"]')].map((el) => box(el.getAttribute('aria-label')!, el.lastElementChild!))
    const fixed = [...document.querySelectorAll('button')].filter((b) => /^(SOS|Ask Takumi|Center convoy)$/.test(b.getAttribute('aria-label') ?? b.innerText.trim())).map((b) => box(b.getAttribute('aria-label') ?? 'SOS', b))
    return { labels, fixed: [...fixed, box('demo label', [...document.querySelectorAll('span')].find((s) => s.textContent === 'Demo map')!), box('sheet', document.querySelector('section[aria-label="Trip summary"]')!)] }
  })
  expect(boxes.labels).toHaveLength(3)
  expect(boxes.fixed).toHaveLength(5)
  const overlaps: string[] = []
  type Box = (typeof boxes.fixed)[number]
  const hit = (a: Box, b: Box) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b
  const all = [...boxes.labels, ...boxes.fixed]
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => { if (hit(a, b)) overlaps.push(`${a.name} / ${b.name}`) }))
  expect(overlaps).toEqual([])
  for (const l of boxes.labels) expect(l.l >= 0 && l.r <= page.viewportSize()!.width, l.name).toBe(true)
})

test('a long trip and vehicle name does not break the layout', async ({ page }) => {
  await open(page, 'map')
  await page.getByRole('button', { name: 'Trip settings' }).click()
  await page.getByRole('button', { name: /My vehicle/ }).click()
  await page.getByLabel('Model').fill('MitsubishiXpanderCrossPremiumBlackSeriesEditionTwentySix')
  await page.getByRole('button', { name: 'Save vehicle' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(page.getByText(/MitsubishiXpander/)).toBeVisible()
  expect(await page.evaluate(() => { const m = document.querySelector('main')!; return m.scrollWidth <= m.clientWidth })).toBe(true)
})
