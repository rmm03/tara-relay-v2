'use client'

import { Camera, Copy, MapPin } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, Columns, Empty, Row, Stack } from '@/components/ui/card'
import { ErrorText } from '@/components/ui/fields'
import { totalOf } from '@/domain/money'
import { sortStops } from '@/domain/schedule'
import { useTrip } from '@/features/session/trip-context'
import { Scene } from '@/features/trips/scene'
import { formatCash } from '@/lib/format'

export function Memories() {
  const { state, session, clock } = useTrip()
  const visited = sortStops(state.stops).filter((s) => s.visited)
  return (
    <Columns>
      {session.mode === 'demo' ? <DemoAlbum /> : (
        <Card title="Trip album"><Empty>Photo sharing is not available yet. It will open once private photo storage is ready.</Empty></Card>
      )}
      <Stack>
        <Card title="Travel timeline">
          {visited.length === 0 && <Empty>Stops you mark as visited appear here.</Empty>}
          {visited.map((s) => <Row key={s.id} icon={MapPin} title={s.name} detail={[clock(s.scheduledAt), s.activity].filter(Boolean).join(' · ')} />)}
        </Card>
        <Recap visited={visited.map((s) => s.name)} />
      </Stack>
    </Columns>
  )
}

function Recap({ visited }: { visited: string[] }) {
  const { state } = useTrip()
  const [message, setMessage] = useState('')
  const { trip, vehicles, expenses } = state
  // Distance is the plan, and says so: the app does not measure what was driven.
  const text = [
    trip.name, `${trip.origin} to ${trip.destination} · ${trip.distanceKm} km planned`, `Visited: ${visited.join(', ') || 'No stops yet'}`,
    `${vehicles.length} vehicle${vehicles.length === 1 ? '' : 's'} · ${formatCash(totalOf(expenses))} spent`,
  ].join('\n')
  const copy = () => navigator.clipboard.writeText(text).then(() => setMessage('Copied. Paste it wherever you want to share it.'), () => setMessage('Copying was blocked. Select the text above instead.'))
  return (
    <Card title="Trip recap">
      <p className="mb-3 text-[0.95rem] leading-relaxed break-words whitespace-pre-line">{text}</p>
      <Button className="w-full" onClick={copy}><Copy size={17} aria-hidden />Copy recap</Button>
      <p role="status" className="mt-2 text-sm text-muted">{message}</p>
    </Card>
  )
}

const MAX_BYTES = 8_000_000

/** Preview only: photos stay in memory and disappear on reload. Nothing is uploaded. */
function DemoAlbum() {
  const [photos, setPhotos] = useState<{ url: string; name: string }[]>([])
  const [problem, setProblem] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach((url) => URL.revokeObjectURL(url)), [])

  function add(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/') || file.size > MAX_BYTES) return setProblem('Choose an image under 8 MB.')
    const url = URL.createObjectURL(file)
    urls.current.push(url)
    setProblem('')
    setPhotos((all) => [{ url, name: file.name }, ...all])
  }
  return (
    <Card title="Trip album" action={<Button variant="text" onClick={() => input.current?.click()}><Camera size={18} aria-hidden />Add</Button>}>
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Add a photo" onChange={(e) => { add(e.target.files?.[0]); e.target.value = '' }} />
      <div className="grid grid-cols-2 gap-3">
        {photos.map((p) => (
          <figure key={p.url} className="overflow-hidden rounded-[18px] bg-sunken">
            {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
            <img src={p.url} alt={p.name} className="h-32 w-full object-cover" />
            <figcaption className="truncate p-2.5 text-sm">Your photo</figcaption>
          </figure>
        ))}
        {['Dagupan', 'Sison'].map((place) => (
          <figure key={place} className="overflow-hidden rounded-[18px] bg-sunken"><div className="h-32"><Scene /></div><figcaption className="flex items-center gap-1 p-2.5 text-sm"><MapPin size={15} aria-hidden />{place}</figcaption></figure>
        ))}
      </div>
      <ErrorText>{problem}</ErrorText>
      <p className="mt-3 text-[0.84rem] text-muted">Sample album. Photos you add stay on this screen and clear when you reload.</p>
    </Card>
  )
}
