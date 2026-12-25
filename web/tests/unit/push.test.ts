// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sendNotification = vi.hoisted(() => vi.fn())
vi.mock('web-push', () => ({ sendNotification }))
import { readPushSettings, sendAlert } from '@/server/send-alert'

const settings = { secret: 'x'.repeat(32), publicKey: 'pub', privateKey: 'priv', subject: 'https://app.test' }
const device = (n: number) => ({ endpoint: `https://fcm.googleapis.com/${n}`, keys: { p256dh: 'k', auth: 'a' } })
const body = { id: crypto.randomUUID(), alert: 'sos', text: 'SOS. I need help', author: 'Mika', trip: 'Baguio', devices: [device(1), device(2)] }
const call = (payload: unknown, secret = settings.secret) => sendAlert(new Request('https://app.test/api/push', { method: 'POST', headers: { authorization: `Bearer ${secret}` }, body: JSON.stringify(payload) }), settings)
beforeEach(() => { sendNotification.mockReset().mockResolvedValue({}) })

describe('sending alert notifications', () => {
  it('sends to every device, for a short time only, and carries on when one fails', async () => {
    sendNotification.mockRejectedValueOnce(new Error('gone'))
    const response = await call(body)
    expect(await response.json()).toEqual({ sent: 1, failed: 1 })
    const [, payload, options] = sendNotification.mock.calls[1]!
    expect(JSON.parse(payload as string)).toEqual({ id: body.id, title: 'Mika: SOS. I need help', body: 'Baguio', urgent: true })
    expect(options).toMatchObject({ TTL: 300, urgency: 'high' })
  })
  it('refuses callers without the secret, bad input and missing setup, sending nothing', async () => {
    expect((await call(body, 'wrong')).status).toBe(401)
    expect((await call({ ...body, devices: [{ endpoint: 'http://x' }] })).status).toBe(400)
    expect((await call(null)).status).toBe(400)
    expect((await sendAlert(new Request('https://app.test'), null)).status).toBe(503)
    expect(sendNotification).not.toHaveBeenCalled()
  })
  it('needs every setting, and a long secret', () => {
    const env = { PUSH_SECRET: 'x'.repeat(32), VAPID_PRIVATE_KEY: 'p', NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'k', NEXT_PUBLIC_SITE_URL: 'https://app.test' }
    expect(readPushSettings(env)).toEqual({ secret: env.PUSH_SECRET, privateKey: 'p', publicKey: 'k', subject: 'https://app.test' })
    expect(readPushSettings({ ...env, PUSH_SECRET: 'short' })).toBeNull()
    expect(readPushSettings({ ...env, VAPID_PRIVATE_KEY: '' })).toBeNull()
  })
})
