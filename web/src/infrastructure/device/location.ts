import { Capacitor } from '@capacitor/core'
import type { LocationSource, SharingService } from '@/application/trip-session'
import { IS_NATIVE } from '@/config/platform'
import { createAndroidSharing } from './android-sharing'
import { browserLocation } from './browser-location'
import { nativeBackgroundLocation, nativeForegroundLocation } from './native-location'

/** For sharing with the trip. */
export const sharingLocation: LocationSource = IS_NATIVE ? nativeBackgroundLocation : browserLocation
/** Android sends positions from its own service. Elsewhere the page sends what `sharingLocation` reads. */
export const createSharingService = (api: { url: string; key: string }): SharingService | null => (IS_NATIVE && Capacitor.getPlatform() === 'android' ? createAndroidSharing(api) : null)
/** For a single lookup, such as places nearby. */
export const lookupLocation: LocationSource = IS_NATIVE ? nativeForegroundLocation : browserLocation
