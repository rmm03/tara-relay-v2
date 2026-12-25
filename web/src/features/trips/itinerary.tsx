'use client'

import { Calculator, Check, ChevronRight, Download, Flag, MapPin, Plus, Search, Timer } from 'lucide-react'
import { Fragment, useState } from 'react'
import type { PlaceKind } from '@/application/places'
import { Button } from '@/components/ui/button'
import { Card, Columns, Empty, Row, Stack } from '@/components/ui/card'
import { ErrorText, Field } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { parsePesos } from '@/domain/money'
import { countdown, epochToZoned, sortStops, zonedToEpoch } from '@/domain/schedule'
import type { Stop } from '@/domain/trip'
import { NearbySheet } from '@/features/places/nearby-sheet'
import { usePlaces } from '@/features/places/use-places'
import { useNow, useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'
import { formatCash, formatDay } from '@/lib/format'
import { saveFuel, useFuel } from './use-fuel'
import { useSaveOffline } from './use-save-offline'
import { pagePath } from '@/config/platform'

const ACTIVITY: Partial<Record<PlaceKind, string>> = { fuel: 'Refuel', food: 'Meal', coffee: 'Coffee break', repair: 'Car repair' }

export function Itinerary() {
  const { state } = useTrip()
  const { trip } = state
  const { estimate } = useFuel()
  const offline = useSaveOffline()
  const [editing, setEditing] = useState<{ stop: Stop | null; suggested?: Pick<Stop, 'name' | 'activity'> } | null>(null)
  const [finding, setFinding] = useState(false)
  const places = usePlaces()
  const [fuelOpen, setFuelOpen] = useState(false)
  const ended = trip.status === 'ended'
  const stops = sortStops(state.stops)
  return (
    <Columns>
      <Card title="Stops" action={!ended && <Button variant="text" onClick={() => setEditing({ stop: null })}><Plus size={17} aria-hidden />Add stop</Button>}>
        {stops.length === 0 && <Empty>No stops yet. Add where you will meet, eat or refuel.</Empty>}
        {stops.map((stop, i) => {
          const day = formatDay(stop.scheduledAt, trip.timeZone)
          const newDay = i === 0 || day !== formatDay(stops[i - 1]!.scheduledAt, trip.timeZone)
          return (
            <Fragment key={stop.id}>
              {newDay && <h3 className="pt-2 text-xs font-bold text-muted">{day}</h3>}
              <StopRow stop={stop} last={i === stops.length - 1} onClick={ended ? undefined : () => setEditing({ stop })} />
            </Fragment>
          )
        })}
        {!ended && places && <Row icon={Search} title="Find a stop" detail="Fuel, food, coffee and repair near your stops" onClick={() => setFinding(true)} />}
      </Card>
      <Stack>
        <Card title="Plan your drive">
          <Departure />
          <Row icon={Calculator} tone="green" title="Fuel & toll estimate" detail={estimate ? `${formatCash(estimate.cost)} per vehicle · ${estimate.liters.toFixed(1)} L` : 'Enter a fuel efficiency above zero'} onClick={() => setFuelOpen(true)} />
          <Row icon={Download} title="Save offline" detail={offline.label} onClick={offline.save} />
          <ErrorText>{offline.error?.message}</ErrorText>
          <a href={pagePath('/saved')} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-text">Open saved itinerary</a>
        </Card>
      </Stack>
      {editing && <StopForm {...editing} onClose={() => setEditing(null)} />}
      {finding && places && <NearbySheet finder={places} purpose="stops" onClose={() => setFinding(false)} onPick={(place, kind) => { setFinding(false); setEditing({ stop: null, suggested: { name: place.name.slice(0, 65), activity: ACTIVITY[kind] ?? '' } }) }} />}
      {fuelOpen && <FuelForm onClose={() => setFuelOpen(false)} />}
    </Columns>
  )
}

function StopRow({ stop, last, onClick }: { stop: Stop; last: boolean; onClick?: () => void }) {
  const { clock } = useTrip()
  return <Row icon={stop.visited ? Check : last ? Flag : MapPin} tone={stop.visited ? 'green' : 'blue'} title={stop.name} detail={[stop.activity, stop.visited && 'Visited'].filter(Boolean).join(' · ')} onClick={onClick}
    end={<span className="flex shrink-0 items-center gap-1 text-sm text-muted">{clock(stop.scheduledAt)}{onClick && <ChevronRight size={17} aria-hidden />}</span>} />
}

function Departure() {
  const { state: { trip }, clock } = useTrip()
  const now = useNow()
  if (trip.departAt === null) return <Row icon={Timer} title="Departure countdown" detail="No departure time was set" />
  const left = countdown(trip.departAt, now)
  return <Row icon={Timer} title="Departure countdown" detail={left ? `${left.days}d ${left.hours}h ${left.minutes}m` : `Departed ${formatDay(trip.departAt, trip.timeZone)}, ${clock(trip.departAt)}`} />
}

function StopForm({ stop, suggested, onClose }: { stop: Stop | null; suggested?: Pick<Stop, 'name' | 'activity'>; onClose: () => void }) {
  const { state, session } = useTrip()
  const { timeZone } = state.trip
  // The draft keeps the revision it started from. If someone else saves first, the server reports a conflict.
  const [draft, setDraft] = useState(() => {
    const at = stop?.scheduledAt ?? sortStops(state.stops).at(-1)?.scheduledAt ?? state.trip.departAt ?? session.now()
    return { id: stop?.id ?? crypto.randomUUID(), revision: stop?.revision ?? 0, name: stop?.name ?? suggested?.name ?? '', activity: stop?.activity ?? suggested?.activity ?? '', visited: stop?.visited ?? false, local: epochToZoned(at, timeZone) }
  })
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const { run, pending, error } = useAction()
  const edit = (change: Partial<typeof draft>) => { setDraft((d) => ({ ...d, ...change })); setRequestId(crypto.randomUUID()) }
  const latest = state.stops.find((s) => s.id === draft.id)

  async function save() {
    const { local, ...rest } = draft
    const scheduledAt = zonedToEpoch(local, timeZone)
    if (scheduledAt === null) return
    if (await run(() => session.plan.saveStop({ ...rest, name: draft.name.trim(), activity: draft.activity.trim(), scheduledAt }, requestId))) onClose()
  }
  return (
    <Sheet title={stop ? 'Edit stop' : 'Add stop'} onClose={onClose}>
      <form className="grid gap-3.5" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Field label="Location" value={draft.name} onChange={(e) => edit({ name: e.target.value })} required pattern=".*\S.*" maxLength={65} />
        <Field label="Date and time" type="datetime-local" value={draft.local} onChange={(e) => edit({ local: e.target.value })} required hint={`Trip time, ${timeZone}`} />
        <Field label="Activity" value={draft.activity} onChange={(e) => edit({ activity: e.target.value })} maxLength={65} placeholder="Coffee break" />
        <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" className="size-5 accent-brand" checked={draft.visited} onChange={(e) => edit({ visited: e.target.checked })} />Visited</label>
        <ErrorText>{error?.message}</ErrorText>
        {error?.code === 'CONFLICT' && latest && (
          <Button variant="soft" onClick={() => edit({ revision: latest.revision, name: latest.name, activity: latest.activity, visited: latest.visited, local: epochToZoned(latest.scheduledAt, timeZone) })}>Load latest version</Button>
        )}
        <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save stop'}</Button>
        {stop && <Button variant="textDanger" disabled={pending} onClick={async () => { if (await run(() => session.plan.removeStop(stop.id))) onClose() }}>Remove stop</Button>}
      </form>
    </Sheet>
  )
}

function FuelForm({ onClose }: { onClose: () => void }) {
  const { state } = useTrip()
  const { settings } = useFuel()
  const [kmPerLiter, setKmPerLiter] = useState(String(settings.kmPerLiter))
  const [price, setPrice] = useState(String(settings.pricePerLiter / 100))
  const [tolls, setTolls] = useState(String(settings.tolls / 100))
  const [problem, setProblem] = useState('')
  function save() {
    const [pricePerLiter, tollAmount, efficiency] = [parsePesos(price), parsePesos(tolls), Number(kmPerLiter)]
    if (!(efficiency > 0)) return setProblem('Fuel efficiency must be above zero.')
    if (pricePerLiter === null || tollAmount === null) return setProblem('Enter peso amounts such as 62 or 62.50.')
    saveFuel({ kmPerLiter: efficiency, pricePerLiter, tolls: tollAmount })
    onClose()
  }
  return (
    <Sheet title="Fuel & tolls" onClose={onClose}>
      <form className="grid gap-3.5" noValidate onSubmit={(e) => { e.preventDefault(); save() }}>
        <p className="text-sm text-muted">For the planned {state.trip.distanceKm} km. Prices and tolls are your own estimates.</p>
        <Field label="Fuel efficiency (km/L)" inputMode="decimal" value={kmPerLiter} onChange={(e) => setKmPerLiter(e.target.value)} />
        <Field label="Fuel price (₱/L)" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        <Field label="Tolls (₱)" inputMode="decimal" value={tolls} onChange={(e) => setTolls(e.target.value)} />
        <ErrorText>{problem}</ErrorText>
        <Button type="submit">Calculate</Button>
      </form>
    </Sheet>
  )
}
