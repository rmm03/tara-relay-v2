import { randomUUID } from 'node:crypto'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDatabase, type TestDatabase } from './harness'

let t: TestDatabase
let owner: string, mika: string, outsider: string, trip: string, code: string
beforeAll(async () => { t = await createDatabase() })
beforeEach(async () => {
  ;[owner, mika, outsider] = await Promise.all([t.user('Reymark'), t.user('Mika'), t.user('Outsider')])
  trip = await t.trip(owner)
  code = await t.join(owner, trip, mika)
})
const roster = (user: string) => t.as(user, 'select * from public.trip_members where trip_id = $1 and removed_at is null', [trip])

describe('membership', () => {
  it('starts a new trip with only its real creator', async () => {
    const fresh = await t.trip(owner)
    const snapshot = await t.rpc<Record<string, unknown[]>>(owner, 'get_trip_snapshot', { p_trip_id: fresh })
    expect(snapshot.members).toHaveLength(1)
    for (const key of ['vehicles', 'positions', 'stops', 'packing', 'polls', 'messages', 'expenses']) expect(snapshot[key]).toEqual([])
  })
  it('replays createTrip without a second trip', async () => {
    const args = { p_request_id: randomUUID(), p_name: 'A', p_origin: 'B', p_destination: 'C', p_distance_km: 1 }
    expect(await t.rpc(owner, 'create_trip', args)).toBe(await t.rpc(owner, 'create_trip', args))
  })
  it('lets two people share one trip', async () => {
    expect(await roster(owner)).toHaveLength(2)
    expect(await roster(mika)).toHaveLength(2)
  })
  it('does not spend an invite use on a duplicate join', async () => {
    await t.rpc(mika, 'join_trip', { p_code: code })
    const { rows } = await t.db.query('select uses from public.trip_invites where trip_id = $1 and revoked_at is null', [trip])
    expect(rows).toEqual([{ uses: 1 }])
  })
  it('requires the owner to hand over before leaving', async () => {
    await expect(t.rpc(owner, 'leave_trip', { p_trip_id: trip })).rejects.toThrow('OWNER_MUST_TRANSFER')
    await t.rpc(owner, 'set_member_role', { p_trip_id: trip, p_member_id: await t.memberId(trip, mika), p_role: 'owner' })
    await t.rpc(owner, 'leave_trip', { p_trip_id: trip })
    expect(await roster(mika)).toMatchObject([{ role: 'owner' }])
    expect(await roster(owner)).toEqual([])
  })
  it('keeps administration away from ordinary members', async () => {
    const target = await t.memberId(trip, owner)
    await expect(t.rpc(mika, 'create_invite', { p_trip_id: trip })).rejects.toThrow('FORBIDDEN')
    await expect(t.rpc(mika, 'remove_member', { p_trip_id: trip, p_member_id: target })).rejects.toThrow('FORBIDDEN')
    await expect(t.rpc(mika, 'set_member_role', { p_trip_id: trip, p_member_id: await t.memberId(trip, mika), p_role: 'owner' })).rejects.toThrow('FORBIDDEN')
    await expect(t.rpc(mika, 'end_trip', { p_trip_id: trip, p_expected_revision: 1 })).rejects.toThrow('FORBIDDEN')
  })
  it('leading the convoy grants no administration', async () => {
    const vehicle = await t.rpc(mika, 'save_vehicle', { p_trip_id: trip, p_model: 'Montero', p_icon: 'montero-white.png' })
    await t.rpc(owner, 'set_convoy_role', { p_trip_id: trip, p_vehicle_id: vehicle, p_role: 'leader' })
    await expect(t.rpc(mika, 'create_invite', { p_trip_id: trip })).rejects.toThrow('FORBIDDEN')
  })
  it('moves the leader role instead of allowing two', async () => {
    const a = await t.rpc(owner, 'save_vehicle', { p_trip_id: trip, p_model: 'Xpander', p_icon: 'xpander-black.png' })
    const b = await t.rpc(mika, 'save_vehicle', { p_trip_id: trip, p_model: 'Montero', p_icon: 'montero-white.png' })
    for (const id of [a, b]) await t.rpc(owner, 'set_convoy_role', { p_trip_id: trip, p_vehicle_id: id, p_role: 'leader' })
    expect(await t.as(owner, `select id from public.vehicles where trip_id = $1 and convoy_role = 'leader'`, [trip])).toEqual([{ id: b }])
  })
})

