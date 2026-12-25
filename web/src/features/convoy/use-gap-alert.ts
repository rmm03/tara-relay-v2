'use client'

import { useEffect, useRef, useState } from 'react'
import { trailingVehicle } from '@/domain/assistant'
import { DEFAULT_GAP_POLICY, INITIAL_GAP_STATE, stepGapAlert } from '@/domain/gap-alert'
import { useConvoy, useTrip } from '@/features/session/trip-context'

const SHOW_MS = 15_000

/** Watches the furthest trailing car and returns a notice while one is due. */
export function useGapAlert(triggerKm: number): string | null {
  const { statuses, now, mine } = useConvoy()
  const { nameOf } = useTrip()
  const memory = useRef(INITIAL_GAP_STATE)
  const [notice, setNotice] = useState<{ text: string; at: number } | null>(null)

  const last = trailingVehicle(statuses)
  const gapM = mine?.freshness === 'live' && last ? -last.gapM! : null
  const name = last ? nameOf(last.vehicle.driverId) : ''

  useEffect(() => {
    const triggerM = triggerKm * 1000
    const step = stepGapAlert(memory.current, gapM, now, { ...DEFAULT_GAP_POLICY, triggerM, clearM: triggerM * 0.75 })
    memory.current = step.state
    if (step.raise) setNotice({ text: `${name} is ${(gapM! / 1000).toFixed(1)} km behind you.`, at: now })
  }, [gapM, name, now, triggerKm])

  return notice && now - notice.at < SHOW_MS ? notice.text : null
}
