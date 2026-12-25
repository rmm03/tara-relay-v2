'use client'

import { ArrowLeft, Car, MapPin, RadioTower, RotateCcw, Route, ShieldCheck, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Row } from '@/components/ui/card'
import { ErrorText } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { canLeave, canManageTrip } from '@/domain/permissions'
import type { Simulation } from '@/application/trip-session'
import type { Member } from '@/domain/trip'
import type { GapSetting } from '@/features/session/dialogs'
import { useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'
import { useSharing } from './sharing-dialog'

const GAP_CHOICES = [1, 2, 5]
type Confirm = { title: string; text: string; label: string; action: () => Promise<void> }

export function SettingsDialog({ onClose, gap, onExit }: { onClose: () => void; gap: GapSetting; onExit?: () => void }) {
  const { session, state, me, open, view, myVehicle, mapboxToken } = useTrip()
  const { active } = useSharing()
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const { run, pending, error } = useAction()
  const { convoy } = session
  const ended = state.trip.status === 'ended'

  if (confirm) {
    return (
      <Sheet title={confirm.title} onClose={onClose}>
        <div className="grid gap-3">
          <p>{confirm.text}</p>
          <ErrorText>{error?.message}</ErrorText>
          <Button variant="danger" disabled={pending} onClick={async () => { if (await run(confirm.action)) onClose() }}>{confirm.label}</Button>
          <Button variant="soft" onClick={() => setConfirm(null)}>Cancel</Button>
        </div>
      </Sheet>
    )
  }
  const others = state.members.filter((m) => m.active && m.id !== me.id)
  return (
    <Sheet title="Trip settings" onClose={onClose}>
      <Row icon={Car} title={myVehicle ? myVehicle.model : 'Add my vehicle'} detail={myVehicle ? 'My vehicle' : 'Needed only if you are driving'} onClick={() => open('my-vehicle')} />
      {!ended && <Row icon={MapPin} title="Location sharing" detail={active ? 'On. Tap to stop.' : 'Off'} onClick={() => open('sharing')} />}
      <Row icon={RadioTower} title="Gap alert" detail="When a car falls this far behind you" end={
        <select aria-label="Gap alert distance" value={gap.triggerKm} onChange={(e) => gap.setTriggerKm(Number(e.target.value))} className="min-h-11 rounded-xl border border-line bg-page px-2">
          {GAP_CHOICES.map((km) => <option key={km} value={km}>{km} km</option>)}
        </select>
      } />
      {mapboxToken && canManageTrip(me) && !ended && <Row icon={Route} title={state.route ? 'Plan route again' : 'Plan route'} detail="Used for arrival times and gaps" onClick={() => open('route')} />}
      <Row icon={ShieldCheck} title="Safety center" onClick={() => open('safety')} />

      {session.simulation && <DemoControls simulation={session.simulation} offline={view.connection === 'offline'} />}

      {session.mode === 'live' && (
        <>
          {canManageTrip(me) && !ended && others.length > 0 && (
            <section className="mt-3 border-t border-line pt-3">
              <h3 className="font-bold">Members</h3>
              {others.map((m) => <MemberControls key={m.id} member={m} me={me} ask={setConfirm} />)}
            </section>
          )}
          <div className="mt-4 grid gap-2.5">
            {onExit && <Button variant="soft" onClick={onExit}><ArrowLeft size={18} aria-hidden />My trips</Button>}
            {canLeave(me) && !ended && <Button variant="outlineDanger" onClick={() => setConfirm({ title: 'Leave trip', text: 'You will lose access to this trip and stop sharing your location. Your past expenses stay with the group.', label: 'Leave trip', action: convoy.leave })}>Leave trip</Button>}
            {me.role === 'owner' && !ended && <Button variant="outlineDanger" onClick={() => setConfirm({ title: 'End trip', text: 'Everyone stops sharing location and invites stop working. The plan, chat and wallet stay readable. This cannot be undone.', label: 'End trip', action: convoy.endTrip })}>End trip</Button>}
          </div>
        </>
      )}
    </Sheet>
  )
}

function MemberControls({ member, me, ask }: { member: Member; me: Member; ask: (confirm: Confirm) => void }) {
  const { session: { convoy } } = useTrip()
  const { run, pending, error } = useAction()
  const canRemove = member.role === 'member' || (member.role === 'organizer' && me.role === 'owner')
  return (
    <div className="border-line py-2 not-first:border-t">
      <div className="flex items-center justify-between gap-2"><b className="min-w-0 break-words">{member.name}</b><span className="text-sm text-muted capitalize">{member.role}</span></div>
      <div className="flex flex-wrap gap-x-4">
        {me.role === 'owner' && <Button variant="text" disabled={pending} onClick={() => run(() => convoy.setMemberRole(member.id, member.role === 'organizer' ? 'member' : 'organizer'))}>{member.role === 'organizer' ? 'Remove as organizer' : 'Make organizer'}</Button>}
        {me.role === 'owner' && <Button variant="text" onClick={() => ask({ title: 'Hand over trip', text: `${member.name} becomes the owner and you become an organizer. Only they can hand it back.`, label: 'Hand over', action: () => convoy.setMemberRole(member.id, 'owner') })}>Hand over trip</Button>}
        {canRemove && <Button variant="textDanger" onClick={() => ask({ title: `Remove ${member.name}`, text: 'They lose access immediately and their location disappears. The current invite code also stops working.', label: 'Remove', action: () => convoy.removeMember(member.id) })}>Remove</Button>}
      </div>
      <ErrorText>{error?.message}</ErrorText>
    </div>
  )
}

function DemoControls({ simulation, offline }: { simulation: Simulation; offline: boolean }) {
  return (
    <section className="mt-2 border-t border-line pt-2">
      <Row icon={WifiOff} title="Simulate offline" detail="See how the app behaves without signal" end={<Button variant="soft" aria-pressed={offline} onClick={() => simulation.setOffline(!offline)}>{offline ? 'Reconnect' : 'Go offline'}</Button>} />
      <Row icon={RotateCcw} title="Reset demo" detail="Restore the original sample trip" onClick={() => simulation.reset()} />
      <p className="pt-2 text-[0.84rem] text-muted">This is a demo. The map, locations and crew are simulated, and changes stay in this browser.</p>
    </section>
  )
}
