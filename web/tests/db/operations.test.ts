import { randomUUID } from 'node:crypto'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDatabase, type Row, type TestDatabase } from './harness'

let t: TestDatabase
let owner: string, mika: string, trip: string, me: string, her: string
beforeAll(async () => { t = await createDatabase() })
beforeEach(async () => {
  ;[owner, mika] = await Promise.all([t.user('Reymark'), t.user('Mika')])
  trip = await t.trip(owner)
  await t.join(owner, trip, mika)
  ;[me, her] = [await t.memberId(trip, owner), await t.memberId(trip, mika)]
})
const snapshot = (user = mika) => t.rpc<Record<string, Row[]>>(user, 'get_trip_snapshot', { p_trip_id: trip })

describe('location sharing', () => {
  let session: string
  const publish = (seq: number, over: Row = {}, user = owner) =>
    t.rpc<number>(user, 'publish_position', { p_session_id: session, p_seq: seq, p_lat: 16 + seq / 1000, p_lng: 120, p_accuracy_m: 5, p_speed_mps: seq, p_heading_deg: null, p_captured_at: new Date(), ...over })
  const start = async () => { session = (await t.rpc<{ id: string }>(owner, 'start_sharing', { p_trip_id: trip })).id }
  beforeEach(async () => {
    await t.rpc(owner, 'save_vehicle', { p_trip_id: trip, p_model: 'Xpander', p_icon: 'xpander-black.png' })
    await start()
  })

  it('needs a vehicle, so passengers are never tracked', async () => {
    await expect(t.rpc(mika, 'start_sharing', { p_trip_id: trip })).rejects.toThrow('VEHICLE_REQUIRED')
  })
  it('keeps only the newest sample and ignores late or repeated ones', async () => {
    expect([await publish(2), await publish(1), await publish(2, { p_speed_mps: 99 })]).toEqual([2, 2, 2])
    expect((await snapshot()).positions).toMatchObject([{ seq: 2, speedMps: 2 }])
    expect((await t.db.query('select * from public.vehicle_positions where trip_id = $1', [trip])).rows).toHaveLength(1)
  })
  it('accepts a missing speed but no impossible values', async () => {
    expect(await publish(1, { p_speed_mps: null })).toBe(1)
    for (const bad of [{ p_lat: 91 }, { p_lng: -181 }, { p_accuracy_m: -1 }, { p_speed_mps: -1 }, { p_lat: 'NaN' }]) await expect(publish(5, bad)).rejects.toThrow()
    await expect(publish(5, { p_captured_at: new Date(Date.now() + 60_000) })).rejects.toThrow('IMPLAUSIBLE_TIME')
    await expect(publish(5, { p_captured_at: new Date(Date.now() - 600_000) })).rejects.toThrow('IMPLAUSIBLE_TIME')
  })
  it('will not let another member publish for this vehicle', async () => {
    await expect(publish(1, {}, mika)).rejects.toThrow('NOT_FOUND')
  })
  it('clears the marker on stop and refuses the old session after a restart', async () => {
    await publish(1)
    await t.rpc(owner, 'stop_sharing', { p_trip_id: trip })
    expect(await snapshot()).toMatchObject({ positions: [], sharing: [] })
    await expect(publish(2)).rejects.toThrow('SHARING_ENDED')
    const old = session
    await start()
    expect(session).not.toBe(old)
    await expect(publish(3, { p_session_id: old })).rejects.toThrow('SHARING_ENDED')
    expect(await publish(1)).toBe(1)
  })
  it('hides the position at expiry with no cleanup job, then purges it', async () => {
    await publish(1)
    await t.db.query(`update public.sharing_sessions set expires_at = now() where id = $1`, [session])
    expect(await snapshot()).toMatchObject({ positions: [], sharing: [] })
    await expect(publish(2)).rejects.toThrow('SHARING_ENDED')
    await t.db.query('select private.purge_expired_tracking()')
    expect((await t.db.query('select * from public.vehicle_positions where trip_id = $1', [trip])).rows).toEqual([])
  })
  describe('with a publish token', () => {
    const token = () => t.rpc<string>(owner, 'create_publish_token', { p_session_id: session })
    const send = (p_token: string, seq: number, over: Row = {}, user: string | null = null) =>
      t.rpc<number>(user, 'publish_with_token', { p_token, p_seq: seq, p_lat: 16, p_lng: 120, p_accuracy_m: 5, p_speed_mps: 1, p_heading_deg: null, p_age_ms: 0, ...over })

    it('publishes with no sign-in, dated by the age of the reading', async () => {
      const key = await token()
      expect([await send(key, 2, { p_age_ms: 20_000 }), await send(key, 1)]).toEqual([2, 2])
      const [position] = (await snapshot()).positions as { capturedAt: number; receivedAt: number }[]
      expect(Math.round((position!.receivedAt - position!.capturedAt) / 1000)).toBe(20)
      for (const bad of [{ p_lat: 91 }, { p_accuracy_m: -1 }, { p_age_ms: 600_000 }, { p_age_ms: null }]) await expect(send(key, 5, bad)).rejects.toThrow()
    })
    it('is only for the driver, their own live session, and the newest token', async () => {
      await expect(t.rpc(mika, 'create_publish_token', { p_session_id: session })).rejects.toThrow('NOT_FOUND')
      await expect(t.rpc(null, 'create_publish_token', { p_session_id: session })).rejects.toThrow(/permission denied/)
      const old = await token()
      const key = await token()
      await expect(send(old, 1)).rejects.toThrow('NOT_FOUND')
      await expect(send('', 1)).rejects.toThrow('NOT_FOUND')
      expect(await send(key, 1)).toBe(1)
    })
    it('dies with the session and does not carry over to the next', async () => {
      const key = await token()
      await send(key, 1)
      await t.rpc(owner, 'stop_sharing', { p_trip_id: trip })
      await expect(send(key, 2)).rejects.toThrow('SHARING_ENDED')
      await expect(token()).rejects.toThrow('SHARING_ENDED')
      await start()
      await expect(send(key, 3)).rejects.toThrow('SHARING_ENDED')
      expect((await snapshot()).positions).toEqual([])
    })
    it('stops at expiry and when the driver is removed', async () => {
      const key = await token()
      await t.db.query('update public.sharing_sessions set expires_at = now() where id = $1', [session])
      await expect(send(key, 1)).rejects.toThrow('SHARING_ENDED')
      await t.rpc(mika, 'save_vehicle', { p_trip_id: trip, p_model: 'Montero', p_icon: 'montero-white.png' })
      const hers = (await t.rpc<{ id: string }>(mika, 'start_sharing', { p_trip_id: trip })).id
      const herKey = await t.rpc<string>(mika, 'create_publish_token', { p_session_id: hers })
      await send(herKey, 1)
      await t.rpc(owner, 'remove_member', { p_trip_id: trip, p_member_id: her })
      await expect(send(herKey, 2)).rejects.toThrow('SHARING_ENDED')
    })
    it('is stored only as a digest nobody can read', async () => {
      const key = await token()
      expect(JSON.stringify((await t.db.query(`select encode(digest, 'escape') as d, session_id from private.publish_tokens`)).rows)).not.toContain(key)
      await expect(t.as(owner, 'select * from private.publish_tokens')).rejects.toThrow(/permission denied/)
      await expect(t.as(null, 'select * from private.publish_tokens')).rejects.toThrow(/permission denied/)
    })
  })
  it.each(['remove', 'end'])('stops tracking when members %s', async (how) => {
    await t.rpc(owner, 'set_member_role', { p_trip_id: trip, p_member_id: her, p_role: 'owner' })
    await publish(1)
    if (how === 'remove') await t.rpc(mika, 'remove_member', { p_trip_id: trip, p_member_id: me })
    else {
      const revision = ((await snapshot()).trip as unknown as { revision: number }).revision
      await t.rpc(mika, 'end_trip', { p_trip_id: trip, p_expected_revision: revision })
      await t.rpc(mika, 'end_trip', { p_trip_id: trip, p_expected_revision: revision }) // replay
      await expect(t.rpc(owner, 'start_sharing', { p_trip_id: trip })).rejects.toThrow('TRIP_ENDED')
    }
    expect(await snapshot()).toMatchObject({ positions: [], sharing: [] })
    await expect(publish(2)).rejects.toThrow('SHARING_ENDED')
  })
})