describe('invitations', () => {
  const join = (user: string, value: string) => t.rpc(user, 'join_trip', { p_code: value })
  it('accepts a code typed in lower case with separators', async () => {
    expect(await join(outsider, `${code.slice(0, 5).toLowerCase()}-${code.slice(5)}`)).toEqual({ tripId: trip })
  })
  it('refuses revoked, expired, used-up and ended invites with one answer', async () => {
    const refused = { error: 'INVALID_INVITE' }
    await t.rpc(owner, 'revoke_invites', { p_trip_id: trip })
    expect(await join(outsider, code)).toEqual(refused)
    const expired = await t.rpc<string>(owner, 'create_invite', { p_trip_id: trip })
    await t.db.query(`update public.trip_invites set expires_at = now() where trip_id = $1`, [trip])
    expect(await join(outsider, expired)).toEqual(refused)
    const single = await t.rpc<string>(owner, 'create_invite', { p_trip_id: trip, p_hours: 1, p_max_uses: 1 })
    expect(await join(await t.user('First'), single)).toEqual({ tripId: trip })
    expect(await join(outsider, single)).toEqual(refused)
    const late = await t.rpc<string>(owner, 'create_invite', { p_trip_id: trip })
    await t.rpc(owner, 'end_trip', { p_trip_id: trip, p_expected_revision: 1 })
    expect(await join(outsider, late)).toEqual(refused)
  })
  it('limits guessing, even with a valid code afterwards', async () => {
    for (let i = 0; i < 8; i++) expect(await join(outsider, `WRONG${i}`)).toEqual({ error: 'INVALID_INVITE' })
    expect(await join(outsider, code)).toEqual({ error: 'RATE_LIMITED' })
  })
  it('stores only a digest, and never exposes it', async () => {
    const { rows } = await t.db.query('select code_digest from public.trip_invites where trip_id = $1', [trip])
    expect(JSON.stringify(rows)).not.toContain(code)
    await expect(t.as(owner, 'select * from public.trip_invites')).rejects.toThrow(/permission denied/)
  })
  it('stops a removed member from rejoining with the old code', async () => {
    await t.rpc(owner, 'remove_member', { p_trip_id: trip, p_member_id: await t.memberId(trip, mika) })
    expect(await join(mika, code)).toEqual({ error: 'INVALID_INVITE' })
  })
})

