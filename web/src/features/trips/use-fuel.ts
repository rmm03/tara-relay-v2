'use client'

import { useSyncExternalStore } from 'react'
import { estimateFuel } from '@/domain/fuel'
import { useTrip } from '@/features/session/trip-context'

export interface FuelSettings {
  kmPerLiter: number
  /** Centavos. */
  pricePerLiter: number
  tolls: number
}

/** Personal estimate inputs for this visit. Not shared, since every car differs. */
let settings: FuelSettings = { kmPerLiter: 12, pricePerLiter: 6200, tolls: 0 }
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener) }
const get = () => settings

export function saveFuel(next: FuelSettings) {
  settings = next
  listeners.forEach((l) => l())
}

export function useFuel() {
  const { state } = useTrip()
  const current = useSyncExternalStore(subscribe, get, get)
  return { settings: current, estimate: estimateFuel({ distanceKm: state.trip.distanceKm, ...current }) }
}
