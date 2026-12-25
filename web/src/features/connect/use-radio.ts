import { useSyncExternalStore } from 'react'
import type { RadioView } from '@/application/radio'
import { useTrip } from '@/features/session/trip-context'

const NONE: RadioView = { status: 'off', talkers: [], talking: false, error: null }
const never = () => () => {}

/** `radio` is null when this app has no voice server, or in the demo. */
export function useRadio() {
  const radio = useTrip().session.radio ?? null
  const view = useSyncExternalStore(radio?.subscribe ?? never, radio?.getView ?? (() => NONE), () => NONE)
  return { radio, view }
}
