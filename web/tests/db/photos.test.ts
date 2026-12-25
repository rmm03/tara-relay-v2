import { randomUUID } from 'node:crypto'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDatabase, type TestDatabase } from './harness'

let t: TestDatabase
let owner: string, mika: string, carlo: string, outsider: string, trip: string
beforeAll(async () => { t = await createDatabase() })
beforeEach(async () => {
  ;[owner, mika, carlo, outsider] = (await Promise.all(['Reymark', 'Mika', 'Carlo', 'Outsider'].map(t.user))) as [string, string, string, string]
  trip = await t.trip(owner)
  await t.join(owner, trip, mika, carlo)
})

/** What the storage service does: insert as the user, with the owner taken from the token. */
const upload = (user: string, name: string) => t.as(user, `insert into storage.objects (bucket_id, name, owner_id) values ('trip-photos', $1, $2)`, [name, user])
const sees = async (user: string, name: string) => (await t.as(user, 'select 1 from storage.objects where name = $1', [name])).length === 1
const erase = async (user: string, name: string) => (await t.as(user, 'delete from storage.objects where name = $1 returning 1', [name])).length
const add = (user: string, id: string, args = {}) => t.rpc(user, 'add_photo', { p_trip_id: trip, p_id: id, ...args })
const remove = (user: string, id: string) => t.rpc(user, 'remove_photo', { p_trip_id: trip, p_id: id })
async function photo(user: string) {
  const id = randomUUID()
  const name = `${trip}/${id}.jpg`
  await upload(user, name)
  await add(user, id, { p_place: ' Sison ' })
  return { id, name }
}

describe('trip photos', () => {
  it('uses a private bucket that takes only JPEGs', async () => {
    const { rows } = await t.db.query('select public, allowed_mime_types from storage.buckets')
    expect(rows).toEqual([{ public: false, allowed_mime_types: ['image/jpeg'] }])
  })
  it('shows a file to the trip only once it is in the album', async () => {
    const id = randomUUID()
    const name = `${trip}/${id}.jpg`
    await upload(mika, name)
    expect([await sees(mika, name), await sees(owner, name)]).toEqual([true, false])
    await add(mika, id)
    await add(mika, id) // retry
    expect([await sees(owner, name), await sees(outsider, name)]).toEqual([true, false])
    expect(await t.rpc(owner, 'get_trip_snapshot', { p_trip_id: trip })).toMatchObject({ photos: [{ id, caption: '', place: null }] })
  })
  it('refuses uploads from outsiders and to unexpected names', async () => {
    await expect(upload(outsider, `${trip}/${randomUUID()}.jpg`)).rejects.toThrow(/row-level security/)
    for (const name of [`${trip}/photo.jpg`, `${trip}/${randomUUID()}.html`, `${randomUUID()}.jpg`, `${trip}/../${randomUUID()}.jpg`]) {
      await expect(upload(mika, name)).rejects.toThrow(/row-level security/)
    }
  })
  it('will not add a photo that was not uploaded, or that someone else uploaded', async () => {
    const id = randomUUID()
    await expect(add(mika, id)).rejects.toThrow('NOT_FOUND')
    await upload(mika, `${trip}/${id}.jpg`)
    await expect(add(carlo, id)).rejects.toThrow('NOT_FOUND')
    await expect(add(outsider, id)).rejects.toThrow('NOT_FOUND')
  })
  it('lets the author or an organizer remove it, and nobody else', async () => {
    const [a, b] = [await photo(mika), await photo(mika)]
    expect(await erase(carlo, a.name)).toBe(0)
    await expect(remove(carlo, a.id)).rejects.toThrow('FORBIDDEN')
    await expect(remove(mika, a.id)).rejects.toThrow('UNKNOWN') // the file is still there
    expect(await erase(mika, a.name)).toBe(1)
    await remove(mika, a.id)
    await remove(mika, a.id) // retry
    expect(await erase(owner, b.name)).toBe(1)
    await remove(owner, b.id)
    expect(await t.rpc(mika, 'get_trip_snapshot', { p_trip_id: trip })).toMatchObject({ photos: [] })
  })
  it('ends access with membership, but stays open after the trip ends', async () => {
    const { name } = await photo(owner)
    await t.rpc(mika, 'leave_trip', { p_trip_id: trip })
    expect(await sees(mika, name)).toBe(false)
    await expect(upload(mika, `${trip}/${randomUUID()}.jpg`)).rejects.toThrow(/row-level security/)
    await t.rpc(owner, 'end_trip', { p_trip_id: trip, p_expected_revision: 1 })
    await photo(carlo)
  })
  it('limits files per person, counting abandoned uploads', async () => {
    await t.db.query(`insert into storage.objects (bucket_id, name, owner_id) select 'trip-photos', $1 || '/' || gen_random_uuid() || '.jpg', $2 from generate_series(1, 200)`, [trip, mika])
    await expect(upload(mika, `${trip}/${randomUUID()}.jpg`)).rejects.toThrow(/row-level security/)
    await upload(carlo, `${trip}/${randomUUID()}.jpg`)
  })
})
