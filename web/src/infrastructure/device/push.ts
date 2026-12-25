import { Capacitor } from '@capacitor/core'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Push } from '@/application/push'
import { HAS_FIREBASE, IS_NATIVE } from '@/config/platform'
import { createAndroidPush, forgetAndroidPush } from './android-push'
import { createWebPush, forgetPushDevice } from './web-push'

const onAndroid = () => IS_NATIVE && HAS_FIREBASE && Capacitor.getPlatform() === 'android'

/** Null where notifications are not set up. The iPhone app has none yet: it needs keys from Apple. */
export function createPush(client: SupabaseClient, vapidKey: string | null): Push | null {
  if (onAndroid()) return createAndroidPush(client)
  return vapidKey && !IS_NATIVE ? createWebPush(client, vapidKey) : null
}

export const forgetPush = () => (onAndroid() ? forgetAndroidPush() : IS_NATIVE ? Promise.resolve() : forgetPushDevice())
