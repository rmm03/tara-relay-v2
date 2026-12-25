import type { Id } from '@/domain/trip'
import type { AppError } from './errors'

export interface RadioView {
  status: 'off' | 'joining' | 'on' | 'reconnecting'
  /** Other members whose microphone is open now. */
  talkers: Id[]
  /** This device's microphone is open and being sent. */
  talking: boolean
  error: AppError | null
}

/** Live voice for one trip. Nothing is recorded. The microphone is used only while talking. */
export interface Radio {
  getView(): RadioView
  subscribe(listener: () => void): () => void
  join(): Promise<void>
  leave(): void
  /** False at any moment closes the microphone, even while it is still opening. */
  talk(on: boolean): Promise<void>
}
