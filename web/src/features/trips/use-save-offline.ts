'use client'

import { useEffect, useState } from 'react'
import { useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'
import { loadItinerary, saveItinerary } from '@/infrastructure/device/saved-itinerary'

export function useSaveOffline() {
  const { state, session, clock } = useTrip()
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const { run, error } = useAction()
  const { id, name, timeZone } = state.trip

  useEffect(() => {
    let current = true
    loadItinerary().then((saved) => { if (current && saved?.tripId === id) setSavedAt(saved.savedAt) }, () => {})
    return () => { current = false }
  }, [id])

  const save = () => run(async () => {
    const at = session.now()
    await saveItinerary({
      tripId: id, name, timeZone, savedAt: at,
      stops: state.stops, packing: state.packing,
    })
    setSavedAt(at)
  })
  return { save, error, label: savedAt === null ? 'Open it later without signal' : `Saved at ${clock(savedAt)}. Tap to update.` }
}
