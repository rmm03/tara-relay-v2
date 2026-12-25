import { PushNotifications } from '@capacitor/push-notifications'
import type { SupabaseClient } from '@supabase/supabase-js'
import { AppError } from '@/application/errors'
import type { Push, PushState } from '@/application/push'
import { rpc } from '@/infrastructure/supabase/client'

/** This device's Firebase token, kept only while notifications are on. */
const SAVED = 'tararelay-push-token'
const ANSWER_MS = 20_000

/** Firebase answers through events. Phones without Google Play services answer with an error. */
async function getToken(): Promise<string> {
  let settle: { resolve: (token: string) => void; reject: (error: AppError) => void }
  const answer = new Promise<string>((resolve, reject) => { settle = { resolve, reject } })
  const listening = await Promise.all([
    PushNotifications.addListener('registration', ({ value }) => settle.resolve(value)),
    PushNotifications.addListener('registrationError', () => settle.reject(new AppError('UNKNOWN'))),
  ])
  const timer = setTimeout(() => settle.reject(new AppError('NETWORK')), ANSWER_MS)
  try {
    await PushNotifications.register()
    return await answer
  } finally {
    clearTimeout(timer)
    listening.forEach((handle) => void handle.remove())
  }
}

/** Stops this device's notifications without needing a sign-in. */
export async function forgetAndroidPush(): Promise<void> {
  if (!localStorage.getItem(SAVED)) return
  localStorage.removeItem(SAVED)
  await PushNotifications.unregister()
}

export function createAndroidPush(client: SupabaseClient): Push {
  async function save() {
    const token = await getToken()
    await rpc(client, 'save_push_device', { p_endpoint: `fcm:${token}`, p_p256dh: null, p_auth: null })
    localStorage.setItem(SAVED, token)
  }
  const refusal = (receive: string): PushState => (receive === 'denied' ? 'blocked' : 'off')

  return {
    async state() {
      const { receive } = await PushNotifications.checkPermissions()
      if (receive !== 'granted') return refusal(receive)
      if (!localStorage.getItem(SAVED)) return 'off'
      // Tells the server this device is still in use. Firebase may also have changed the token.
      await save()
      return 'on'
    },
    async enable() {
      const { receive } = await PushNotifications.requestPermissions()
      if (receive !== 'granted') return refusal(receive)
      await PushNotifications.createChannel({ id: 'alerts', name: 'Trip alerts', importance: 4 })
      try {
        await save()
      } catch (error) {
        await PushNotifications.unregister()
        throw error
      }
      return 'on'
    },
    async disable() {
      const token = localStorage.getItem(SAVED)
      if (!token) return
      // The device first: even if the request fails, nothing more is shown here.
      await forgetAndroidPush()
      await rpc(client, 'remove_push_device', { p_endpoint: `fcm:${token}` })
    },
  }
}
