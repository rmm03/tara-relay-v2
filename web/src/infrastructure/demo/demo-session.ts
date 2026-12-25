import { AppError } from '@/application/errors'
import type { TripSession, TripState, TripView } from '@/application/trip-session'
import { sharesMatch } from '@/domain/money'
import type { EpochMs, PositionFix } from '@/domain/trip'
import { DEMO_CODE, DEMO_DURATION_S, DEMO_SAMPLES, DEMO_START, demoState } from './fixture'

const STORAGE_KEY = 'tararelay-demo-v3'
const SAMPLE_EVERY_MS = 3_000

interface Options {
  /** Milliseconds since the demo opened. Tests supply their own. */
  elapsed?: () => number
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null
}

/** The Baguio sample trip. Runs entirely in this browser and makes no requests. */
export function createDemoSession({ elapsed = sinceNow(), storage = null }: Options = {}): TripSession {
  let state = restore(storage)
  let connection: TripView['connection'] = 'online'
  let tick = 0
  const listeners = new Set<() => void>()
  /** Added photos stay in memory and are gone after a reload. */
  const files = new Map<string, Blob>()
  const replies = new Set<ReturnType<typeof setTimeout>>()
  const now = (): EpochMs => DEMO_START + elapsed()
  let view: TripView

  const emit = () => {
    view = { state, connection, accessLost: false, lastSyncedAt: now() }
    listeners.forEach((listener) => listener())
  }

  function samplePositions(): Record<string, PositionFix> {
    const { distanceM } = state.route!
    const travelled = (elapsed() / 1000) * (distanceM / DEMO_DURATION_S)
    const shared = DEMO_SAMPLES.filter((s) => state.sharing.some((session) => session.vehicleId === s.vehicleId))
    return Object.fromEntries(
      shared.map((sample) => {
        const i = DEMO_SAMPLES.indexOf(sample)
        // The first frame shows the exact reference speeds; later frames vary per car.
        const drift = tick === 0 ? 0 : 1.1 * Math.sin(tick * 0.73 + i * 4)
        return [sample.vehicleId, {
          sessionId: `demo-${sample.vehicleId}`, vehicleId: sample.vehicleId, seq: tick + 1, capturedAt: now(), receivedAt: now(), location: null, accuracyM: 5,
          speedMps: sample.speedMps + drift, headingDeg: null, progressM: Math.min(distanceM, sample.progressM + travelled),
        }]
      }),
    )
  }

  function change(update: (state: TripState) => Partial<TripState>): void {
    if (connection === 'offline') throw new AppError('NETWORK')
    state = { ...state, ...update(state) }
    try {
      storage?.setItem(STORAGE_KEY, JSON.stringify({ ...state, positions: {}, photos: state.photos.filter((p) => !files.has(p.id)) }))
    } catch {
      // Storage full or blocked: the demo keeps working for this visit.
    }
    emit()
  }
  const act = async (update: (state: TripState) => Partial<TripState>) => change(update)

  /** Same revision rule as the database, so conflicts behave alike in both modes. */
  function upsert<T extends { id: string; revision: number }>(list: T[], item: T): T[] {
    const current = list.find((x) => x.id === item.id)
    if ((current?.revision ?? 0) !== item.revision) throw new AppError('CONFLICT')
    const next = { ...item, revision: item.revision + 1 }
    return current ? list.map((x) => (x.id === item.id ? next : x)) : [...list, next]
  }
  const without = <T extends { id: string }>(list: T[], id: string) => list.filter((x) => x.id !== id)

  function sample() {
    if (connection === 'offline') return
    state = { ...state, positions: samplePositions() }
    emit()
  }

  state = { ...state, positions: samplePositions() }
  emit()
  const timer = setInterval(() => { tick++; sample() }, SAMPLE_EVERY_MS)

  return {
    mode: 'demo',
    getView: () => view,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    now,
    close() {
      clearInterval(timer)
      replies.forEach(clearTimeout)
      listeners.clear()
    },
    getPublisherStatus: () => (state.sharing.some((s) => s.vehicleId === 'v1') ? { kind: 'publishing' } : null),
    simulation: {
      setOffline(offline) {
        connection = offline ? 'offline' : 'online'
        if (offline) emit()
        else sample()
      },
      reset() {
        storage?.removeItem(STORAGE_KEY)
        state = demoState()
        sample()
      },
    },
    convoy: {
      saveVehicle: (model, icon) => act((s) => ({ vehicles: s.vehicles.map((v) => (v.driverId === s.meId ? { ...v, model, icon } : v)) })),
      setConvoyRole: (vehicleId, role) => act((s) => ({
        vehicles: s.vehicles.map((v) => (v.id === vehicleId ? { ...v, convoyRole: role } : role !== 'member' && v.convoyRole === role ? { ...v, convoyRole: 'member' } : v)),
      })),
      setMemberRole: unavailable, removeMember: unavailable, leave: unavailable, saveRoute: unavailable, endTrip: unavailable,
      createInvite: async () => DEMO_CODE,
      startSharing: async (hours) => {
        change((s) => ({ sharing: [...s.sharing.filter((x) => x.vehicleId !== 'v1'), { id: 'demo-v1', vehicleId: 'v1', expiresAt: now() + hours * 3_600_000 }] }))
        sample()
      },
      stopSharing: async () => {
        change((s) => ({ sharing: s.sharing.filter((x) => x.vehicleId !== 'v1') }))
        sample()
      },
    },
    chat: {
      async send({ id, text, alert }) {
        change((s) => (s.messages.some((m) => m.id === id) ? {} : { messages: [...s.messages, { id, authorId: s.meId, text, alert, sentAt: now(), acknowledgedBy: [] }] }))
        if (!alert) return
        // Sample crew reply, so the acknowledgement step can be seen on one device.
        const reply = setTimeout(() => {
          replies.delete(reply)
          if (connection === 'online') change((s) => ({ messages: s.messages.map((m) => (m.id === id && !m.acknowledgedBy.includes('mika') ? { ...m, acknowledgedBy: [...m.acknowledgedBy, 'mika'] } : m)) }))
        }, 1_500)
        replies.add(reply)
      },
      acknowledge: (id) => act((s) => ({ messages: s.messages.map((m) => (m.id === id && !m.acknowledgedBy.includes(s.meId) ? { ...m, acknowledgedBy: [...m.acknowledgedBy, s.meId] } : m)) })),
    },
    plan: {
      saveStop: (stop) => act((s) => ({ stops: upsert(s.stops, stop) })),
      removeStop: (id) => act((s) => ({ stops: without(s.stops, id) })),
      savePackingItem: (item) => act((s) => ({ packing: upsert(s.packing, item) })),
      removePackingItem: (id) => act((s) => ({ packing: without(s.packing, id) })),
      createPoll: (id, question, options) => act((s) => ({ polls: [{ id, question, closed: false, votes: {}, options: options.map((label, i) => ({ id: `${id}-${i}`, label })) }, ...s.polls] })),
      vote: (pollId, optionId) => act((s) => ({ polls: s.polls.map((p) => (p.id === pollId ? { ...p, votes: { ...p.votes, [s.meId]: optionId } } : p)) })),
      closePoll: (pollId) => act((s) => ({ polls: s.polls.map((p) => (p.id === pollId ? { ...p, closed: true } : p)) })),
    },
    wallet: {
      saveExpense: (expense) => act((s) => {
        if (!sharesMatch(expense.amount, expense.shares)) throw new AppError('SHARES_MISMATCH')
        return { expenses: upsert(s.expenses, expense) }
      }),
      voidExpense: (id) => act((s) => ({ expenses: without(s.expenses, id) })),
      recordSettlement: (id, toId, amount) => act((s) => ({ settlements: [...without(s.settlements, id), { id, fromId: s.meId, toId, amount, confirmed: false }] })),
      confirmSettlement: (id) => act((s) => ({ settlements: s.settlements.map((x) => (x.id === id ? { ...x, confirmed: true } : x)) })),
    },
    album: {
      async add({ id, caption, place }, file) {
        if (connection === 'offline') throw new AppError('NETWORK')
        files.set(id, file)
        change((s) => ({ photos: [{ id, authorId: s.meId, caption, place, addedAt: now() }, ...without(s.photos, id)] }))
      },
      remove: (id) => act((s) => ({ photos: without(s.photos, id) })),
      load: async (id) => files.get(id) ?? null,
    },
  }
}

async function unavailable(): Promise<never> {
  throw new AppError('FORBIDDEN')
}

function sinceNow() {
  const start = performance.now()
  return () => performance.now() - start
}

function restore(storage: Options['storage']): TripState {
  try {
    const saved = storage?.getItem(STORAGE_KEY)
    if (saved) return { ...demoState(), ...(JSON.parse(saved) as Partial<TripState>) }
  } catch {
    // Unreadable data: start from the sample again.
  }
  return demoState()
}
