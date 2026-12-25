'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ErrorText, Field } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'
import { planRoute, type RouteProposal } from '@/infrastructure/mapbox/plan-route'
import { formatDistance, formatDuration } from '@/lib/format'

/** Proposes a route and saves it only after the organizer checks what was found. */
export function RoutePlanner({ token, from, to, onSaved }: { token: string; from: string; to: string; onSaved?: () => void }) {
  const { session } = useTrip()
  const [proposal, setProposal] = useState<RouteProposal | null>(null)
  const { run, pending, error } = useAction()
  return (
    <>
      {proposal ? (
        <>
          <p><b>{proposal.from}</b> to <b>{proposal.to}</b><br />{formatDistance(proposal.route.distanceM)} · {formatDuration(proposal.route.durationS * 1000)}</p>
          <Button disabled={pending} onClick={async () => { if (await run(() => session.convoy.saveRoute(proposal.route))) onSaved?.() }}>Use this route</Button>
          <Button variant="text" onClick={() => setProposal(null)}>Cancel</Button>
        </>
      ) : (
        <Button variant="soft" disabled={pending || !from.trim() || !to.trim()} onClick={() => run(async () => setProposal(await planRoute(token, from, to)))}>{pending ? 'Finding route…' : 'Plan route'}</Button>
      )}
      <ErrorText>{error?.code === 'INVALID_INPUT' ? 'No driving route was found. Try a more exact place, such as a town and province.' : error?.message}</ErrorText>
    </>
  )
}

/** Replaces a saved route, for example when the first search picked the wrong town. */
export function RouteDialog({ token, onClose }: { token: string; onClose: () => void }) {
  const { state: { trip, route } } = useTrip()
  const [from, setFrom] = useState(trip.origin)
  const [to, setTo] = useState(trip.destination)
  return (
    <Sheet title={route ? 'Plan route again' : 'Plan route'} onClose={onClose}>
      <div className="grid gap-3.5">
        <p className="text-sm text-muted">{route ? 'This replaces the route and arrival times for everyone. The trip’s name and stops stay the same.' : 'This shows arrival times and who is ahead or behind.'}</p>
        <Field label="From" value={from} onChange={(e) => setFrom(e.target.value)} maxLength={120} />
        <Field label="To" value={to} onChange={(e) => setTo(e.target.value)} maxLength={120} hint="Add the province if the wrong town comes up." />
        {/* A changed address needs a new search, not the old answer. */}
        <RoutePlanner key={`${from}|${to}`} token={token} from={from} to={to} onSaved={onClose} />
      </div>
    </Sheet>
  )
}
