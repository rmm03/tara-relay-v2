/** `blocked`: the person refused, and only their browser settings can undo it. */
export type PushState = 'unsupported' | 'blocked' | 'off' | 'on'

/** Alerts from trips, shown by this device while the app is closed. */
export interface Push {
  state(): Promise<PushState>
  /** Asks for permission. Call only when the person taps. */
  enable(): Promise<PushState>
  disable(): Promise<void>
}
