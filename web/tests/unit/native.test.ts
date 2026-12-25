import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request, plugin } = vi.hoisted(() => ({ request: vi.fn(), plugin: { addWatcher: vi.fn(), removeWatcher: vi.fn(async () => {}) } }))
vi.mock('@capacitor/core', () => ({ CapacitorHttp: { request }, registerPlugin: () => plugin }))
import { nativeBackgroundLocation, nativeForegroundLocation } from '@/infrastructure/device/native-location'
import { nativeFetch } from '@/infrastructure/supabase/native-fetch'

beforeEach(() => vi.clearAllMocks())

describe('location in the phone apps', () => {
  const position = { latitude: 16, longitude: 120, accuracy: 5, speed: 0, bearing: null, time: 1_000 }

  it('passes readings on, keeping "stopped" apart from "unknown"', () => {
    plugin.addWatcher.mockResolvedValue('w1')
    const onReading = vi.fn()
    nativeBackgroundLocation.watch(onReading, vi.fn())
    const [options, callback] = plugin.addWatcher.mock.calls[0]!
    expect(options).toMatchObject({ backgroundMessage: expect.any(String), stale: false })
    callback(position)
    callback({ ...position, speed: null })
    expect(onReading.mock.calls.map(([r]) => r.speedMps)).toEqual([0, null])
    expect(onReading.mock.calls[0]![0]).toMatchObject({ location: { lat: 16, lng: 120 }, headingDeg: null, capturedAt: 1_000 })
  })
  it('turns the phone’s location off even when stopped before it had started', async () => {
    let ready: (id: string) => void = () => {}
    plugin.addWatcher.mockReturnValue(new Promise<string>((resolve) => { ready = resolve }))
    const onReading = vi.fn()
    nativeBackgroundLocation.watch(onReading, vi.fn())()
    plugin.addWatcher.mock.calls[0]![1](position)
    ready('w2')
    await vi.waitFor(() => expect(plugin.removeWatcher).toHaveBeenCalledWith({ id: 'w2' }))
    expect(onReading).not.toHaveBeenCalled()
  })
  it('never runs in the background for a one-off lookup, and reports a refusal', () => {
    plugin.addWatcher.mockResolvedValue('w3')
    const onProblem = vi.fn()
    nativeForegroundLocation.watch(vi.fn(), onProblem)
    const [options, callback] = plugin.addWatcher.mock.calls[0]!
    expect(options).not.toHaveProperty('backgroundMessage')
    callback(undefined, { code: 'NOT_AUTHORIZED' })
    callback(undefined, new Error('x'))
    expect(onProblem.mock.calls).toEqual([['denied'], ['unavailable']])
  })
})

describe('requests that must survive the background', () => {
  const publish = 'https://x.supabase.co/rest/v1/rpc/publish_position'
  it('sends positions natively and hands back an ordinary response', async () => {
    request.mockResolvedValue({ status: 200, data: 7 })
    const response = await nativeFetch(publish, { method: 'POST', headers: { apikey: 'k' }, body: '{"p_seq":7}' })
    expect(await response.json()).toBe(7)
    expect(request.mock.calls[0]![0]).toMatchObject({ url: publish, method: 'POST', headers: { apikey: 'k' }, data: { p_seq: 7 } })
  })
  it('keeps error answers readable, and reports no connection the way fetch does', async () => {
    request.mockResolvedValueOnce({ status: 400, data: { message: 'SHARING_ENDED' } })
    const refused = await nativeFetch(publish, { method: 'POST', body: '{}' })
    expect([refused.status, await refused.json()]).toEqual([400, { message: 'SHARING_ENDED' }])
    request.mockRejectedValueOnce(new Error('offline'))
    await expect(nativeFetch(publish, { method: 'POST', body: '{}' })).rejects.toBeInstanceOf(TypeError)
  })
  it('leaves every other request alone', async () => {
    const web = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('ok'))
    await nativeFetch('https://x.supabase.co/rest/v1/rpc/send_message', { method: 'POST', body: '{}' })
    expect(web).toHaveBeenCalledOnce()
    expect(request).not.toHaveBeenCalled()
  })
})