describe('isolation', () => {
  const tables = ['trips', 'trip_members', 'vehicles', 'sharing_sessions', 'vehicle_positions', 'messages', 'acknowledgements', 'stops', 'packing_items', 'polls', 'poll_options', 'votes', 'expenses', 'expense_shares', 'settlements', 'photos']

  async function fill() {
    const [me, her] = [await t.memberId(trip, owner), await t.memberId(trip, mika)]
    await t.rpc(owner, 'save_vehicle', { p_trip_id: trip, p_model: 'Xpander', p_icon: 'xpander-black.png' })
    const session = await t.rpc<{ id: string }>(owner, 'start_sharing', { p_trip_id: trip })
    await t.rpc(owner, 'publish_position', { p_session_id: session.id, p_seq: 1, p_lat: 16, p_lng: 120, p_accuracy_m: 5, p_speed_mps: 1, p_heading_deg: null, p_captured_at: new Date() })
    const alert = await t.rpc(owner, 'send_message', { p_trip_id: trip, p_id: randomUUID(), p_body: 'I need to refuel', p_alert: 'fuel' })
    await t.rpc(mika, 'ack_alert', { p_trip_id: trip, p_message_id: alert })
    await t.rpc(owner, 'save_stop', { p_trip_id: trip, p_id: randomUUID(), p_name: 'Sison', p_activity: '', p_scheduled_at: new Date(), p_visited: false, p_expected_revision: 0, p_request_id: randomUUID() })
    await t.rpc(owner, 'save_packing_item', { p_trip_id: trip, p_id: randomUUID(), p_name: 'Kit', p_category: 'Shared', p_assignee_id: me, p_packed: false, p_expected_revision: 0, p_request_id: randomUUID() })
    const poll = await t.rpc(owner, 'create_poll', { p_trip_id: trip, p_id: randomUUID(), p_question: 'Where?', p_options: ['A', 'B'] })
    const [option] = await t.as<{ id: string }>(owner, 'select id from public.poll_options where poll_id = $1', [poll])
    await t.rpc(mika, 'cast_vote', { p_trip_id: trip, p_poll_id: poll, p_option_id: option!.id })
    await t.rpc(owner, 'save_expense', { p_trip_id: trip, p_id: randomUUID(), p_name: 'Gas', p_category: 'Fuel', p_payer_id: me, p_amount: 100, p_shares: { [me]: 50, [her]: 50 }, p_expected_revision: 0, p_request_id: randomUUID() })
    await t.rpc(mika, 'record_settlement', { p_trip_id: trip, p_id: randomUUID(), p_to_id: me, p_amount: 50 })
    const photo = randomUUID()
    await t.as(owner, `insert into storage.objects (bucket_id, name, owner_id) values ('trip-photos', $1, $2)`, [`${trip}/${photo}.jpg`, owner])
    await t.rpc(owner, 'add_photo', { p_trip_id: trip, p_id: photo })
    return { session: session.id, alert }
  }
  const visible = async (user: string) => {
    const counts: Record<string, number> = {}
    for (const table of tables) counts[table] = (await t.as(user, `select 1 from public.${table} where ${table === 'trips' ? 'id' : 'trip_id'} = $1`, [trip])).length
    return counts
  }

  it('shows every table to members and none of it to an outsider or a removed member', async () => {
    await fill()
    expect(Object.values(await visible(mika)).every((n) => n > 0)).toBe(true)
    expect(Object.values(await visible(outsider)).every((n) => n === 0)).toBe(true)
    expect(await t.rpc(outsider, 'get_trip_snapshot', { p_trip_id: trip })).toBeNull()
    await t.rpc(owner, 'remove_member', { p_trip_id: trip, p_member_id: await t.memberId(trip, mika) })
    expect(Object.values(await visible(mika)).every((n) => n === 0)).toBe(true)
    expect(await t.rpc(mika, 'get_trip_snapshot', { p_trip_id: trip })).toBeNull()
  })
  it('covers every public table with row-level security', async () => {
    const { rows } = await t.db.query<{ relname: string; relrowsecurity: boolean }>(`select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'`)
    expect(rows.filter((r) => !r.relrowsecurity)).toEqual([])
    expect(rows.map((r) => r.relname).filter((n) => !tables.includes(n)).sort()).toEqual(['profiles', 'push_devices', 'trip_invites'])
  })
  it('allows no direct writes, even by the owner', async () => {
    for (const table of tables) {
      await expect(t.as(owner, `delete from public.${table}`)).rejects.toThrow(/permission denied/)
      await expect(t.as(owner, `insert into public.${table} default values`)).rejects.toThrow(/permission denied/)
    }
  })
  it('gives signed-out visitors nothing', async () => {
    await expect(t.as(null, 'select * from public.trips')).rejects.toThrow(/permission denied/)
    await expect(t.rpc(null, 'join_trip', { p_code: code })).rejects.toThrow(/permission denied/)
    await expect(t.rpc(null, 'get_trip_snapshot', { p_trip_id: trip })).rejects.toThrow(/permission denied/)
  })
  it('keeps private helpers and tables out of reach', async () => {
    await expect(t.as(mika, `select private.detach_member($1, $2)`, [trip, await t.memberId(trip, owner)])).rejects.toThrow(/permission denied/)
    await expect(t.as(mika, `select private.stop_tracking($1)`, [trip])).rejects.toThrow(/permission denied/)
    await expect(t.as(mika, 'select * from private.expense_history')).rejects.toThrow(/permission denied/)
  })
  it('refuses outsider writes and receipts carried across trips', async () => {
    const { session, alert } = await fill()
    await expect(t.rpc(outsider, 'send_message', { p_trip_id: trip, p_id: randomUUID(), p_body: 'hi' })).rejects.toThrow('NOT_FOUND')
    const own = await t.trip(outsider)
    await expect(t.rpc(outsider, 'ack_alert', { p_trip_id: own, p_message_id: alert })).rejects.toThrow('NOT_FOUND')
    await expect(t.rpc(outsider, 'publish_position', { p_session_id: session, p_seq: 9, p_lat: 0, p_lng: 0, p_accuracy_m: 1, p_speed_mps: 0, p_heading_deg: 0, p_captured_at: new Date() })).rejects.toThrow('NOT_FOUND')
  })
  it('authorises realtime channels by membership and sends no content', async () => {
    await fill()
    const listen = (user: string, topic: string) => t.as(user, 'select payload from realtime.messages', [], topic)
    const heard = await listen(mika, `trip:${trip}`)
    expect(heard.length).toBeGreaterThan(0)
    expect(heard.every((m) => Object.keys(m.payload as object).join() === 'table')).toBe(true)
    expect(await listen(outsider, `trip:${trip}`)).toEqual([])
    expect(await listen(mika, 'trip:not-a-uuid')).toEqual([])
  })
})
