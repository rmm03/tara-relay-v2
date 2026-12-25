// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sendNotification = vi.hoisted(() => vi.fn())
vi.mock('web-push', () => ({ sendNotification }))
import { generateKeyPairSync } from 'node:crypto'
import { readPushSettings, sendAlert } from '@/server/send-alert'

const settings = { secret: 'x'.repeat(32), publicKey: 'pub', privateKey: 'priv', subject: 'https://app.test', firebase: null }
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
  describe('to the Android app', () => {
    const file = { project_id: 'app-test', client_email: 'sender@app-test.iam.gserviceaccount.com', private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }) as string }
    const phone = (token: string) => ({ endpoint: `fcm:${token}`, keys: { p256dh: null, auth: null } })
    const fetcher = vi.fn()
    beforeEach(() => { fetcher.mockReset(); vi.stubGlobal('fetch', fetcher) })
    afterEach(() => { vi.unstubAllGlobals() })
    const post = (firebase: typeof file | null, devices: unknown[]) => sendAlert(new Request('https://app.test/api/push', { method: 'POST', headers: { authorization: `Bearer ${settings.secret}` }, body: JSON.stringify({ ...body, devices }) }), { ...settings, firebase })

    it('signs in once, sends no location, and carries on when one phone is gone', async () => {
      fetcher.mockImplementation(async (url: string, init: RequestInit) => {
        if (url.includes('oauth2')) return Response.json({ access_token: 'pass' })
        return new Response(null, { status: String(init.body).includes('gone') ? 404 : 200 })
      })
      expect(await (await post(file, [phone('one'), phone('gone'), device(1)])).json()).toEqual({ sent: 2, failed: 1 })
      const [signIn, first, ...more] = fetcher.mock.calls
      expect(more).toHaveLength(1)
      const claims = JSON.parse(Buffer.from(String((signIn![1].body as URLSearchParams).get('assertion')).split('.')[1]!, 'base64url').toString())
      expect(claims).toMatchObject({ iss: file.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging' })
      expect(first![0]).toBe('https://fcm.googleapis.com/v1/projects/app-test/messages:send')
      expect(first![1].headers.authorization).toBe('Bearer pass')
      expect(JSON.parse(first![1].body)).toEqual({ message: { token: 'one', notification: { title: 'Mika: SOS. I need help', body: 'Baguio' }, android: { priority: 'HIGH', ttl: '300s', notification: { channel_id: 'alerts', tag: body.id } } } })
    })
    it('still reaches browsers when Firebase refuses or is not set up', async () => {
      fetcher.mockResolvedValue(new Response(null, { status: 401 }))
      expect(await (await post(file, [phone('one'), device(1)])).json()).toEqual({ sent: 1, failed: 1 })
      expect(await (await post(null, [phone('one'), device(1)])).json()).toEqual({ sent: 1, failed: 1 })
    })
    it('reads the account file, and ignores a broken one', () => {
      const env = { PUSH_SECRET: 'x'.repeat(32), VAPID_PRIVATE_KEY: 'p', NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'k', NEXT_PUBLIC_SITE_URL: 'https://app.test' }
      expect(readPushSettings({ ...env, FIREBASE_SERVICE_ACCOUNT: JSON.stringify(file) })?.firebase).toEqual(file)
      for (const bad of ['{', '{}', JSON.stringify({ ...file, project_id: '../x' })]) expect(readPushSettings({ ...env, FIREBASE_SERVICE_ACCOUNT: bad })).toMatchObject({ firebase: null })
    })
  })
  it('needs every setting, and a long secret', () => {
    const env = { PUSH_SECRET: 'x'.repeat(32), VAPID_PRIVATE_KEY: 'p', NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'k', NEXT_PUBLIC_SITE_URL: 'https://app.test' }
    expect(readPushSettings(env)).toEqual({ secret: env.PUSH_SECRET, privateKey: 'p', publicKey: 'k', subject: 'https://app.test', firebase: null })
    expect(readPushSettings({ ...env, PUSH_SECRET: 'short' })).toBeNull()
    expect(readPushSettings({ ...env, VAPID_PRIVATE_KEY: '' })).toBeNull()
  })
})
