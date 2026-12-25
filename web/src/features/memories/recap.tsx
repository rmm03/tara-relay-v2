'use client'

import { Copy, Share2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ErrorText } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import type { Id, Stop } from '@/domain/trip'
import { useTrip } from '@/features/session/trip-context'
import { PhotoImage } from './photo-image'
import { recapText } from './recap-text'

export function Recap({ visited }: { visited: Stop[] }) {
  const { state } = useTrip()
  const [open, setOpen] = useState(false)
  const { trip, vehicles, photos } = state
  const totals = [
    ['Planned distance', `${trip.distanceKm} km`], ['Stops visited', visited.length], ['Vehicles', vehicles.length], ['Photos', photos.length],
  ] as const
  return (
    <Card title="Trip recap">
      <dl className="mb-3">{totals.map(([label, value]) => <div key={label} className="flex justify-between py-1.5"><dt className="text-sm text-muted">{label}</dt><dd className="font-bold">{value}</dd></div>)}</dl>
      <Button className="w-full" onClick={() => setOpen(true)}>Create recap</Button>
      {open && <RecapDialog visited={visited} onClose={() => setOpen(false)} />}
    </Card>
  )
}

/** Nothing beyond the trip's name and plan is included until the person picks it. */
function RecapDialog({ visited, onClose }: { visited: Stop[]; onClose: () => void }) {
  const { state, session, nameOf } = useTrip()
  const [picked, setPicked] = useState<ReadonlySet<Id>>(new Set())
  const [spending, setSpending] = useState(false)
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')
  const canShare = typeof navigator.share === 'function'
  const canShareFiles = canShare && navigator.canShare?.({ files: [new File([''], 'photo.jpg', { type: 'image/jpeg' })] })
  // Other people's photos were shared with the trip, not with the world.
  const mine = state.photos.filter((p) => p.authorId === state.meId)
  const photos = mine.filter((p) => picked.has(p.id))
  const text = recapText(state, visited.filter((s) => picked.has(s.id)), spending)
  const toggle = (id: Id) => { setMessage(''); setPicked((old) => { const next = new Set(old); if (!next.delete(id)) next.add(id); return next }) }

  async function share() {
    setProblem('')
    try {
      const files = (await Promise.all(photos.map((p) => session.album.load(p.id)))).flatMap((blob, i) => (blob ? [new File([blob], `photo-${i + 1}.jpg`, { type: 'image/jpeg' })] : []))
      if (files.length < photos.length) return setProblem('A chosen photo is no longer available. Unselect it and try again.')
      await navigator.share({ title: state.trip.name, text, ...(files.length > 0 && { files }) })
    } catch (error) {
      // Closing the phone's share menu is not a failure.
      if (!(error instanceof DOMException && error.name === 'AbortError')) setProblem('Sharing did not work. You can copy the text instead.')
    }
  }
  const copy = () => navigator.clipboard.writeText(text).then(() => setMessage('Copied. Paste it wherever you want to share it.'), () => setProblem('Copying was blocked. Select the text above instead.'))

  return (
    <Sheet title="Create recap" onClose={onClose}>
      <div className="grid gap-4">
        <p className="text-sm text-muted">Choose what to include. Nothing is shared until you send it.</p>
        {visited.length > 0 && <Group title="Stops">{visited.map((s) => <Check key={s.id} label={s.name} checked={picked.has(s.id)} onChange={() => toggle(s.id)} />)}</Group>}
        <Group title="Money"><Check label="Total spent" checked={spending} onChange={() => { setMessage(''); setSpending((v) => !v) }} /></Group>
        {canShareFiles && mine.length > 0 && (
          <Group title="Your photos">
            <div className="grid grid-cols-3 gap-2">
              {mine.map((p, i) => (
                <label key={p.id} className="relative block overflow-hidden rounded-xl">
                  <input type="checkbox" className="absolute top-2 left-2 z-[1] size-6 accent-brand" checked={picked.has(p.id)} onChange={() => toggle(p.id)} aria-label={`Include ${p.caption || `photo ${i + 1} by ${nameOf(p.authorId)}`}`} />
                  <PhotoImage photo={p} className="h-24" />
                </label>
              ))}
            </div>
          </Group>
        )}
        {!canShareFiles && mine.length > 0 && <p className="text-sm text-muted">This browser can only share text. Open TaraRelay on your phone to include photos.</p>}
        <section aria-label="Recap preview" className="rounded-[18px] bg-sunken p-4">
          <p className="text-[0.95rem] leading-relaxed break-words whitespace-pre-line">{text}</p>
          {photos.length > 0 && <p className="mt-2 text-sm text-muted">With {photos.length} photo{photos.length === 1 ? '' : 's'}</p>}
        </section>
        <ErrorText>{problem}</ErrorText>
        <div className="grid gap-2">
          {canShare && <Button onClick={share}><Share2 size={17} aria-hidden />Share…</Button>}
          <Button variant={canShare ? 'soft' : 'primary'} onClick={copy}><Copy size={17} aria-hidden />Copy text</Button>
        </div>
        <p role="status" className="text-sm text-muted">{message}</p>
      </div>
    </Sheet>
  )
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => <fieldset><legend className="text-sm font-semibold">{title}</legend>{children}</fieldset>

const Check = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) => (
  <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-brand" checked={checked} onChange={onChange} /><span className="min-w-0 break-words">{label}</span></label>
)
