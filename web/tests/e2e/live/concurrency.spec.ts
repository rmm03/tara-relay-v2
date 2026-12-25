import { expect, test } from '@playwright/test'
import { signIn } from './people'

/** Needs real parallel connections, which the in-process database tests cannot provide. */
test('simultaneous actions neither deadlock nor leave a trip without an owner', async ({ browser }) => {
  const [owner, mika] = await Promise.all([signIn(browser, 'Reymark'), signIn(browser, 'Mika')])
  const newTrip = async () => {
    const id = await owner.api('create_trip', { p_request_id: crypto.randomUUID(), p_name: 'T', p_origin: 'A', p_destination: 'B', p_distance_km: 1 })
    await mika.api('join_trip', { p_code: await owner.api('create_invite', { p_trip_id: id }) })
    return id as string
  }
  type Snapshot = { myMemberId: string; members: { id: string; role: string; active: boolean }[]; vehicles: unknown[]; expenses: unknown[]; messages: unknown[] }
  const snapshot = async (p: typeof owner, id: string) => (await p.api('get_trip_snapshot', { p_trip_id: id })) as Snapshot | null

  for (let round = 0; round < 8; round++) {
    const id = await newTrip()
    await Promise.all([owner, mika].map((p) => p.api('save_vehicle', { p_trip_id: id, p_model: 'Car', p_icon: 'civic.png' })))
    const sessions = await Promise.all([owner, mika, owner, mika].map((p) => p.api('start_sharing', { p_trip_id: id })))
    for (const s of sessions) expect(s).toHaveProperty('expiresAt')

    // Double-tapped requests are stored once.
    const me = (await snapshot(owner, id))!.myMemberId
    const expense = { p_trip_id: id, p_id: crypto.randomUUID(), p_name: 'Gas', p_category: 'Fuel', p_payer_id: me, p_amount: 100, p_shares: { [me]: 100 }, p_expected_revision: 0, p_request_id: crypto.randomUUID() }
    expect(await Promise.all([1, 2, 3].map(() => owner.api('save_expense', expense)))).toEqual([1, 1, 1])
    const alert = { p_trip_id: id, p_id: crypto.randomUUID(), p_body: 'I need to refuel', p_alert: 'fuel' }
    expect(await Promise.all([1, 2, 3].map(() => owner.api('send_message', alert)))).toEqual([alert.p_id, alert.p_id, alert.p_id])
    expect(await snapshot(owner, id)).toMatchObject({ expenses: [{}], messages: [{}] })

    const stop = { p_trip_id: id, p_id: crypto.randomUUID(), p_name: 'Sison', p_activity: '', p_scheduled_at: new Date(), p_visited: false, p_expected_revision: 0, p_request_id: crypto.randomUUID() }
    expect(await Promise.all([1, 2, 3].map(() => owner.api('save_stop', stop)))).toEqual([1, 1, 1])
    const poll = { p_trip_id: id, p_id: crypto.randomUUID(), p_question: 'Where?', p_options: ['A', 'B'] }
    expect(await Promise.all([1, 2, 3].map(() => owner.api('create_poll', poll)))).toEqual([poll.p_id, poll.p_id, poll.p_id])

    const her = (await snapshot(mika, id))!.myMemberId
    await Promise.all([owner.api('set_member_role', { p_trip_id: id, p_member_id: her, p_role: 'owner' }), mika.api('leave_trip', { p_trip_id: id })])
    const after = (await snapshot(owner, id))!
    expect(after.members.filter((m) => m.role === 'owner' && m.active)).toHaveLength(1)
  }
})
