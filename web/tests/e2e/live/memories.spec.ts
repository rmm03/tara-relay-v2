import { expect, test } from '@playwright/test'
import { photoWithLocation } from '../photo'
import { createTrip, invite, join, signIn, type Person } from './people'

const openAlbum = async ({ page, tab }: Person) => {
  await tab('Trip')
  await page.getByRole('button', { name: 'Memories' }).or(page.getByRole('tab', { name: 'Memories' })).click()
}
/** Asks storage for a file directly, as this person. */
async function fetchFile(person: Person, path: string, kind = 'authenticated') {
  return fetch(`${process.env.TEST_SUPABASE_URL}/storage/v1/object/${kind}/trip-photos/${path}`, { headers: { apikey: process.env.TEST_SUPABASE_KEY!, authorization: `Bearer ${await person.token()}` } })
}
async function uploadFile(person: Person, path: string, type: string) {
  return fetch(`${process.env.TEST_SUPABASE_URL}/storage/v1/object/trip-photos/${path}`, { method: 'POST', body: 'x', headers: { apikey: process.env.TEST_SUPABASE_KEY!, authorization: `Bearer ${await person.token()}`, 'content-type': type } })
}

test('photos stay private to the trip, lose their location, and disappear when removed', async ({ browser }, info) => {
  const [owner, mika, carlo, outsider] = await Promise.all([signIn(browser, 'Reymark'), signIn(browser, 'Mika'), signIn(browser, 'Carlo'), signIn(browser, 'Outsider')])
  const tripId = await createTrip(owner)
  const code = await invite(owner)
  await join(mika, code)
  await join(carlo, code)
  await Promise.all([owner, mika, carlo].map(openAlbum))

  await test.step('a photo appears for the others, even when the upload reply was lost', async () => {
    await mika.page.getByLabel('Choose a photo').setInputFiles(await photoWithLocation(mika.page))
    const form = mika.page.getByRole('dialog', { name: 'Add photo' })
    await expect(form.getByRole('img', { name: 'Preview of your photo' })).toBeVisible()
    await form.getByLabel('Caption (optional)').fill('Sunset')
    await form.getByLabel('Place (optional)').fill('Burnham Park')
    await mika.page.route('**/storage/v1/object/trip-photos/**', async (route) => { await route.fetch(); await route.abort() }, { times: 1 })
    await form.getByRole('button', { name: 'Add to album' }).click()
    await form.getByRole('button', { name: 'Try again' }).click()
    await expect(form).toBeHidden()
    for (const p of [owner, mika]) await expect(p.page.getByRole('img', { name: 'Sunset' })).toBeVisible()
    await expect(owner.page.getByText('Burnham Park').first()).toBeVisible()
    await owner.page.screenshot({ path: info.outputPath('album.png'), fullPage: true })
  })

  const { photos } = (await mika.api('get_trip_snapshot', { p_trip_id: tripId })) as { photos: { id: string }[] }
  expect(photos).toHaveLength(1)
  const path = `${tripId}/${photos[0]!.id}.jpg`

  await test.step('the stored file has no location data and is smaller', async () => {
    const file = Buffer.from(await (await fetchFile(owner, path)).arrayBuffer())
    expect(file.subarray(0, 2).toString('hex')).toBe('ffd8')
    expect(file.includes('Exif')).toBe(false)
    expect(file.includes('GPS')).toBe(false)
    const width = await owner.page.getByRole('img', { name: 'Sunset' }).evaluate((img: HTMLImageElement) => img.naturalWidth)
    expect(width).toBe(1600)
  })

  await test.step('outsiders and public links get nothing', async () => {
    expect((await fetchFile(outsider, path)).ok).toBe(false)
    expect((await fetchFile(owner, path, 'public')).ok).toBe(false)
    expect((await uploadFile(outsider, `${tripId}/${crypto.randomUUID()}.jpg`, 'image/jpeg')).ok).toBe(false)
    expect((await uploadFile(mika, `${tripId}/${crypto.randomUUID()}.jpg`, 'text/html')).ok).toBe(false)
  })

  await test.step('only the author or an organizer can remove a photo', async () => {
    await carlo.page.getByRole('button', { name: /Sunset/ }).click()
    await expect(carlo.page.getByRole('dialog', { name: 'Sunset' })).toContainText('Added by Mika')
    await expect(carlo.page.getByRole('button', { name: 'Remove photo' })).toHaveCount(0)
    await carlo.page.getByRole('button', { name: 'Close' }).click()
  })

  await test.step('someone removed from the trip loses the photos at once', async () => {
    const members = ((await owner.api('get_trip_snapshot', { p_trip_id: tripId })) as { members: { id: string; name: string }[] }).members
    expect((await fetchFile(carlo, path)).ok).toBe(true)
    await owner.api('remove_member', { p_trip_id: tripId, p_member_id: members.find((m) => m.name === 'Carlo')!.id })
    expect((await fetchFile(carlo, path)).ok).toBe(false)
  })

  await test.step('removing it takes it from everyone, file included', async () => {
    await mika.page.getByRole('button', { name: /Sunset/ }).click()
    await mika.page.getByRole('button', { name: 'Remove photo' }).click()
    await mika.page.getByRole('button', { name: 'Remove for everyone' }).click()
    await expect(owner.page.getByRole('img', { name: 'Sunset' })).toHaveCount(0)
    await expect(owner.page.getByText(/No photos yet/)).toBeVisible()
    for (const p of [owner, mika]) expect((await fetchFile(p, path)).ok).toBe(false)
  })
})
