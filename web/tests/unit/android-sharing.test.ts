import { beforeEach, describe, expect, it, vi } from 'vitest'

type Listener = (report: { sessionId: string; state: string }) => void
const { plugin, listeners } = vi.hoisted(() => {
  const listeners = new Set<Listener>()
  return {
    listeners,
    plugin: {
      start: vi.fn(async () => {}), stop: vi.fn(async () => {}), ask: vi.fn(async () => {}),
      addListener: vi.fn(async (_: string, listener: Listener) => { listeners.add(listener); return { remove: async () => { listeners.delete(listener) } } }),
    },
  }
})
vi.mock('@capacitor/core', () => ({ registerPlugin: () => plugin }))
import { createAndroidSharing } from '@/infrastructure/device/android-sharing'

const sharing = createAndroidSharing({ url: 'https://x.supabase.co', key: 'k' })
const grant = { sessionId: 's1', token: 't', hours: 2 }
const say = (state: string, sessionId = 's1') => [...listeners].forEach((l) => l({ sessionId, state }))
const events = () => ({ onStatus: vi.fn(), onEnded: vi.fn() })
beforeEach(() => { vi.clearAllMocks(); listeners.clear() })

describe('the Android sharing service', () => {
  it('starts for one session and passes on only that session’s reports', async () => {
    const on = events()
    sharing.start(grant, on)
    await vi.waitFor(() => expect(plugin.start).toHaveBeenCalledWith({ url: 'https://x.supabase.co', key: 'k', ...grant }))
    say('publishing', 'another')
    say('publishing')
    say('denied')
    expect(on.onStatus.mock.calls.map(([s]) => s)).toEqual([{ kind: 'waiting' }, { kind: 'publishing' }, { kind: 'problem', problem: 'denied' }])
  })
  it('never starts the phone tracking when stopped first, and goes quiet once stopped', async () => {
    const on = events()
    sharing.start(grant, on)()
    await vi.waitFor(() => expect(plugin.stop).toHaveBeenCalled())
    await Promise.resolve()
    say('publishing')
    expect(plugin.start).not.toHaveBeenCalled()
    expect(on.onStatus).toHaveBeenCalledTimes(1)
  })
  it('reports the end once, and a failure to start', async () => {
    const on = events()
    sharing.start(grant, on)
    await vi.waitFor(() => expect(plugin.start).toHaveBeenCalled())
    say('ended')
    say('ended')
    expect(on.onEnded).toHaveBeenCalledTimes(1)
    plugin.start.mockRejectedValueOnce(new Error('no'))
    const failed = events()
    sharing.start(grant, failed)
    await vi.waitFor(() => expect(failed.onStatus).toHaveBeenLastCalledWith({ kind: 'problem', problem: 'unavailable' }))
  })
  it('reconnects however late the service answers, without starting another', async () => {
    vi.useFakeTimers()
    const on = events()
    const onFound = vi.fn()
    const stop = sharing.resume('s1', on, onFound)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(plugin.ask).toHaveBeenCalledTimes(1)
    say('publishing', 'another')
    expect(onFound).not.toHaveBeenCalled()
    say('publishing')
    say('network')
    vi.useRealTimers()
    expect(onFound).toHaveBeenCalledTimes(1)
    expect(on.onStatus.mock.calls.map(([s]) => s)).toEqual([{ kind: 'publishing' }, { kind: 'problem', problem: 'network' }])
    expect(plugin.start).not.toHaveBeenCalled()
    stop()
    expect(plugin.stop).toHaveBeenCalledTimes(1)
  })
  it('stops a service that has not answered yet, and then ignores it', async () => {
    const onFound = vi.fn()
    sharing.resume('s1', events(), onFound)()
    expect(plugin.stop).toHaveBeenCalledTimes(1)
    say('publishing')
    expect(onFound).not.toHaveBeenCalled()
  })
})
