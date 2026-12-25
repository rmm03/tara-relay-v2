import type { EpochMs, Id, TripStatus } from '@/domain/trip'

export interface TripSummary {
  id: Id
  name: string
  origin: string
  destination: string
  status: TripStatus
}

export interface NewTrip {
  name: string
  origin: string
  destination: string
  distanceKm: number
  timeZone: string
  departAt: EpochMs | null
}

/** Signing in, and the trips a person belongs to. */
export interface Account {
  onUserChange(listener: (userId: Id | null) => void): () => void
  requestCode(email: string): Promise<void>
  verifyCode(email: string, code: string): Promise<void>
  signOut(): Promise<void>
  getName(): Promise<string | null>
  saveName(name: string): Promise<void>
  listTrips(): Promise<TripSummary[]>
  createTrip(trip: NewTrip, requestId: Id): Promise<Id>
  joinTrip(code: string): Promise<Id>
  /** Permanently deletes the signed-in person and their photos, then signs out. Safe to retry. */
  deleteAccount(): Promise<void>
}