describe('alerts', () => {
  const alert = { p_id: randomUUID(), p_body: 'I need to refuel', p_alert: 'fuel' }
  it('creates one alert however often it is retried, and records the receipt', async () => {
    const args = { ...alert, p_id: randomUUID(), p_trip_id: trip }
    for (let i = 0; i < 3; i++) await t.rpc(owner, 'send_message', args)
    for (let i = 0; i < 2; i++) await t.rpc(mika, 'ack_alert', { p_trip_id: trip, p_message_id: args.p_id })
    expect((await snapshot(owner)).messages).toMatchObject([{ text: 'I need to refuel', alert: 'fuel', acknowledgedBy: [her] }])
  })
  it('does not let the sender acknowledge their own alert, or anyone acknowledge chat', async () => {
    const id = await t.rpc(owner, 'send_message', { ...alert, p_id: randomUUID(), p_trip_id: trip })
    await expect(t.rpc(owner, 'ack_alert', { p_trip_id: trip, p_message_id: id })).rejects.toThrow('NOT_FOUND')
    const chat = await t.rpc(owner, 'send_message', { p_trip_id: trip, p_id: randomUUID(), p_body: 'hello' })
    await expect(t.rpc(mika, 'ack_alert', { p_trip_id: trip, p_message_id: chat })).rejects.toThrow('NOT_FOUND')
  })
  it('refuses an SOS that was composed long before it arrived', async () => {
    await expect(t.rpc(owner, 'send_message', { p_trip_id: trip, p_id: randomUUID(), p_body: 'SOS', p_alert: 'sos', p_composed_at: new Date(Date.now() - 300_000) })).rejects.toThrow('ALERT_EXPIRED')
  })
  it('refuses to reuse another member’s message id', async () => {
    const id = await t.rpc(owner, 'send_message', { ...alert, p_id: randomUUID(), p_trip_id: trip })
    await expect(t.rpc(mika, 'send_message', { ...alert, p_id: id, p_trip_id: trip })).rejects.toThrow('CONFLICT')
  })
  it('limits flooding', async () => {
    for (let i = 0; i < 30; i++) await t.rpc(owner, 'send_message', { p_trip_id: trip, p_id: randomUUID(), p_body: 'hi' })
    await expect(t.rpc(owner, 'send_message', { p_trip_id: trip, p_id: randomUUID(), p_body: 'hi' })).rejects.toThrow('RATE_LIMITED')
  })
})

