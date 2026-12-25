/** Core trip records. Plain data only: every layer can share these. */

export type Id = string
/** Milliseconds since the Unix epoch, UTC. */
export type EpochMs = number
/** Integer centavos. Money is never stored as a float. */
export type Centavos = number

export type ConvoyRole = 'leader' | 'member' | 'sweeper'
export type MemberRole = 'owner' | 'organizer' | 'member'
export type TripStatus = 'planning' | 'active' | 'ended'

export interface LatLng {
  lat: number
  lng: number
}

export interface Route {
  revision: number
  /** Ordered path from origin to destination. */
  path: LatLng[]
  distanceM: number
  durationS: number
}

export interface Trip {
  id: Id
  name: string
  origin: string
  destination: string
  /** IANA zone. All schedule text is rendered in this zone. */
  timeZone: string
  departAt: EpochMs | null
  status: TripStatus
  revision: number
  /** Planned driving distance, entered by the organizer. */
  distanceKm: number
}

export interface Member {
  id: Id
  name: string
  role: MemberRole
  /** False once someone has left. Kept so past expenses still name them. */
  active: boolean
}

export interface Vehicle {
  id: Id
  driverId: Id
  model: string
  icon: string
  convoyRole: ConvoyRole
}

/** One reading from one vehicle's publishing session. */
export interface PositionFix {
  sessionId: Id
  vehicleId: Id
  seq: number
  capturedAt: EpochMs
  receivedAt: EpochMs
  /** Null for the illustrated demo, which has no real coordinates. */
  location: LatLng | null
  accuracyM: number
  speedMps: number | null
  headingDeg: number | null
  /** Known progress along the route. When null it is derived from `location`. */
  progressM: number | null
}

export interface SharingSession {
  id: Id
  vehicleId: Id
  expiresAt: EpochMs
}

export interface Stop {
  id: Id
  name: string
  activity: string
  /** Full timestamp, so overnight trips sort correctly. */
  scheduledAt: EpochMs
  visited: boolean
  revision: number
}

export const PACKING_CATEGORIES = ['Personal', 'Vehicle', 'Food', 'Shared'] as const
export type PackingCategory = (typeof PACKING_CATEGORIES)[number]

export interface PackingItem {
  id: Id
  name: string
  category: PackingCategory
  assigneeId: Id | null
  packed: boolean
  revision: number
}

export interface PollOption {
  id: Id
  label: string
}

export interface Poll {
  id: Id
  question: string
  options: PollOption[]
  /** Single choice: one option per member. */
  votes: Record<Id, Id>
  closed: boolean
}

export const ALERT_KINDS = ['fuel', 'restroom', 'food', 'slow_down', 'breakdown', 'ready', 'emergency_stop', 'sos'] as const
export type AlertKind = (typeof ALERT_KINDS)[number]

export interface Message {
  id: Id
  authorId: Id
  text: string
  /** Null for ordinary chat. */
  alert: AlertKind | null
  sentAt: EpochMs
  /** Members who confirmed they saw this alert. */
  acknowledgedBy: Id[]
}

export const EXPENSE_CATEGORIES = ['Fuel', 'Tolls', 'Food', 'Stay', 'Other'] as const
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]

export interface Expense {
  id: Id
  name: string
  category: ExpenseCategory
  payerId: Id
  amount: Centavos
  /** Who owes what. Always sums to `amount`. */
  shares: Record<Id, Centavos>
  revision: number
}

export interface Photo {
  id: Id
  authorId: Id
  caption: string
  /** Chosen by the author. Never read from the image. */
  place: string | null
  addedAt: EpochMs
}

export interface Settlement {
  id: Id
  fromId: Id
  toId: Id
  amount: Centavos
  /** Only the recipient can confirm. Unconfirmed transfers never move a balance. */
  confirmed: boolean
}
