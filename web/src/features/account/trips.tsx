'use client'

import { Map as MapIcon, QrCode } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Account, TripSummary } from '@/application/account'
import { toAppError, type AppError } from '@/application/errors'
import type { Push } from '@/application/push'
import { Button } from '@/components/ui/button'
import { Card, Empty, Row } from '@/components/ui/card'
import { ErrorText, Field } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { pagePath } from '@/config/platform'
import { zonedToEpoch } from '@/domain/schedule'
import type { Id } from '@/domain/trip'
import { useAction } from '@/hooks/use-action'
import { AccountPage } from './account-page'
import { PushCard } from './push-card'

const TIME_ZONE = 'Asia/Manila'
const STATUS = { planning: 'Planning', active: 'Active', ended: 'Ended' } as const

interface Props {
  account: Account
  /** Null when this app has no notification keys. */
  push: Push | null
  inviteCode: string
  onOpen: (id: Id) => void
  onSignOut: () => Promise<void>
}

export function Trips({ account, push, inviteCode, onOpen, onSignOut }: Props) {
  const [data, setData] = useState<{ name: string | null; trips: TripSummary[] } | null>(null)
  const [error, setError] = useState<AppError | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [dialog, setDialog] = useState<'create' | 'join' | 'delete' | null>(inviteCode ? 'join' : null)

  useEffect(() => {
    let current = true
    Promise.all([account.getName(), account.listTrips()]).then(
      ([name, trips]) => { if (current) { setData({ name, trips }); setError(null) } },
      (cause) => { if (current) setError(toAppError(cause)) },
    )
    return () => { current = false }
  }, [account, attempt])

  if (error) {
    return (
      <AccountPage title="Your trips could not load">
        <ErrorText>{error.message}</ErrorText>
        <Button onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
        <a href={pagePath('/saved')} className="flex min-h-11 items-center justify-center font-semibold text-brand-text">Open saved itinerary</a>
        <Button variant="text" onClick={onSignOut}>Sign out</Button>
      </AccountPage>
    )
  }
  if (!data) return <AccountPage title="Loading your trips…"><div className="h-40 animate-pulse rounded-[22px] bg-sunken" /></AccountPage>
  if (!data.name) return <NameForm account={account} onSaved={() => setAttempt((n) => n + 1)} />

  return (
    <AccountPage title={`Hi, ${data.name}`}>
      <Card title="My trips">
        {data.trips.length === 0 && <Empty>No trips yet. Create one, or join with a code from a friend.</Empty>}
        {data.trips.map((t) => <Row key={t.id} icon={MapIcon} title={t.name} detail={`${t.origin} to ${t.destination} · ${STATUS[t.status]}`} onClick={() => onOpen(t.id)} />)}
      </Card>
      <Button onClick={() => setDialog('create')}>Create trip</Button>
      <Button variant="soft" onClick={() => setDialog('join')}><QrCode size={18} aria-hidden />Join with code</Button>
      {push && <PushCard push={push} />}
      <Button variant="text" onClick={onSignOut}>Sign out</Button>
      <Button variant="textDanger" onClick={() => setDialog('delete')}>Delete my account</Button>
      <a href={pagePath('/privacy')} className="flex min-h-11 items-center justify-center text-sm text-muted underline">Privacy</a>
      {dialog === 'delete' && <DeleteAccount account={account} onClose={() => setDialog(null)} />}
      {dialog === 'create' && <CreateTrip account={account} onOpen={onOpen} onClose={() => setDialog(null)} />}
      {dialog === 'join' && <JoinTrip account={account} initialCode={inviteCode} onOpen={onOpen} onClose={() => setDialog(null)} />}
    </AccountPage>
  )
}

function NameForm({ account, onSaved }: { account: Account; onSaved: () => void }) {
  const [name, setName] = useState('')
  const { run, pending, error } = useAction()
  return (
    <AccountPage title="What should your convoy call you?">
      <form className="grid gap-3.5" onSubmit={async (e) => { e.preventDefault(); if (await run(() => account.saveName(name.trim()))) onSaved() }}>
        <Field label="Your name" value={name} onChange={(e) => setName(e.target.value)} required pattern=".*\S.*" maxLength={60} autoComplete="given-name" hint="People on your trips will see this." />
        <ErrorText>{error?.message}</ErrorText>
        <Button type="submit" disabled={pending}>Continue</Button>
      </form>
    </AccountPage>
  )
}

