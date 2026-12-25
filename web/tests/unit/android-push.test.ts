import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { plugin, listeners } = vi.hoisted(() => {
  const listeners = new Map<string, (event: { value: string }) => void>()
  return { listeners, plugin: {
    checkPermissions: vi.fn(), requestPermissions: vi.fn(), register: vi.fn(), unregister: vi.fn(async () => {}), createChannel: vi.fn(async () => {}),
    addListener: vi.fn(async (name: string, listener: (event: { value: string }) => void) => { listeners.set(name, listener); return { remove: async () => { listeners.delete(name) } } }),
  } }
})
vi.mock('@capacitor/push-notifications', () => ({ PushNotifications: plugin }))
import { createAndroidPush, forgetAndroidPush } from '@/infrastructure/device/android-push'

const rpc = vi.fn()
const answer = (error: object | null) => ({ abortSignal: async () => ({ data: null, error }) })
const push = createAndroidPush({ rpc } as unknown as SupabaseClient)
const saved = { p_endpoint: 'fcm:t1', p_p256dh: null, p_auth: null }
beforeEach(() => {
  vi.clearAllMocks()
  listeners.clear()
  localStorage.clear()
  rpc.mockReturnValue(answer(null))
  plugin.checkPermissions.mockResolvedValue({ receive: 'granted' })
  plugin.requestPermissions.mockResolvedValue({ receive: 'granted' })
  plugin.register.mockImplementation(async () => listeners.get('registration')!({ value: 't1' }))
})

describe('notifications in the Android app', () => {
  it('ask Firebase for nothing until turned on, then keep the server up to date', async () => {
    expect(await push.state()).toBe('off')
    expect(plugin.register).not.toHaveBeenCalled()
    expect(await push.enable()).toBe('on')
    expect(rpc).toHaveBeenCalledWith('save_push_device', saved)
    expect(await push.state()).toBe('on')
    expect(rpc).toHaveBeenCalledTimes(2)
    expect(listeners.size).toBe(0)
  })
  it('respect a refusal', async () => {
    plugin.requestPermissions.mockResolvedValue({ receive: 'denied' })
    expect(await push.enable()).toBe('blocked')
    expect(plugin.register).not.toHaveBeenCalled()
  })
  it('are undone on the phone when they could not be saved or Firebase fails', async () => {
    rpc.mockReturnValueOnce(answer({ message: 'x', code: 'x' }))
    await expect(push.enable()).rejects.toThrow()
    plugin.register.mockImplementation(async () => listeners.get('registrationError')!({ value: '' }))
    await expect(push.enable()).rejects.toThrow()
    expect(plugin.unregister).toHaveBeenCalledTimes(2)
    expect(await push.state()).toBe('off')
  })
  it('stop on this phone first, and on sign-out without the server', async () => {
    await push.enable()
    rpc.mockReturnValueOnce(answer({ message: 'x', code: 'x' }))
    await expect(push.disable()).rejects.toThrow()
    expect(plugin.unregister).toHaveBeenCalledTimes(1)
    expect(await push.state()).toBe('off')
    await forgetAndroidPush()
    expect(plugin.unregister).toHaveBeenCalledTimes(1)
  })
})
