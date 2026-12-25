import { randomUUID } from 'node:crypto'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDatabase, type Row, type TestDatabase } from './harness'

let t: TestDatabase
let owner: string, mika: string, carlo: string, trip: string
beforeAll(async () => { t = await createDatabase() })
beforeEach(async () => {
  await t.db.exec(`delete from net.requests; delete from vault.decrypted_secrets; insert into vault.decrypted_secrets values ('push_url', 'https://app.test/api/push'), ('push_secret', 's3cret')`)
  ;[owner, mika, carlo] = (await Promise.all(['Reymark', 'Mika', 'Carlo'].map(t.user))) as [string, string, string]
  trip = await t.trip(owner)
  await t.join(owner, trip, mika, carlo)
})
const device = async (user: string, endpoint = `https://fcm.googleapis.com/fcm/send/${randomUUID()}`) => {
  await t.rpc(user, 'save_push_device', { p_endpoint: endpoint, p_p256dh: 'B'.repeat(87), p_auth: 'a'.repeat(22) })
  return endpoint
}
const send = (user: string, alert: string | null = 'fuel') => t.rpc(user, 'send_message', { p_trip_id: trip, p_id: randomUUID(), p_body: 'I need to refuel', p_alert: alert, p_composed_at: new Date() })
const requests = async () => (await t.db.query<{ url: string; headers: Row; body: Row & { devices: { endpoint: string }[] } }>('select * from net.requests')).rows

describe('alert notifications', () => {
  it('go to every other member’s devices, with no location in them', async () => {
    const [hers, his] = [await device(mika), await device(carlo)]
    await device(owner)
    await send(owner)
    const [request, ...more] = await requests()
    expect(more).toEqual([])
    expect(request).toMatchObject({ url: 'https://app.test/api/push', headers: { authorization: 'Bearer s3cret' }, body: { alert: 'fuel', text: 'I need to refuel', author: 'Reymark', trip: 'Baguio' } })
    expect(request!.body.devices.map((d) => d.endpoint).sort()).toEqual([hers, his].sort())
    expect(Object.keys(request!.body).sort()).toEqual(['alert', 'author', 'devices', 'id', 'text', 'trip'])
  })
  it('are not sent for chat, to people who left, or to deleted accounts', async () => {
    await device(mika)
    await device(carlo)
    await send(owner, null)
    await t.rpc(mika, 'leave_trip', { p_trip_id: trip })
    await t.rpc(carlo, 'delete_account')
    await send(owner)
    expect(await requests()).toEqual([])
  })
  it('never stop an alert, even when the sender is broken or not set up', async () => {
    await device(mika)
    await t.db.exec('alter table net.requests rename to broken')
    await expect(send(owner)).resolves.toBeTruthy()
    await t.db.exec('alter table net.broken rename to requests; delete from vault.decrypted_secrets')
    await expect(send(owner)).resolves.toBeTruthy()
    expect(await requests()).toEqual([])
  })
  it('follow a shared browser to its newest owner, and stop when removed', async () => {
    const shared = await device(mika)
    await device(carlo, shared)
    await t.rpc(mika, 'remove_push_device', { p_endpoint: shared }) // no longer hers to remove
    await send(owner)
    expect((await requests())[0]!.body.devices).toHaveLength(1)
    await t.rpc(carlo, 'remove_push_device', { p_endpoint: shared })
    await send(owner)
    expect(await requests()).toHaveLength(1)
  })
  it('reach the Android app by its Firebase token', async () => {
    const save = (endpoint: string, key: string | null = null) => t.rpc(mika, 'save_push_device', { p_endpoint: endpoint, p_p256dh: key, p_auth: null })
    const phone = `fcm:${'aB3_-:.'.repeat(20)}`
    await save(phone)
    await send(owner)
    expect((await requests())[0]!.body.devices).toEqual([{ endpoint: phone, keys: { p256dh: null, auth: null } }])
    for (const bad of ['fcm:short', `fcm:${'a'.repeat(30)}/../x`, 'https://fcm.googleapis.com/x']) await expect(save(bad), bad).rejects.toThrow(/check constraint/)
    await expect(save(phone, 'B'.repeat(87))).rejects.toThrow(/check constraint/)
    await t.rpc(mika, 'remove_push_device', { p_endpoint: phone })
    await send(owner)
    expect(await requests()).toHaveLength(1)
  })
  it('accept only real push services, keep ten devices each, and cannot be read', async () => {
    for (const bad of ['http://fcm.googleapis.com/x', 'https://evil.test/fcm.googleapis.com/', 'https://fcm.googleapis.com.evil.test/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com@evil.test/x']) {
      await expect(device(mika, bad), bad).rejects.toThrow(/check constraint/)
    }
    for (let i = 0; i < 12; i++) await device(mika)
    await send(owner)
    expect((await requests())[0]!.body.devices).toHaveLength(10)
    await expect(t.as(mika, 'select * from public.push_devices')).rejects.toThrow(/permission denied/)
    await expect(t.rpc(null, 'remove_push_device', { p_endpoint: 'x' })).rejects.toThrow(/permission denied/)
  })
})
