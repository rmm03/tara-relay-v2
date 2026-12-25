import type { LocationSource } from '@/application/trip-session'
import { IS_NATIVE } from '@/config/platform'
import { browserLocation } from './browser-location'
import { nativeBackgroundLocation, nativeForegroundLocation } from './native-location'

/** For sharing with the trip. */
export const sharingLocation: LocationSource = IS_NATIVE ? nativeBackgroundLocation : browserLocation
/** For a single lookup, such as places nearby. */
export const lookupLocation: LocationSource = IS_NATIVE ? nativeForegroundLocation : browserLocation