describe('planning', () => {
  const stop = (user: string, id: string, revision: number, over: Row = {}) =>
    t.rpc<number>(user, 'save_stop', { p_trip_id: trip, p_id: id, p_name: 'Sison', p_activity: 'Coffee', p_scheduled_at: new Date(), p_visited: false, p_expected_revision: revision, p_request_id: randomUUID(), ...over })
  it('reports a conflict on simultaneous edits instead of overwriting', async () => {
    const id = randomUUID()
    expect(await stop(owner, id, 0)).toBe(1)
    expect(await stop(mika, id, 1, { p_name: 'Rosario' })).toBe(2)
    await expect(stop(owner, id, 1, { p_name: 'Pugo' })).rejects.toThrow('CONFLICT')
    expect((await snapshot()).stops).toMatchObject([{ name: 'Rosario', revision: 2 }])
  })
  it('treats a retried edit as success', async () => {
    const [id, request] = [randomUUID(), { p_request_id: randomUUID() }]
    await stop(owner, id, 0)
    expect([await stop(owner, id, 1, request), await stop(owner, id, 1, request)]).toEqual([2, 2])
  })
  it('rejects assigning an item to someone outside the trip', async () => {
    const stranger = await t.user('Stranger')
    const other = await t.memberId(await t.trip(stranger), stranger)
    await expect(t.rpc(owner, 'save_packing_item', { p_trip_id: trip, p_id: randomUUID(), p_name: 'Kit', p_category: 'Shared', p_assignee_id: other, p_packed: false, p_expected_revision: 0, p_request_id: randomUUID() })).rejects.toThrow()
  })
  it('keeps one changeable vote per member until the poll closes', async () => {
    const poll = await t.rpc(owner, 'create_poll', { p_trip_id: trip, p_id: randomUUID(), p_question: 'Where to next?', p_options: ['Picnic', 'Café'] })
    const options = await t.as<{ id: string }>(owner, 'select id from public.poll_options where poll_id = $1 order by position', [poll])
    const vote = (user: string, i: number) => t.rpc(user, 'cast_vote', { p_trip_id: trip, p_poll_id: poll, p_option_id: options[i]!.id })
    await vote(mika, 0); await vote(owner, 0); await vote(owner, 1)
    expect((await snapshot()).polls![0]!.votes).toEqual({ [her]: options[0]!.id, [me]: options[1]!.id })
    await expect(t.rpc(mika, 'close_poll', { p_trip_id: trip, p_poll_id: poll })).rejects.toThrow('FORBIDDEN')
    await t.rpc(owner, 'close_poll', { p_trip_id: trip, p_poll_id: poll })
    await expect(vote(mika, 1)).rejects.toThrow('POLL_CLOSED')
  })
})

