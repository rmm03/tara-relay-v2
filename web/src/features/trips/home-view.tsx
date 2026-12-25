'use client'

import { Bot, Flag, Images, Luggage, Map as MapIcon, MapPin, ShieldAlert, Wallet, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, Columns, Empty, Page, Progress, Row, Stack } from '@/components/ui/card'
import { totalOf } from '@/domain/money'
import { nextStop } from '@/domain/schedule'
import { MemberRow } from '@/features/convoy/member-row'
import { useConvoy, useTrip } from '@/features/session/trip-context'
import { formatCash } from '@/lib/format'
import { Scene } from './scene'
import type { Section } from './trip-plan-view'

const STATUS = { planning: 'Planning', active: 'On the road', ended: 'Ended' } as const

export function HomeView({ go }: { go: (tab: 'map' | 'trip' | 'wallet', section?: Section) => void }) {
  const { state, me, open, clock, session } = useTrip()
  const { statuses } = useConvoy()
  const { trip, stops, packing } = state
  const next = nextStop(stops)
  const visited = stops.filter((s) => s.visited).length
  return (
    <Page title={session.mode === 'demo' ? 'Kumusta!' : `Hi, ${me.name}`}>
      <Columns>
        <Stack>
          <section className="relative isolate flex min-h-[185px] flex-col items-start justify-center gap-2 overflow-hidden rounded-[22px] bg-[#e8f3ff] p-5 text-[#182037]">
            <Scene className="absolute inset-0 -z-10 [mask-image:linear-gradient(to_right,#0001,#000_115%)]" />
            <span className="rounded-full bg-[#e0f8ed] px-2.5 py-1 text-xs font-bold text-[#087859]">{STATUS[trip.status]}</span>
            <h2 className="text-[1.4rem] font-bold tracking-tight break-words">{trip.name}</h2>
            <p className="text-sm text-[#314565]">{trip.origin} to {trip.destination} · {trip.distanceKm} km</p>
            <Button onClick={() => go('map')}><MapIcon size={18} aria-hidden />Open map</Button>
          </section>
          <Card title="Up next">
            {next ? <Row icon={MapPin} title={next.name} detail={[next.activity, clock(next.scheduledAt)].filter(Boolean).join(' · ')} onClick={() => go('trip')} />
              : <Row icon={Flag} title={stops.length ? 'All stops visited' : 'No stops planned yet'} detail={stops.length ? 'View itinerary' : 'Add your first stop'} onClick={() => go('trip')} />}
            {stops.length > 0 && <><Progress value={visited} max={stops.length} label="Stops visited" /><p className="mt-1.5 text-xs text-muted">{visited} of {stops.length} stops visited</p></>}
          </Card>
          <Card title="Trip tools">
            <Row icon={Luggage} title="Packing list" detail={packing.length ? `${packing.filter((p) => p.packed).length} of ${packing.length} packed` : 'Nothing added yet'} onClick={() => go('trip', 'packing')} />
            <Row icon={Wallet} tone="green" title="Expenses" detail={state.expenses.length ? `${formatCash(totalOf(state.expenses))} spent` : 'No expenses yet'} onClick={() => go('wallet')} />
            <Row icon={Images} tone="orange" title="Memories" detail="Album and trip recap" onClick={() => go('trip', 'memories')} />
          </Card>
        </Stack>
        <Stack>
          <Card title="Convoy" action={<Button variant="text" onClick={() => open('invite')}>Invite</Button>}>
            {statuses.length === 0 && <Empty>No vehicles yet. Add yours in trip settings.</Empty>}
            {statuses.map((s) => <MemberRow key={s.vehicle.id} status={s} />)}
          </Card>
          <Card>
            <Row icon={Bot} title="Ask Takumi" detail="Answers from your trip data" onClick={() => open('takumi')} />
            {trip.status !== 'ended' && <Row icon={Zap} tone="orange" title="Quick alerts" detail="Send a signal to your convoy" onClick={() => open('alerts')} />}
            <Row icon={ShieldAlert} tone="red" title="Safety center" detail="SOS and offline tools" onClick={() => open('safety')} />
          </Card>
        </Stack>
      </Columns>
    </Page>
  )
}
