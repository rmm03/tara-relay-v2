'use client'

import { Coffee, Fuel, Hospital, Navigation, Phone, Plus, Shield, Utensils, Wrench, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import type { Near, NearbyResult, Place, PlaceFinder, PlaceKind } from '@/application/places'
import { Button } from '@/components/ui/button'
import { Empty } from '@/components/ui/card'
import { ErrorText, Select } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { sortStops } from '@/domain/schedule'
import { useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'
import { formatDistance } from '@/lib/format'

const KINDS: Record<PlaceKind, { label: string; icon: LucideIcon }> = {
  fuel: { label: 'Fuel', icon: Fuel }, food: { label: 'Food', icon: Utensils }, coffee: { label: 'Coffee', icon: Coffee },
  repair: { label: 'Car repair', icon: Wrench }, hospital: { label: 'Hospital', icon: Hospital }, police: { label: 'Police', icon: Shield },
}
const STOP_KINDS: PlaceKind[] = ['fuel', 'food', 'coffee', 'repair']
const HELP_KINDS: PlaceKind[] = ['hospital', 'police', 'repair']
const ME = ':me'

interface Props {
  finder: PlaceFinder
  /** `help` searches around the person; `stops` searches along the plan and can add a stop. */
  purpose: 'help' | 'stops'
  onPick?: (place: Place, kind: PlaceKind) => void
  onClose: () => void
}

export function NearbySheet({ finder, purpose, onPick, onClose }: Props) {
  const { state } = useTrip()
  const towns = [...new Set([...sortStops(state.stops).filter((s) => !s.visited).map((s) => s.name), state.trip.destination, state.trip.origin])]
  const [where, setWhere] = useState(purpose === 'help' ? ME : towns[0]!)
  const [found, setFound] = useState<(NearbyResult & { kind: PlaceKind }) | null>(null)
  const { run, pending, error } = useAction()

  const search = (kind: PlaceKind) => {
    const near: Near = where === ME ? 'me' : { name: where }
    setFound(null)
    void run(async () => setFound({ ...(await finder.find(kind, near)), kind }))
  }
  return (
    <Sheet title={purpose === 'help' ? 'Nearby help' : 'Find a stop'} onClose={onClose}>
      <div className="grid gap-3.5">
        {purpose === 'help' && <p className="text-sm">In an emergency, call 911 first. This list may be incomplete or out of date.</p>}
        <Select label="Near" value={where} disabled={pending} onChange={(e) => { setWhere(e.target.value); setFound(null) }}
          options={[...towns.map((name) => ({ value: name, label: name })), { value: ME, label: 'My location now' }]} />
        {where === ME && !finder.simulated && <p className="text-xs text-muted">Your approximate location is sent to Mapbox for this search only. Your trip does not see it.</p>}
        <div role="group" aria-label="Type of place" className="grid grid-cols-2 gap-2">
          {(purpose === 'help' ? HELP_KINDS : STOP_KINDS).map((kind) => {
            const { label, icon: Icon } = KINDS[kind]
            return <Button key={kind} variant={found?.kind === kind ? 'primary' : 'soft'} disabled={pending} aria-pressed={found?.kind === kind} onClick={() => search(kind)}><Icon size={18} aria-hidden />{label}</Button>
          })}
        </div>
        <ErrorText>{error?.code === 'INVALID_INPUT' ? `Could not find “${where}” on the map. Choose another place.` : error?.message}</ErrorText>
        <div aria-live="polite">
          {pending && <Empty>Searching…</Empty>}
          {found && (
            <>
              <p className="text-sm text-muted">{finder.simulated ? 'Sample results, not real places.' : <>Near <b>{found.near}</b>. Distances are in a straight line. Check that a place is open before you go.</>}</p>
              {found.places.length === 0 && <Empty>Nothing listed within 15 km. That does not mean there is nothing there.</Empty>}
              <ul>{found.places.map((place) => <PlaceRow key={place.id} place={place} real={!finder.simulated} onPick={onPick && (() => onPick(place, found.kind))} />)}</ul>
              {!finder.simulated && <p className="pt-2 text-xs text-muted">Places by Mapbox</p>}
            </>
          )}
        </div>
      </div>
    </Sheet>
  )
}

const LINK = 'inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-text'

function PlaceRow({ place, real, onPick }: { place: Place; real: boolean; onPick?: () => void }) {
  const { lat, lng } = place.location
  return (
    <li className="border-line py-2.5 not-first:border-t">
      <div className="flex justify-between gap-3"><b className="min-w-0 break-words">{place.name}</b><span className="shrink-0 text-sm text-muted">{formatDistance(place.distanceM)}</span></div>
      <p className="text-sm break-words text-muted">{place.address}</p>
      <div className="flex flex-wrap gap-x-5">
        {onPick && <Button variant="text" onClick={onPick} aria-label={`Add ${place.name} as a stop`}><Plus size={16} aria-hidden />Add stop</Button>}
        {real && <a className={LINK} href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`} target="_blank" rel="noreferrer" aria-label={`Directions to ${place.name}`}><Navigation size={16} aria-hidden />Directions</a>}
        {place.phone && <a className={LINK} href={`tel:${place.phone.replace(/[^\d+]/g, '')}`} aria-label={`Call ${place.name}`}><Phone size={16} aria-hidden />Call</a>}
      </div>
    </li>
  )
}
