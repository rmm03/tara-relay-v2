'use client'

import { Camera, MapPin } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, Empty } from '@/components/ui/card'
import { ErrorText, Field } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { canRemovePhoto } from '@/domain/permissions'
import type { Photo } from '@/domain/trip'
import { useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'
import { preparePhoto } from '@/infrastructure/device/prepare-photo'
import { formatDay } from '@/lib/format'
import { PhotoImage } from './photo-image'

/** Images are fetched as they are shown, so a long album does not use up mobile data. */
const PAGE = 12

export function Album() {
  const { state, session, nameOf } = useTrip()
  const [picked, setPicked] = useState<Blob | null>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  const [shown, setShown] = useState(PAGE)
  const input = useRef<HTMLInputElement>(null)
  const { run, pending, error } = useAction()
  const { photos } = state
  const open = photos.find((p) => p.id === viewing)

  return (
    <Card title="Trip album" action={<Button variant="text" disabled={pending} onClick={() => input.current?.click()}><Camera size={18} aria-hidden />{pending ? 'Preparing…' : 'Add photo'}</Button>}>
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Choose a photo" onChange={(e) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (file) void run(async () => setPicked(await preparePhoto(file)))
      }} />
      <ErrorText>{error?.message}</ErrorText>
      {photos.length === 0 && <Empty>No photos yet. Only people on this trip can see what you add.</Empty>}
      <ul className="grid grid-cols-2 gap-3">
        {photos.slice(0, shown).map((p) => (
          <li key={p.id}>
            <button type="button" className="w-full overflow-hidden rounded-[18px] bg-sunken text-left" onClick={() => setViewing(p.id)}>
              <PhotoImage photo={p} className="h-32" />
              <span className="block truncate px-2.5 pt-2 text-sm font-semibold">{p.caption || `By ${nameOf(p.authorId)}`}</span>
              <span className="flex min-h-7 items-center gap-1 px-2.5 pb-2 text-xs text-muted">{p.place ? <><MapPin size={13} aria-hidden /><span className="truncate">{p.place}</span></> : 'No place added'}</span>
            </button>
          </li>
        ))}
      </ul>
      {photos.length > shown && <Button variant="soft" className="mt-3 w-full" onClick={() => setShown((n) => n + PAGE)}>Show more</Button>}
      {session.mode === 'demo' && <p className="mt-3 text-[0.84rem] text-muted">Sample album. Photos you add stay on this screen and clear when you reload.</p>}
      {picked && <AddPhoto file={picked} onClose={() => setPicked(null)} />}
      {open && <ViewPhoto photo={open} onClose={() => setViewing(null)} />}
    </Card>
  )
}

function AddPhoto({ file, onClose }: { file: Blob; onClose: () => void }) {
  const { state, session } = useTrip()
  // One id for this photo, so retrying after a lost reply does not add it twice.
  const [id] = useState(() => crypto.randomUUID())
  const [caption, setCaption] = useState('')
  const [place, setPlace] = useState('')
  const [url, setUrl] = useState<string>()
  const { run, pending, error } = useAction()
  useEffect(() => {
    const next = URL.createObjectURL(file)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL must be revoked with this effect
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file])

  return (
    <Sheet title="Add photo" onClose={onClose}>
      <form className="grid gap-3.5" onSubmit={async (e) => { e.preventDefault(); if (await run(() => session.album.add({ id, caption: caption.trim(), place: place.trim() || null }, file))) onClose() }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
        {url && <img src={url} alt="Preview of your photo" className="max-h-64 w-full rounded-[18px] bg-sunken object-contain" />}
        <Field label="Caption (optional)" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={140} />
        <Field label="Place (optional)" value={place} onChange={(e) => setPlace(e.target.value)} maxLength={65} list="photo-places" />
        <datalist id="photo-places">{[...new Set(state.stops.map((s) => s.name))].map((name) => <option key={name} value={name} />)}</datalist>
        <p className="text-sm text-muted">{session.mode === 'demo' ? 'Demo: nothing is uploaded.' : 'Everyone on this trip can see it.'} Location and camera details stored in the photo are removed.</p>
        <ErrorText>{error?.message}</ErrorText>
        <Button type="submit" disabled={pending}>{pending ? 'Adding…' : error?.retryable ? 'Try again' : 'Add to album'}</Button>
      </form>
    </Sheet>
  )
}

function ViewPhoto({ photo, onClose }: { photo: Photo; onClose: () => void }) {
  const { state, session, me, nameOf, clock } = useTrip()
  const [confirming, setConfirming] = useState(false)
  const { run, pending, error } = useAction()
  return (
    <Sheet title={photo.caption || 'Photo'} onClose={onClose}>
      <PhotoImage photo={photo} className="max-h-[60dvh] min-h-40 rounded-[18px] object-contain" />
      <p className="my-3 text-sm text-muted">{[`Added by ${nameOf(photo.authorId)}`, photo.place, `${formatDay(photo.addedAt, state.trip.timeZone)}, ${clock(photo.addedAt)}`].filter(Boolean).join(' · ')}</p>
      <ErrorText>{error?.message}</ErrorText>
      {canRemovePhoto(me, photo) && (confirming ? (
        <div className="grid gap-2">
          <p className="text-sm">Remove this photo for everyone? This cannot be undone.</p>
          <Button variant="danger" disabled={pending} onClick={async () => { if (await run(() => session.album.remove(photo.id))) onClose() }}>{pending ? 'Removing…' : 'Remove for everyone'}</Button>
          <Button variant="text" disabled={pending} onClick={() => setConfirming(false)}>Keep it</Button>
        </div>
      ) : <Button variant="textDanger" onClick={() => setConfirming(true)}>Remove photo</Button>)}
    </Sheet>
  )
}
