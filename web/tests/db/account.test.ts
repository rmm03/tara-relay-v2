import { randomUUID } from 'node:crypto'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDatabase, type Row, type TestDatabase } from './harness'

let t: TestDatabase
let owner: string, mika: string, carlo: string, trip: string
beforeAll(async () => { t = await createDatabase() })
beforeEach(async () => {
  ;[owner, mika, carlo] = (await Promise.all(['Reymark', 'Mika', 'Carlo'].map(t.user))) as [string, string, string]
  trip = await t.trip(owner)
  await t.join(owner, trip, mika, carlo)
})
const remove = (user: string) => t.rpc(user, 'delete_account')
const files = (user: string) => t.rpc<string[]>(user, 'account_files')
const snapshot = (user: string) => t.rpc<Record<string, Row[]>>(user, 'get_trip_snapshot', { p_trip_id: trip })
const count = async (sql: string, ...params: unknown[]) => (await t.db.query<{ n: number }>(`select count(*)::int as n from ${sql}`, params)).rows[0]!.n
async function photo(user: string) {
  const id = randomUUID()
  const name = `${trip}/${id}.jpg`
  await t.as(user, `insert into storage.objects (bucket_id, name, owner_id) values ('trip-photos', $1, $2)`, [name, user])
  await t.rpc(user, 'add_photo', { p_trip_id: trip, p_id: id })
  return name
}
const erase = async (user: string) => { for (const name of await files(user)) await t.as(user, 'delete from storage.objects where name = $1', [name]) }
async function expense(payer: string, among: string[], amount: number) {
  const ids = await Promise.all(among.map((u) => t.memberId(trip, u)))
  await t.rpc(payer, 'save_expense', { p_trip_id: trip, p_id: randomUUID(), p_name: 'Fuel', p_category: 'Fuel', p_payer_id: await t.memberId(trip, payer), p_amount: amount, p_shares: Object.fromEntries(ids.map((id) => [id, amount / ids.length])), p_expected_revision: 0, p_request_id: randomUUID() })
}

describe('deleting an account', () => {
  it('erases the person but leaves the group’s money exactly as it was', async () => {
    await expense(mika, [owner, mika, carlo], 3000)
    await expense(owner, [owner, mika], 1000)
    await t.rpc(mika, 'send_message', { p_trip_id: trip, p_id: randomUUID(), p_body: 'my number is 0917-555-0100', p_alert: null, p_composed_at: new Date() })
    await t.rpc(mika, 'save_vehicle', { p_trip_id: trip, p_model: 'Montero', p_icon: 'montero-white.png' })
    const { id } = await t.rpc<{ id: string }>(mika, 'start_sharing', { p_trip_id: trip })
    await t.rpc(mika, 'publish_position', { p_session_id: id, p_seq: 1, p_lat: 16, p_lng: 120, p_accuracy_m: 5, p_speed_mps: 1, p_heading_deg: null, p_captured_at: new Date() })
    const her = await t.memberId(trip, mika)
    await t.rpc(owner, 'save_packing_item', { p_trip_id: trip, p_id: randomUUID(), p_name: 'Tent', p_category: 'Shared', p_assignee_id: her, p_packed: false, p_expected_revision: 0, p_request_id: randomUUID() })
    const before = await snapshot(owner)
    await remove(mika)

    const after = await snapshot(owner)
    expect(after.expenses).toEqual(before.expenses)
    expect(after.members!.find((m) => m.id === her)).toMatchObject({ name: 'Deleted member', active: false })
    expect(after).toMatchObject({ messages: [], vehicles: [], positions: [], sharing: [], packing: [{ assigneeId: null }] })
    expect(JSON.stringify(after)).not.toMatch(/Mika|0917-555|Montero/)
    expect(await count('auth.users where id = $1', mika)).toBe(0)
    expect(await count('public.profiles where id = $1', mika)).toBe(0)
    expect(await count('public.sharing_sessions where user_id = $1', mika)).toBe(0)
  })
  it('is safe to repeat, and an old sign-in token opens nothing', async () => {
    await remove(mika)
    await remove(mika)
    expect(await snapshot(mika)).toBeNull()
    await expect(t.rpc(mika, 'save_profile', { p_display_name: 'Back' })).rejects.toThrow()
  })
  it('hands an owned trip to an organizer, even after it has ended', async () => {
    await t.rpc(owner, 'set_member_role', { p_trip_id: trip, p_member_id: await t.memberId(trip, carlo), p_role: 'organizer' })
    await t.rpc(owner, 'end_trip', { p_trip_id: trip, p_expected_revision: 1 })
    await remove(owner)
    const { members } = await snapshot(carlo)
    expect(members!.filter((m) => m.role === 'owner').map((m) => m.name)).toEqual(['Carlo'])
  })
  it('deletes a trip once nobody is left on it, and tells deleted members apart until then', async () => {
    await expense(mika, [owner, mika, carlo], 3000)
    await t.rpc(owner, 'record_settlement', { p_trip_id: trip, p_id: randomUUID(), p_to_id: await t.memberId(trip, mika), p_amount: 1000 })
    await t.rpc(mika, 'save_packing_item', { p_trip_id: trip, p_id: randomUUID(), p_name: 'Tent', p_category: 'Shared', p_assignee_id: await t.memberId(trip, owner), p_packed: false, p_expected_revision: 0, p_request_id: randomUUID() })
    await photo(mika)
    await erase(mika)
    await remove(mika)
    await remove(carlo)
    expect((await snapshot(owner)).members!.map((m) => m.name).sort()).toEqual(['Deleted member', 'Deleted member 2', 'Reymark'])
    await remove(owner)
    for (const table of ['trips where id', 'trip_members where trip_id', 'expenses where trip_id', 'photos where trip_id']) expect(await count(`public.${table} = $1`, trip), table).toBe(0)
  })
  it('refuses while photo files remain, then removes them from the album', async () => {
    const [hers, his] = [await photo(mika), await photo(carlo)]
    expect(await files(mika)).toEqual([hers])
    await expect(remove(mika)).rejects.toThrow('UNKNOWN')
    await erase(mika)
    await remove(mika)
    expect((await snapshot(owner)).photos).toHaveLength(1)
    expect((await t.as(owner, 'select name from storage.objects')).map((r) => r.name)).toEqual([his])
  })
  it('reaches photos in trips already left, and other people’s in a trip about to be deleted', async () => {
    const [hers, his] = [await photo(mika), await photo(carlo)]
    await t.rpc(mika, 'leave_trip', { p_trip_id: trip })
    await t.rpc(carlo, 'leave_trip', { p_trip_id: trip })
    expect(await files(mika)).toEqual([hers])
    expect((await files(owner)).sort()).toEqual([hers, his].sort())
    await erase(mika)
    await remove(mika)
    await erase(owner)
    await remove(owner)
    expect(await count('storage.objects where name like $1', `${trip}/%`)).toBe(0)
  })
  it('gives signed-out visitors nothing', async () => {
    for (const fn of ['account_files', 'delete_account']) await expect(t.rpc(null, fn)).rejects.toThrow(/permission denied/)
  })
})