describe('wallet', () => {
  const expense = (user: string, over: Row = {}) =>
    t.rpc<number>(user, 'save_expense', { p_trip_id: trip, p_id: randomUUID(), p_name: 'Gasoline', p_category: 'Fuel', p_payer_id: me, p_amount: 10_001, p_shares: { [me]: 5001, [her]: 5000 }, p_expected_revision: 0, p_request_id: randomUUID(), ...over })
  it('charges once when a save is retried', async () => {
    const args = { p_id: randomUUID(), p_request_id: randomUUID() }
    expect([await expense(owner, args), await expense(owner, args)]).toEqual([1, 1])
    expect((await snapshot()).expenses).toMatchObject([{ amount: 10_001, shares: { [me]: 5001, [her]: 5000 } }])
  })
  it('rejects shares that do not add up or are malformed', async () => {
    for (const p_shares of [{ [me]: 10_000 }, {}, { [me]: 10_002, [her]: -1 }, { [me]: 10_001.0001 }, []]) await expect(expense(owner, { p_shares })).rejects.toThrow('SHARES_MISMATCH')
    await expect(expense(owner, { p_shares: { [randomUUID()]: 10_001 } })).rejects.toThrow('INVALID_PARTICIPANT')
    expect((await snapshot()).expenses).toEqual([])
  })
  it('archives each version, and lets only the author or an organizer change it', async () => {
    const id = randomUUID()
    await expense(owner, { p_id: id })
    await expect(expense(mika, { p_id: id, p_expected_revision: 1 })).rejects.toThrow('FORBIDDEN')
    await expense(owner, { p_id: id, p_expected_revision: 1, p_amount: 10_000, p_shares: { [her]: 10_000 } })
    await expect(expense(owner, { p_id: id, p_expected_revision: 1 })).rejects.toThrow('CONFLICT')
    await t.rpc(owner, 'void_expense', { p_trip_id: trip, p_id: id, p_expected_revision: 2 })
    await t.rpc(owner, 'void_expense', { p_trip_id: trip, p_id: id, p_expected_revision: 2 }) // replay
    expect((await snapshot()).expenses).toEqual([])
    expect((await t.db.query('select revision from private.expense_history where expense_id = $1 order by 1', [id])).rows).toEqual([{ revision: 1 }, { revision: 2 }])
  })
  it('keeps a departed member’s shares but blocks new ones', async () => {
    const id = randomUUID()
    await expense(owner, { p_id: id })
    await t.rpc(mika, 'leave_trip', { p_trip_id: trip })
    expect(await snapshot(owner)).toMatchObject({ expenses: [{ shares: { [her]: 5000 } }], members: [{ active: true }, { name: 'Mika', active: false }] })
    await expense(owner, { p_id: id, p_expected_revision: 1, p_name: 'Gas' })
    await expect(expense(owner)).rejects.toThrow('INVALID_PARTICIPANT')
  })
  it('counts a settlement only when its recipient confirms, even after the trip ends', async () => {
    const id = randomUUID()
    const record = () => t.rpc(mika, 'record_settlement', { p_trip_id: trip, p_id: id, p_to_id: me, p_amount: 5000 })
    await t.rpc(owner, 'end_trip', { p_trip_id: trip, p_expected_revision: 1 })
    await record(); await record()
    await expect(t.rpc(mika, 'confirm_settlement', { p_trip_id: trip, p_id: id })).rejects.toThrow('FORBIDDEN')
    expect((await snapshot()).settlements).toMatchObject([{ confirmed: false }])
    await t.rpc(owner, 'confirm_settlement', { p_trip_id: trip, p_id: id })
    expect((await snapshot()).settlements).toMatchObject([{ amount: 5000, confirmed: true }])
  })
})
