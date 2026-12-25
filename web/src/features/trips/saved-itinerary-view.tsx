'use client'

import { Check, MapPin } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Card, Empty, Page, Row, Stack } from '@/components/ui/card'
import { sortStops } from '@/domain/schedule'
import { loadItinerary, type SavedItinerary } from '@/infrastructure/device/saved-itinerary'
import { formatClock, formatDay } from '@/lib/format'

/** Opens with no connection. A saved copy, not navigation. */
export function SavedItineraryView() {
  const [saved, setSaved] = useState<SavedItinerary | null | undefined>(undefined)
  useEffect(() => {
    loadItinerary().then(setSaved, () => setSaved(null))
  }, [])
  // A plain link: client-side navigation would need the network.
  // eslint-disable-next-line @next/next/no-html-link-for-pages
  const back = <a href="/" className="inline-flex min-h-11 items-center font-semibold text-brand-text">Back to app</a>
  if (saved === undefined) return <Page title="Saved itinerary"><p>Opening…</p></Page>
  if (saved === null) return <Page title="Saved itinerary" action={back}><Card><Empty>Nothing is saved on this device. Open a trip and choose Save offline.</Empty></Card></Page>
  const { timeZone } = saved
  const when = (at: number) => `${formatDay(at, timeZone)}, ${formatClock(at, timeZone)}`
  return (
    <Page title={saved.name} action={back}>
      <p className="mb-4 rounded-xl bg-warn-pale px-3 py-2 text-sm text-warn">Saved copy from {when(saved.savedAt)}. The group may have changed the plan since then.</p>
      <Stack>
        <Card title="Stops">
          {saved.stops.length === 0 && <Empty>No stops were saved.</Empty>}
          {sortStops(saved.stops.map((s) => ({ ...s, revision: 0 }))).map((s) => <Row key={s.id} icon={s.visited ? Check : MapPin} tone={s.visited ? 'green' : 'blue'} title={s.name} detail={[when(s.scheduledAt), s.activity].filter(Boolean).join(' · ')} />)}
        </Card>
        {saved.packing.length > 0 && <Card title="Packing"><ul>{saved.packing.map((p) => <li key={p.id} className="py-1.5">{p.packed ? '✓' : '○'} {p.name}{p.packed && <span className="sr-only"> (packed)</span>}</li>)}</ul></Card>}
      </Stack>
    </Page>
  )
}
