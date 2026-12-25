import { z } from 'zod'
import type { TripState } from '@/application/trip-session'
import { ALERT_KINDS, EXPENSE_CATEGORIES, PACKING_CATEGORIES } from '@/domain/trip'

const id = z.string()
const epoch = z.number()
const latLng = z.object({ lat: z.number(), lng: z.number() })

export const routeSchema = z.object({ path: z.array(latLng).min(2), distanceM: z.number(), durationS: z.number() })

const snapshotSchema = z.object({
  serverNow: epoch,
  myMemberId: id,
  trip: z.object({
    id, name: z.string(), origin: z.string(), destination: z.string(), timeZone: z.string(), departAt: epoch.nullable(),
    status: z.enum(['planning', 'active', 'ended']), revision: z.number(), distanceKm: z.number(),
  }),
  route: routeSchema.extend({ revision: z.number() }).nullable(),
  members: z.array(z.object({ id, name: z.string(), role: z.enum(['owner', 'organizer', 'member']), active: z.boolean() })),
  vehicles: z.array(z.object({ id, driverId: id, model: z.string(), icon: z.string(), convoyRole: z.enum(['leader', 'member', 'sweeper']) })),
  positions: z.array(z.object({
    sessionId: id, vehicleId: id, seq: z.number(), capturedAt: epoch, receivedAt: epoch, location: latLng, accuracyM: z.number(),
    speedMps: z.number().nullable(), headingDeg: z.number().nullable(), progressM: z.number().nullable(),
  })),
  sharing: z.array(z.object({ id, vehicleId: id, expiresAt: epoch })),
  stops: z.array(z.object({ id, name: z.string(), activity: z.string(), scheduledAt: epoch, visited: z.boolean(), revision: z.number() })),
  packing: z.array(z.object({ id, name: z.string(), category: z.enum(PACKING_CATEGORIES), assigneeId: id.nullable(), packed: z.boolean(), revision: z.number() })),
  polls: z.array(z.object({ id, question: z.string(), closed: z.boolean(), options: z.array(z.object({ id, label: z.string() })), votes: z.record(id, id) })),
  messages: z.array(z.object({ id, authorId: id, text: z.string(), alert: z.enum(ALERT_KINDS).nullable(), sentAt: epoch, acknowledgedBy: z.array(id) })),
  expenses: z.array(z.object({ id, name: z.string(), category: z.enum(EXPENSE_CATEGORIES), payerId: id, amount: z.number().int(), revision: z.number(), shares: z.record(id, z.number().int()) })),
  settlements: z.array(z.object({ id, fromId: id, toId: id, amount: z.number().int(), confirmed: z.boolean() })),
  photos: z.array(z.object({ id, authorId: id, caption: z.string(), place: z.string().nullable(), addedAt: epoch })),
})

/** Null means the trip does not exist for this user. */
export function parseSnapshot(raw: unknown): { state: TripState; serverNow: number } | null {
  if (raw === null) return null
  const { serverNow, myMemberId, positions, ...rest } = snapshotSchema.parse(raw)
  return { serverNow, state: { ...rest, meId: myMemberId, positions: Object.fromEntries(positions.map((p) => [p.vehicleId, p])) } }
}
