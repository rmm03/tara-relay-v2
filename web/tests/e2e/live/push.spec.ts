import { expect, test } from '@playwright/test'
import { signIn } from './people'

test('notifications start only after a tap, and stop at sign-out', async ({ browser }) => {
  const { page, context } = await signIn(browser, 'Mika')
  // Test browsers refuse notifications, which is also worth a look.
  await expect(page.getByText('Notifications are blocked')).toBeVisible()
  // From here on, this stands in for the browser's half. Saving the device is real.
  await context.addInitScript(() => {
    const KEY = 'test-push'
    const answered = () => (localStorage.getItem('test-asked') ? 'granted' : 'default')
    Object.defineProperty(Notification, 'permission', { get: answered })
    Notification.requestPermission = async () => { localStorage.setItem('test-asked', '1'); return 'granted' }
    const make = (endpoint: string) => ({
      endpoint, unsubscribe: async () => { localStorage.removeItem(KEY); return true },
      toJSON: () => ({ endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } }),
    }) as unknown as PushSubscription
    PushManager.prototype.getSubscription = async () => { const e = localStorage.getItem(KEY); return e ? make(e) : null }
    PushManager.prototype.subscribe = async () => { const e = `https://fcm.googleapis.com/fcm/send/${crypto.randomUUID()}`; localStorage.setItem(KEY, e); return make(e) }
  })
  await page.reload()
  const calls: string[] = []
  page.on('response', (r) => { if (r.url().includes('_push_device')) calls.push(`${r.url().split('/').pop()} ${r.status()}`) })

  await page.getByRole('button', { name: 'Turn on' }).click()
  await expect(page.getByRole('button', { name: 'Turn off' })).toBeVisible()
  expect(calls).toEqual(['save_push_device 204'])
  await page.reload()
  await expect(page.getByRole('button', { name: 'Turn off' })).toBeVisible()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByLabel('Email')).toBeVisible()
  expect(calls.at(-1)).toBe('remove_push_device 204')
  expect(await page.evaluate(() => localStorage.getItem('test-push'))).toBeNull()
})

test('the sending address answers only the database', async ({ request }) => {
  const post = (secret: string, data: unknown) => request.post('/api/push', { headers: { authorization: `Bearer ${secret}` }, data })
  expect((await post('wrong', {})).status()).toBe(401)
  expect((await post(process.env.TEST_PUSH_SECRET!, {})).status()).toBe(400)
  const nobody = { id: crypto.randomUUID(), alert: 'fuel', text: 'I need to refuel', author: 'Mika', trip: 'Baguio', devices: [] }
  expect(await (await post(process.env.TEST_PUSH_SECRET!, nobody)).json()).toEqual({ sent: 0, failed: 0 })
})