function CreateTrip({ account, onOpen, onClose }: { account: Account; onOpen: (id: Id) => void; onClose: () => void }) {
  const [form, setForm] = useState({ name: '', origin: '', destination: '', distanceKm: '', departAt: '' })
  const [requestId] = useState(() => crypto.randomUUID())
  const { run, pending, error } = useAction()
  const text = (key: keyof typeof form) => ({ value: form[key], onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value })) })
  return (
    <Sheet title="Create trip" onClose={onClose}>
      <form className="grid gap-3.5" onSubmit={(e) => {
        e.preventDefault()
        void run(async () => onOpen(await account.createTrip({
          name: form.name.trim(), origin: form.origin.trim(), destination: form.destination.trim(), distanceKm: Number(form.distanceKm),
          timeZone: TIME_ZONE, departAt: zonedToEpoch(form.departAt, TIME_ZONE),
        }, requestId)))
      }}>
        <Field label="Trip name" {...text('name')} required pattern=".*\S.*" maxLength={65} placeholder="Baguio Road Trip" />
        <Field label="From" {...text('origin')} required pattern=".*\S.*" maxLength={65} placeholder="Dagupan, Pangasinan" />
        <Field label="Destination" {...text('destination')} required pattern=".*\S.*" maxLength={65} placeholder="Baguio City" />
        <Field label="Distance (km)" type="number" min={0.1} max={99999} step={0.1} {...text('distanceKm')} required />
        <Field label="Departure (optional)" type="datetime-local" {...text('departAt')} hint="Philippine time" />
        <ErrorText>{error?.message}</ErrorText>
        <Button type="submit" disabled={pending}>{pending ? 'Creating…' : 'Create trip'}</Button>
      </form>
    </Sheet>
  )
}

function JoinTrip({ account, initialCode, onOpen, onClose }: { account: Account; initialCode: string; onOpen: (id: Id) => void; onClose: () => void }) {
  const [code, setCode] = useState(initialCode)
  const { run, pending, error } = useAction()
  return (
    <Sheet title="Join trip" onClose={onClose}>
      <form className="grid gap-3.5" onSubmit={(e) => { e.preventDefault(); void run(async () => onOpen(await account.joinTrip(code))) }}>
        <Field label="Trip code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={20} hint="Joining does not share your location." />
        <ErrorText>{error?.message}</ErrorText>
        <Button type="submit" disabled={pending}>{pending ? 'Joining…' : 'Join trip'}</Button>
      </form>
    </Sheet>
  )
}

/** On success the app signs out and this screen goes away by itself. */
function DeleteAccount({ account, onClose }: { account: Account; onClose: () => void }) {
  const [understood, setUnderstood] = useState(false)
  const { run, pending, error } = useAction()
  return (
    <Sheet title="Delete your account?" onClose={() => { if (!pending) onClose() }}>
      <form className="grid gap-3.5" onSubmit={(e) => { e.preventDefault(); void run(() => account.deleteAccount()) }}>
        <p><strong>Deleted for good:</strong> your sign-in, name, messages, photos, vehicles and location. Trips with nobody else on them are deleted too.</p>
        <p><strong>Kept for your group:</strong> shared expenses and payments, shown as “Deleted member”, so nobody’s balance changes. Stops, votes and lists you added also stay.</p>
        <p>Trips you own pass to an organizer, or to whoever joined first. Settle up before you go: afterwards you cannot see what you owe or are owed.</p>
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input type="checkbox" className="size-5 shrink-0" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
          I understand this cannot be undone
        </label>
        <ErrorText>{error?.message}</ErrorText>
        <Button type="submit" variant="danger" disabled={!understood || pending}>{pending ? 'Deleting…' : 'Delete my account'}</Button>
      </form>
    </Sheet>
  )
}
