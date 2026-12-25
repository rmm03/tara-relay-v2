import { expect, test } from '@playwright/test'
import { createTrip, invite, join, signIn, type Person } from './people'

test.skip(!process.env.TEST_LIVEKIT_URL, 'Needs a LiveKit server. See docs/OPERATIONS.md.')

/** Loudest sample in half a second of what this person's speakers would play. */
const loudness = ({ page }: Person) => page.evaluate(async () => {
  const context = new AudioContext()
  await context.resume()
  const analyser = context.createAnalyser()
  for (const element of document.querySelectorAll('audio')) context.createMediaStreamSource(element.srcObject as MediaStream).connect(analyser)
  const samples = new Float32Array(analyser.fftSize)
  let peak = 0
  for (let i = 0; i < 25; i++) {
    await new Promise((resolve) => setTimeout(resolve, 20))
    analyser.getFloatTimeDomainData(samples)
    peak = Math.max(peak, ...samples.map(Math.abs))
  }
  await context.close()
  return peak
})
/** Test browsers have no microphone. This one plays a steady tone, so real sound still crosses the voice server. */
const giveMicrophone = ({ page }: Person) => page.evaluate(() => {
  navigator.mediaDevices.getUserMedia = async () => {
    const context = new AudioContext()
    await context.resume()
    const output = context.createMediaStreamDestination()
    const tone = context.createOscillator()
    tone.connect(output)
    tone.start()
    return output.stream
  }
})
const joinRadio = async ({ page, tab }: Person) => {
  await tab('Connect')
  await page.getByRole('button', { name: 'Join radio' }).click()
  await expect(page.getByRole('button', { name: 'Hold to talk' })).toBeVisible()
}
const hold = async ({ page }: Person) => {
  await page.getByRole('button', { name: 'Hold to talk' }).hover()
  await page.mouse.down()
  await expect(page.getByRole('button', { name: 'Talking · release' })).toBeVisible()
}

test('people hear each other only while someone holds the button, and never after being removed', async ({ browser }) => {
  const [owner, mika, carlo] = await Promise.all([signIn(browser, 'Reymark'), signIn(browser, 'Mika'), signIn(browser, 'Carlo')])
  const tripId = await createTrip(owner)
  const code = await invite(owner)
  await join(mika, code)
  await join(carlo, code)
  await Promise.all([owner, mika, carlo].map(giveMicrophone))
  await Promise.all([owner, mika, carlo].map(joinRadio))

  await test.step('holding sends real sound, releasing ends it', async () => {
    await hold(owner)
    for (const p of [mika, carlo]) {
      await expect(p.page.getByText('Reymark talking')).toBeVisible()
      await expect.poll(() => loudness(p)).toBeGreaterThan(0.01)
    }
    await owner.page.mouse.up()
    await expect(mika.page.getByText('You are on the radio')).toBeVisible()
    await expect.poll(() => loudness(mika)).toBeLessThan(0.001)
  })

  await test.step('losing focus ends the transmission', async () => {
    await hold(owner)
    await owner.page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await expect(owner.page.getByRole('button', { name: 'Hold to talk' })).toBeVisible()
    await expect(mika.page.getByText('You are on the radio')).toBeVisible()
    await owner.page.mouse.up()
  })

  await test.step('a removed member is alone, even if their app stays connected', async () => {
    // Stops Carlo's app from learning about the removal, as a tampered app would.
    await carlo.page.route('**/rpc/get_trip_snapshot', (route) => route.abort())
    const { members } = (await owner.api('get_trip_snapshot', { p_trip_id: tripId })) as { members: { id: string; name: string }[] }
    const oldRoom = await owner.api('voice_token', { p_trip_id: tripId })
    await owner.api('remove_member', { p_trip_id: tripId, p_member_id: members.find((m) => m.name === 'Carlo')!.id })
    expect(await carlo.api('voice_token', { p_trip_id: tripId })).toMatchObject({ message: 'NOT_FOUND' })
    const room = (token: unknown) => (JSON.parse(Buffer.from(String(token).split('.')[1]!, 'base64url').toString()) as { video: { room: string } }).video.room
    expect(room(await owner.api('voice_token', { p_trip_id: tripId }))).not.toBe(room(oldRoom))
    await owner.page.waitForTimeout(6_000)
    await hold(owner)
    await expect(mika.page.getByText('Reymark talking')).toBeVisible()
    await expect.poll(() => loudness(mika)).toBeGreaterThan(0.01)
    await expect(carlo.page.getByText('Reymark talking')).toHaveCount(0)
    expect(await loudness(carlo)).toBeLessThan(0.001)
    await owner.page.mouse.up()
  })
})

test('a refused microphone is explained, and listening still works', async ({ browser }) => {
  const owner = await signIn(browser, 'Reymark')
  await createTrip(owner)
  await joinRadio(owner)
  await owner.page.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')) })
  await owner.page.getByRole('button', { name: 'Hold to talk' }).hover()
  await owner.page.mouse.down()
  await expect(owner.page.getByRole('alert').filter({ hasText: 'Microphone permission is off' })).toBeVisible()
  await owner.page.mouse.up()
  await expect(owner.page.getByRole('button', { name: 'Hold to talk' })).toBeEnabled()
})
