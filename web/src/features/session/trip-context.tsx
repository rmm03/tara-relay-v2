'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { TripSession, TripState, TripView } from '@/application/trip-session'
import { convoyStatus } from '@/domain/convoy'
import type { EpochMs, Id, Member, Vehicle } from '@/domain/trip'
import { formatClock } from '@/lib/format'
import type { Outbox } from '@/features/connect/use-outbox'
import type { DialogName } from './dialogs'

export interface TripContextValue {
  session: TripSession
  view: TripView
  state: TripState
  me: Member
  myVehicle: Vehicle | null
  nameOf: (memberId: Id) => string
  clock: (at: EpochMs) => string
  open: (dialog: DialogName) => void
  outbox: Outbox
  mapboxToken: string | null
}

const TripContext = createContext<TripContextValue | null>(null)

export function useTrip(): TripContextValue {
  const value = useContext(TripContext)
  if (!value) throw new Error('useTrip needs a TripProvider')
  return value
}

export const useTripView = (session: TripSession): TripView => useSyncExternalStore(session.subscribe, session.getView, session.getView)

type ProviderProps = Pick<TripContextValue, 'session' | 'view' | 'state' | 'open' | 'outbox' | 'mapboxToken'> & { children: ReactNode }

export function TripProvider({ children, ...given }: ProviderProps) {
  const { state, session, view, open, outbox, mapboxToken } = given
  const nameOf = useCallback((id: Id) => (id === state.meId ? 'You' : (state.members.find((m) => m.id === id)?.name ?? 'Former member')), [state])
  const clock = useCallback((at: EpochMs) => formatClock(at, state.trip.timeZone), [state.trip.timeZone])
  const value = useMemo<TripContextValue | null>(() => {
    const me = state.members.find((m) => m.id === state.meId)
    if (!me) return null
    return { session, view, state, open, outbox, mapboxToken, me, nameOf, clock, myVehicle: state.vehicles.find((v) => v.driverId === me.id) ?? null }
  }, [session, view, state, open, outbox, mapboxToken, nameOf, clock])
  return value && <TripContext value={value}>{children}</TripContext>
}

/** Session time, refreshed each second so data ages on screen without new events. */
export function useNow(): EpochMs {
  const { session } = useTrip()
  const [now, setNow] = useState(() => session.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(session.now()), 1000)
    return () => clearInterval(timer)
  }, [session])
  return now
}

export function useConvoy() {
  const { state, view, myVehicle } = useTrip()
  const ticking = useNow()
  // A sample can arrive between ticks; never let it look like it came from the future.
  const now = Math.max(ticking, ...Object.values(state.positions).map((p) => Math.min(p.capturedAt, p.receivedAt)))
  const statuses = convoyStatus({
    vehicles: state.vehicles, positions: state.positions, route: state.route, referenceVehicleId: myVehicle?.id ?? null, now, connected: view.connection === 'online',
  })
  return { statuses, now, mine: statuses.find((s) => s.vehicle.id === myVehicle?.id) ?? null }
}
