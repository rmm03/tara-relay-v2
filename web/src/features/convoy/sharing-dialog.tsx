'use client'

import { useState } from 'react'
import type { PublisherStatus } from '@/application/trip-session'
import { Button } from '@/components/ui/button'
import { ErrorText, Select } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { IS_NATIVE } from '@/config/platform'
import { useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'

function sharingProblem(status: PublisherStatus | null): string | null {
  if (status?.kind !== 'problem') return null
  switch (status.problem) {
    case 'denied': return `Location permission is off, so nothing is being shared. Allow location for TaraRelay in your ${IS_NATIVE ? 'phone' : 'browser'} settings, then share again.`
    case 'unavailable': return 'Your phone cannot find its position right now. Sharing continues when it does.'
    case 'unsupported': return 'This browser cannot provide a location.'
    case 'network': return 'You are offline. Your position updates again once you reconnect.'
  }
}

export function useSharing() {
  const { state, myVehicle, session } = useTrip()
  const active = state.sharing.find((s) => s.vehicleId === myVehicle?.id) ?? null
  const status = session.getPublisherStatus()
  return { active, problem: sharingProblem(status), publishingHere: status !== null }
}

export function SharingDialog({ onClose }: { onClose: () => void }) {
  const { session, state, myVehicle, open, clock } = useTrip()
  const { active, problem, publishingHere } = useSharing()
  const [hours, setHours] = useState('12')
  const { run, pending, error } = useAction()
  const others = state.members.filter((m) => m.active && m.id !== state.meId).length

  if (!myVehicle) {
    return (
      <Sheet title="Share my location" onClose={onClose}>
        <p className="mb-3">Sharing is for drivers. Add your vehicle first, or stay on as a passenger without sharing anything.</p>
        <Button className="w-full" onClick={() => open('my-vehicle')}>Add my vehicle</Button>
      </Sheet>
    )
  }
  return (
    <Sheet title={active ? 'Sharing your location' : 'Share my location'} onClose={onClose}>
      <div className="grid gap-3.5">
        {active ? (
          <>
            <p>The other {others} {others === 1 ? 'member' : 'members'} of this trip can see your latest position until {clock(active.expiresAt)}.</p>
            {!publishingHere && <ErrorText>This device is not sending updates. Share again to continue from this device.</ErrorText>}
            {!publishingHere && <Button disabled={pending} onClick={() => run(() => session.convoy.startSharing(Number(hours)))}>Share from this device</Button>}
            <Button variant="danger" disabled={pending} onClick={async () => { if (await run(() => session.convoy.stopSharing())) onClose() }}>Stop sharing</Button>
          </>
        ) : (
          <>
            <ul className="grid list-disc gap-1.5 pl-5 text-[0.95rem]">
              <li>Only members of this trip can see it: {others} other {others === 1 ? 'person' : 'people'} now, plus anyone who joins later.</li>
              <li>Only your latest position is kept, not a history.</li>
              <li>It stops when you press stop, leave, sign out, or the trip ends.</li>
              {IS_NATIVE
                ? <li>It keeps working when your phone locks or you switch apps, which uses more battery. Your phone shows that it is on. Closing the app stops updates.</li>
                : <li>Keep this screen open. The app tries to stop your phone from locking, which uses more battery. Updates pause if it locks or you switch apps.</li>}
            </ul>
            <Select label="Stop automatically after" value={hours} onChange={(e) => setHours(e.target.value)} options={['2', '6', '12', '24'].map((h) => ({ value: h, label: `${h} hours` }))} />
            <Button disabled={pending} onClick={async () => { if (await run(() => session.convoy.startSharing(Number(hours)))) onClose() }}>{pending ? 'Starting…' : 'Share my location'}</Button>
          </>
        )}
        <ErrorText>{error?.message ?? problem}</ErrorText>
      </div>
    </Sheet>
  )
}
