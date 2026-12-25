import { createHmac } from 'node:crypto'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDatabase, type TestDatabase } from './harness'

let t: TestDatabase
let owner: string, mika: string, outsider: string, trip: string
const SECRET = 'a-test-secret/with+symbols'
beforeAll(async () => { t = await createDatabase() })
beforeEach(async () => {
  await t.db.exec(`delete from vault.decrypted_secrets; insert into vault.decrypted_secrets values ('livekit_api_key', 'key1'), ('livekit_api_secret', '${SECRET}')`)
  ;[owner, mika, outsider] = (await Promise.all(['Reymark', 'Mika', 'Outsider'].map(t.user))) as [string, string, string]
  trip = await t.trip(owner)
  await t.join(owner, trip, mika)
})
const token = (user: string | null) => t.rpc<string>(user, 'voice_token', { p_trip_id: trip })
interface Claims { iss: string; sub: string; exp: number; nbf: number; video: Record<string, unknown> }
const read = (jwt: string) => JSON.parse(Buffer.from(jwt.split('.')[1]!, 'base64url').toString()) as Claims

describe('convoy radio access', () => {
  it('gives a member a correctly signed, short pass to speak and listen only', async () => {
    const jwt = await token(mika)
    const [head, body, signature] = jwt.split('.')
    expect(signature).toBe(createHmac('sha256', SECRET).update(`${head}.${body}`).digest('base64url'))
    const claims = read(jwt)
    expect(claims).toMatchObject({ iss: 'key1', sub: await t.memberId(trip, mika), video: { roomJoin: true, canPublishSources: ['microphone'], canPublishData: false } })
    expect(claims.exp - Date.now() / 1000).toBeLessThanOrEqual(301)
    expect(jwt).not.toContain(SECRET)
  })
  it('puts everyone in the same room, and in a new one as soon as someone is removed', async () => {
    const before = read(await token(owner)).video.room
    expect(read(await token(mika)).video.room).toBe(before)
    await t.rpc(owner, 'remove_member', { p_trip_id: trip, p_member_id: await t.memberId(trip, mika) })
    expect(read(await token(owner)).video.room).not.toBe(before)
    await expect(token(mika)).rejects.toThrow('NOT_FOUND')
  })
  it('refuses outsiders, signed-out visitors and ended trips', async () => {
    await expect(token(outsider)).rejects.toThrow('NOT_FOUND')
    await expect(token(null)).rejects.toThrow(/permission denied/)
    await t.rpc(owner, 'end_trip', { p_trip_id: trip, p_expected_revision: 1 })
    await expect(token(owner)).rejects.toThrow('TRIP_ENDED')
  })
  it('says voice is unavailable until the keys are stored, and never exposes them', async () => {
    await expect(t.as(owner, 'select * from vault.decrypted_secrets')).rejects.toThrow(/permission denied/)
    await t.db.exec('delete from vault.decrypted_secrets')
    await expect(token(owner)).rejects.toThrow('VOICE_UNAVAILABLE')
  })
})
