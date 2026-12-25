'use client'

import { useEffect, useState } from 'react'
import type { Photo } from '@/domain/trip'
import { useTrip } from '@/features/session/trip-context'
import { Scene } from '@/features/trips/scene'
import { cn } from '@/lib/cn'

/** Loads through the session, so the image is fetched with this member's own access. */
export function PhotoImage({ photo, className }: { photo: Photo; className?: string }) {
  const { session, nameOf } = useTrip()
  const [url, setUrl] = useState<string | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'failed'>('loading')
  useEffect(() => {
    let objectUrl: string | null = null
    let current = true
    session.album.load(photo.id).then((file) => {
      if (!current) return
      if (!file) return setState('missing')
      objectUrl = URL.createObjectURL(file)
      setUrl(objectUrl)
      setState('ready')
    }, () => { if (current) setState('failed') })
    return () => {
      current = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [session, photo.id])

  const label = photo.caption || `Photo by ${nameOf(photo.authorId)}`
  // eslint-disable-next-line @next/next/no-img-element -- private object URL, already sized
  if (state === 'ready' && url) return <img src={url} alt={label} className={cn('w-full object-cover', className)} />
  if (state === 'missing' && session.mode === 'demo') return <div role="img" aria-label={`${label} (sample artwork)`} className={className}><Scene /></div>
  return (
    <div className={cn('grid w-full place-items-center bg-sunken p-2 text-center text-xs text-muted', state === 'loading' && 'animate-pulse', className)}>
      {state === 'loading' ? <span className="sr-only">Loading photo</span> : state === 'missing' ? 'This photo was removed.' : 'Could not load. Check your connection.'}
    </div>
  )
}
