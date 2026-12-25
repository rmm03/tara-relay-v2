const MESSAGES = {
  NETWORK: 'You appear to be offline. Nothing was sent.',
  UNAUTHENTICATED: 'Your session has ended. Sign in again.',
  PROFILE_REQUIRED: 'Add your name first.',
  NOT_FOUND: 'This is no longer available to you.',
  FORBIDDEN: 'You do not have permission to do that.',
  CONFLICT: 'Someone else changed this first. Review the latest version and try again.',
  INVALID_INPUT: 'Check the details and try again.',
  INVALID_INVITE: 'That code is not valid. It may have expired or been replaced.',
  RATE_LIMITED: 'Too many attempts. Wait a few minutes and try again.',
  TRIP_ENDED: 'This trip has ended.',
  OWNER_MUST_TRANSFER: 'Hand the trip to someone else, or end it, before you leave.',
  VEHICLE_REQUIRED: 'Add your vehicle before sharing its location.',
  SHARING_ENDED: 'Location sharing has ended.',
  IMPLAUSIBLE_TIME: 'Your phone’s clock looks wrong, so the location was not shared.',
  ALERT_EXPIRED: 'That alert was too old to send. Send a new one if you still need it.',
  POLL_CLOSED: 'This vote has closed.',
  SHARES_MISMATCH: 'The shares must add up to the full amount.',
  INVALID_PARTICIPANT: 'Someone in this split is no longer on the trip.',
  INVALID_PHOTO: 'That file could not be used. Choose a JPEG or PNG photo under 30 MB.',
  ALBUM_FULL: 'You have reached the limit of 200 photos on this trip. Remove some to add more.',
  LOCATION_DENIED: 'Location permission is off. Allow it for TaraRelay in your browser or phone settings, or choose a place on your trip instead.',
  LOCATION_UNAVAILABLE: 'Your phone cannot find its position right now. Choose a place on your trip instead.',
  VOICE_UNAVAILABLE: 'Voice is not set up for this app yet. Use alerts or chat.',
  MICROPHONE_DENIED: 'Microphone permission is off, so nobody heard you. Allow it for TaraRelay in your browser or phone settings.',
  MICROPHONE_UNAVAILABLE: 'Your microphone could not be used. Another app may be using it.',
  UNKNOWN: 'Something went wrong. Try again.',
} as const

export type ErrorCode = keyof typeof MESSAGES

const RETRYABLE: ReadonlySet<ErrorCode> = new Set<ErrorCode>(['NETWORK', 'UNKNOWN'])

export class AppError extends Error {
  readonly retryable: boolean
  constructor(
    readonly code: ErrorCode,
    readonly requestId?: string,
  ) {
    super(MESSAGES[code])
    this.name = 'AppError'
    this.retryable = RETRYABLE.has(code)
  }
}

export const isErrorCode = (value: string): value is ErrorCode => Object.hasOwn(MESSAGES, value)

export const toAppError = (error: unknown): AppError => (error instanceof AppError ? error : new AppError('UNKNOWN'))
