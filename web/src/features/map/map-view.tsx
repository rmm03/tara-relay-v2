'use client'

import { Bot, ChevronDown, ChevronUp, ShieldAlert, Zap } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { MemberRow } from '@/features/convoy/member-row'
import { TalkButton } from '@/features/connect/talk-button'
import { useConvoy, useTrip } from '@/features/session/trip-context'
import { cn } from '@/lib/cn'
import { formatDuration } from '@/lib/format'
import { IllustratedMap } from './illustrated-map'

// Mapbox is about 500 kB, so it loads only for a live trip with a token.
const LiveMap = dynamic(() => import('./live-map').then((m) => m.LiveMap), { ssr: false, loading: () => <div className="absolute inset-0 animate-pulse bg-sunken" /> })

const FLOATING = 'absolute z-[1] flex min-h-11 items-center gap-2 rounded-full bg-surface font-bold shadow-lift'

export function MapView() {
  const { session, open, mapboxToken } = useTrip()
  const { statuses } = useConvoy()
  return (
    <div className="flex h-full flex-col wide:block">
      <div className="relative min-h-0 flex-1 overflow-hidden bg-[#e8eee9] wide:absolute wide:inset-0">
        {session.mode === 'demo' ? <IllustratedMap statuses={statuses} /> : mapboxToken ? <LiveMap statuses={statuses} token={mapboxToken} /> : <NoMap />}
        {session.mode === 'demo' && <span className="absolute top-1.5 left-3.5 rounded-full bg-surface/90 px-2.5 py-1.5 text-xs font-semibold text-muted wide:top-8 wide:right-32 wide:left-auto">Demo map</span>}
        <button type="button" className={cn(FLOATING, 'top-2.5 right-3.5 px-3.5 text-danger-text wide:top-6 wide:right-6')} onClick={() => open('sos')}><ShieldAlert size={19} aria-hidden />SOS</button>
        <button type="button" className={cn(FLOATING, 'bottom-9 left-3.5 p-1 wide:bottom-6 wide:left-auto wide:right-24 wide:pr-4')} onClick={() => open('takumi')} aria-label="Ask Takumi">
          <span className="grid size-9 place-items-center rounded-full bg-pale text-brand-text"><Bot size={22} aria-hidden /></span>
          <span className="hidden wide:inline">Ask Takumi</span>
        </button>
      </div>
      <TripSheet />
    </div>
  )
}

function NoMap() {
  return (
    <div className="absolute inset-0 grid place-content-center gap-1 bg-sunken px-8 text-center wide:pl-[430px]">
      <b>The live map is not set up</b>
      <p className="text-sm text-muted">This site needs a Mapbox token to draw the map and arrival times. The convoy list still shows speeds and data age.</p>
    </div>
  )
}

function TripSheet() {
  const { state, view, open, myVehicle, clock } = useTrip()
  const { statuses, mine, now } = useConvoy()
  const [expanded, setExpanded] = useState(false)
  const dragFrom = useRef<number | null>(null)
  const { trip } = state
  const count = statuses.length
  const arriveAt = mine?.arriveAt ?? null
  const isLive = statuses.some((s) => s.freshness === 'live')
  const status = trip.status === 'ended' ? 'Ended' : view.connection !== 'online' ? 'Offline' : isLive ? 'Live' : 'Planning'

  return (
    <section aria-label="Trip summary" className="relative z-[2] -mt-5 flex max-h-[75%] shrink-0 flex-col rounded-t-[26px] bg-surface px-4 pb-3 shadow-panel wide:absolute wide:top-6 wide:left-6 wide:mt-0 wide:max-h-[calc(100%-48px)] wide:w-[372px] wide:rounded-[25px] wide:px-6 wide:pt-5 wide:pb-6">
      <button
        type="button"
        aria-expanded={expanded}
        aria-label="Convoy list"
        className="grid h-6 w-full shrink-0 touch-none place-items-center wide:hidden"
        onPointerDown={(e) => { dragFrom.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerUp={(e) => {
          const moved = e.clientY - (dragFrom.current ?? e.clientY)
          if (Math.abs(moved) > 14) setExpanded(moved < 0)
        }}
        onClick={(e) => {
          const moved = Math.abs(e.clientY - (dragFrom.current ?? e.clientY))
          // Keyboard clicks report detail 0 and have no drag to compare with.
          if (e.detail === 0 || moved <= 14) setExpanded((v) => !v)
        }}
      >
        <span className="h-1 w-[38px] rounded bg-line" />
      </button>

      <div className="flex items-center justify-between gap-2.5 wide:flex-col-reverse wide:items-start">
        <div className="min-w-0 max-w-full">
          <h1 className="truncate text-[1.32rem] font-bold tracking-tight">{trip.name}</h1>
          <p className="hidden text-sm text-muted wide:block">{trip.origin} to {trip.destination} · {trip.distanceKm} km</p>
        </div>
        <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-bold', status === 'Live' ? 'bg-good-pale text-good' : 'bg-sunken text-muted')}>{status}</span>
      </div>

      <div className="flex items-center justify-between gap-2 py-3 wide:border-b wide:border-line wide:py-5">
        <Stat label="Arrival" value={arriveAt === null ? '—' : <Unit text={clock(arriveAt)} />} />
        <Stat label="Remaining" value={arriveAt === null ? '—' : <Unit text={formatDuration(arriveAt - now)} />} />
        <button type="button" className="min-h-11 text-left" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
          <span className="flex items-center gap-1 text-[0.8rem] text-muted">Convoy <span className="wide:hidden">{expanded ? <ChevronDown size={13} /> : <ChevronUp size={13} />}</span></span>
          <span className="block text-[1.05rem] font-bold whitespace-nowrap"><Unit text={`${count} ${count === 1 ? 'vehicle' : 'vehicles'}`} /></span>
        </button>
      </div>

      <div className={cn('min-h-0 overflow-y-auto border-t border-line py-2 wide:block wide:border-0', !expanded && 'hidden')}>
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Convoy</h2>
          <Button variant="text" onClick={() => open('invite')}>Invite</Button>
        </div>
        {statuses.map((s) => <MemberRow key={s.vehicle.id} status={s} />)}
        {count === 0 && <p className="py-2 text-sm text-muted">No vehicles yet. Add yours to appear here.</p>}
      </div>

      {trip.status !== 'ended' && (
        <div className="flex shrink-0 gap-3">
          {/* Until the driver has a vehicle, adding one is the useful next step. */}
          {myVehicle ? <TalkButton className="flex-1" /> : <Button className="flex-1" onClick={() => open('my-vehicle')}>Add my vehicle</Button>}
          <Button variant="soft" onClick={() => open('alerts')}><Zap size={19} aria-hidden />Alerts</Button>
        </div>
      )}
    </section>
  )
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <p className="text-[0.8rem] text-muted">{label}</p>
      <p className="text-[1.05rem] font-bold whitespace-nowrap">{value}</p>
    </div>
  )
}

/** Numbers bold, units lighter, as in the prototype. */
const Unit = ({ text }: { text: string }) => text.split(' ').map((part, i) => <span key={i} className={cn(!/^\d/.test(part) && 'text-[0.85rem] font-semibold')}>{i > 0 && ' '}{part}</span>)
