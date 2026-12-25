import type { SupabaseClient } from '@supabase/supabase-js'
import { AppError } from '@/application/errors'
import type { Push, PushState } from '@/application/push'
import { rpc } from '@/infrastructure/supabase/client'

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

async function subscription(): Promise<PushSubscription | null> {
  if (!supported()) return null
  return (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null
}

/** Stops this device's notifications without needing the network or a sign-in. */
export async function forgetPushDevice(): Promise<void> {
  await (await subscription())?.unsubscribe()
}

export function createWebPush(client: SupabaseClient, publicKey: string): Push {
  async function save({ endpoint, keys }: PushSubscriptionJSON) {
    if (!endpoint || !keys?.p256dh || !keys.auth) throw new AppError('UNKNOWN')
    await rpc(client, 'save_push_device', { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth })
  }
  const permission = (): PushState | null => (!supported() ? 'unsupported' : Notification.permission === 'denied' ? 'blocked' : null)

  return {
    async state() {
      const refused = permission()
      if (refused) return refused
      const existing = await subscription()
      if (!existing) return 'off'
      // Tells the server this device is still in use, and whose it is.
      await save(existing.toJSON())
      return 'on'
    },
    async enable() {
      const refused = permission()
      if (refused) return refused
      const answer = await Notification.requestPermission()
      if (answer !== 'granted') return answer === 'denied' ? 'blocked' : 'off'
      const { pushManager } = await navigator.serviceWorker.ready
      const created = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey })
      try {
        await save(created.toJSON())
      } catch (error) {
        await created.unsubscribe()
        throw error
      }
      return 'on'
    },
    async disable() {
      const existing = await subscription()
      if (!existing) return
      // The device first: even if the request fails, nothing more is shown here.
      await existing.unsubscribe()
      await rpc(client, 'remove_push_device', { p_endpoint: existing.endpoint })
    },
  }
}
