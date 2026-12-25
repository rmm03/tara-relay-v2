import type {
  AlertKind, Centavos, ConvoyRole, EpochMs, Expense, Id, LatLng, Member, MemberRole, Message, PackingItem, Photo, Poll, PositionFix, Route, Settlement, SharingSession, Stop, Trip, Vehicle,
} from '@/domain/trip'
import type { Radio } from './radio'

export interface TripState {
  trip: Trip
  route: Route | null
  meId: Id
  members: Member[]
  vehicles: Vehicle[]
  positions: Record<Id, PositionFix>
  sharing: SharingSession[]
  stops: Stop[]
  packing: PackingItem[]
  polls: Poll[]
  messages: Message[]
  expenses: Expense[]
  settlements: Settlement[]
  /** Newest first. The images themselves load separately. */
  photos: Photo[]
}

export type Connection = 'connecting' | 'online' | 'offline'

export interface TripView {
  /** Null while loading, or once access is lost. */
  state: TripState | null
  connection: Connection
  /** True when the server says this trip is not (or no longer) ours. */
  accessLost: boolean
  lastSyncedAt: EpochMs | null
}

/** Any object with a revision can be saved: 0 creates, anything else must match the stored one. */
export type Draft<T> = T & { revision: number }

export interface OutgoingMessage {
  /** Reused on retry so the server stores one message. */
  id: Id
  text: string
  alert: AlertKind | null
  composedAt: EpochMs
}

/**
 * One open trip. Demo and live implement the same contract, so the UI never
 * branches on where data comes from except to label the demo.
 * Actions resolve only once the change is accepted, and reject with AppError.
 * A `requestId` identifies one user intent: pass the same one when retrying.
 */
export interface TripSession {
  readonly mode: 'demo' | 'live'
  getView(): TripView
  subscribe(listener: () => void): () => void
  /** Trusted current time: the demo clock, or the device clock corrected to the server's. */
  now(): EpochMs
  close(): void
  /** State of this device's location updates, or null when it is not sending any. */
  getPublisherStatus(): PublisherStatus | null
  /** Present only when data is simulated. */
  readonly simulation?: Simulation
  /** Absent when this app has no voice server. */
  readonly radio?: Radio
  readonly convoy: ConvoyActions
  readonly chat: ChatActions
  readonly plan: PlanActions
  readonly wallet: WalletActions
  readonly album: AlbumActions
}

export type PlannedRoute = Omit<Route, 'revision'>

export interface Simulation {
  setOffline(offline: boolean): void
  reset(): void
}

export interface ConvoyActions {
  saveVehicle(model: string, icon: string): Promise<void>
  setConvoyRole(vehicleId: Id, role: ConvoyRole): Promise<void>
  setMemberRole(memberId: Id, role: MemberRole): Promise<void>
  removeMember(memberId: Id): Promise<void>
  /** Returns the code once. Any earlier code stops working. */
  createInvite(): Promise<string>
  /** Stores a planned route for everyone, so it is requested from the provider once. */
  saveRoute(route: PlannedRoute): Promise<void>
  leave(): Promise<void>
  endTrip(): Promise<void>
  /** Call only after the person agrees on screen. */
  startSharing(hours: number): Promise<void>
  stopSharing(): Promise<void>
}

export interface ChatActions {
  send(message: OutgoingMessage): Promise<void>
  acknowledge(messageId: Id): Promise<void>
}

export interface PlanActions {
  saveStop(stop: Draft<Stop>, requestId: Id): Promise<void>
  removeStop(id: Id): Promise<void>
  savePackingItem(item: Draft<PackingItem>, requestId: Id): Promise<void>
  removePackingItem(id: Id): Promise<void>
  createPoll(id: Id, question: string, options: string[]): Promise<void>
  vote(pollId: Id, optionId: Id): Promise<void>
  closePoll(pollId: Id): Promise<void>
}

export interface WalletActions {
  saveExpense(expense: Draft<Expense>, requestId: Id): Promise<void>
  voidExpense(id: Id, revision: number): Promise<void>
  recordSettlement(id: Id, toId: Id, amount: Centavos): Promise<void>
  confirmSettlement(id: Id): Promise<void>
}

export const MAX_PHOTOS_EACH = 200

export interface AlbumActions {
  /** Expects a file already stripped of its metadata. */
  add(photo: Pick<Photo, 'id' | 'caption' | 'place'>, file: Blob): Promise<void>
  remove(id: Id): Promise<void>
  /** Null when there is no image, because it was removed or is a demo sample. */
  load(id: Id): Promise<Blob | null>
}

/** Raw reading from a positioning device. */
export interface LocationReading {
  location: LatLng
  accuracyM: number
  speedMps: number | null
  headingDeg: number | null
  capturedAt: EpochMs
}

export type PublisherStatus = { kind: 'waiting' } | { kind: 'publishing' } | { kind: 'problem'; problem: LocationProblem | 'network' }

export type LocationProblem = 'denied' | 'unavailable' | 'unsupported'

export interface PublisherEvents {
  onStatus: (status: PublisherStatus) => void
  /** The server ended the session, so publishing has stopped for good. */
  onEnded: () => void
}

/** Port for a phone service that publishes by itself, so it carries on if the app's page is closed by the phone. */
export interface SharingService {
  /** `token` can only publish for this session. Returns how to stop. */
  start(grant: { sessionId: Id; token: string; hours: number }, events: PublisherEvents): () => void
  /**
   * Listens for a service still publishing for this session, for as long as it takes: a busy phone answers late.
   * `onFound` runs once, before its first event. Returns how to stop, whether or not one was found.
   */
  resume(sessionId: Id, events: PublisherEvents, onFound: () => void): () => void
}

/** Port for the device's positioning. Web today; a native adapter can replace it. */
export interface LocationSource {
  watch(onReading: (reading: LocationReading) => void, onProblem: (problem: LocationProblem) => void): () => void
}
