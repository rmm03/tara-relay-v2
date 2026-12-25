'use client'

import { Images, MapPin } from 'lucide-react'
import { Card, Columns, Empty, Row, Stack } from '@/components/ui/card'
import { sortStops } from '@/domain/schedule'
import { useTrip } from '@/features/session/trip-context'
import { formatDay } from '@/lib/format'
import { Album } from './album'
import { Recap } from './recap'

export function Memories() {
  const { state, clock, nameOf } = useTrip()
  const visited = sortStops(state.stops).filter((s) => s.visited)
  const when = (at: number) => `${formatDay(at, state.trip.timeZone)}, ${clock(at)}`
  const timeline = [
    // Stops record that they were visited, not when, so the time is the scheduled one.
    ...visited.map((s) => ({ id: s.id, at: s.scheduledAt, icon: MapPin, title: s.name, detail: ['Planned', when(s.scheduledAt), s.activity && `· ${s.activity}`].filter(Boolean).join(' ') })),
    ...state.photos.map((p) => ({ id: p.id, at: p.addedAt, icon: Images, title: p.caption || `Photo by ${nameOf(p.authorId)}`, detail: ['Added', when(p.addedAt), p.place && `· ${p.place}`].filter(Boolean).join(' ') })),
  ].sort((a, b) => a.at - b.at)
  return (
    <Columns>
      <Album />
      <Stack>
        <Card title="Travel timeline">
          {timeline.length === 0 && <Empty>Stops you mark as visited, and photos, appear here.</Empty>}
          {timeline.map(({ id, icon, title, detail }) => <Row key={id} icon={icon} title={title} detail={detail} />)}
        </Card>
        <Recap visited={visited} />
      </Stack>
    </Columns>
  )
}
