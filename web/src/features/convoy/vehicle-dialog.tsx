'use client'

import { LocateFixed } from 'lucide-react'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { ErrorText, Select } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { canManageTrip } from '@/domain/permissions'
import type { ConvoyRole, Id } from '@/domain/trip'
import { useConvoy, useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'
import { formatAge } from '@/lib/format'
import { positionLabel, roleLabel, speedLabel } from './member-row'

export function VehicleDialog({ vehicleId, onClose, onLocate }: { vehicleId: Id; onClose: () => void; onLocate: () => void }) {
  const { nameOf, clock, me, session, open, myVehicle, state } = useTrip()
  const { statuses } = useConvoy()
  const { run, pending, error } = useAction()
  const status = statuses.find((s) => s.vehicle.id === vehicleId)
  if (!status) return <Sheet title="Vehicle" onClose={onClose}><p>This vehicle has left the trip.</p></Sheet>
  const { vehicle } = status
  const mine = vehicleId === myVehicle?.id
  return (
    <Sheet title={`${nameOf(vehicle.driverId)} · ${roleLabel(status)}`} onClose={onClose}>
      <div className="grid gap-3.5">
        <div className="flex items-center gap-3">
          <Image src={`/vehicles/${vehicle.icon}`} alt="" width={56} height={56} className="rotate-[37deg]" />
          <div className="min-w-0"><b className="break-words">{vehicle.model}</b><p className="text-sm text-muted">{positionLabel(status, mine)}</p></div>
        </div>
        <dl className="grid grid-cols-3 gap-2">
          <Fact label="Speed">{speedLabel(status)} km/h</Fact>
          <Fact label="Arrival">{status.arriveAt === null ? '—' : clock(status.arriveAt)}</Fact>
          <Fact label="Updated">{status.ageMs === null ? '—' : formatAge(status.ageMs)}</Fact>
        </dl>
        {status.freshness !== 'offline' && <Button onClick={onLocate}><LocateFixed size={19} aria-hidden />View on map</Button>}
        {mine && <Button variant="soft" onClick={() => open('my-vehicle')}>Edit my vehicle</Button>}
        {canManageTrip(me) && state.trip.status !== 'ended' && (
          <Select label="Convoy role" value={vehicle.convoyRole} disabled={pending} onChange={(e) => run(() => session.convoy.setConvoyRole(vehicle.id, e.target.value as ConvoyRole))}
            options={[{ value: 'leader', label: 'Leader' }, { value: 'member', label: 'Member' }, { value: 'sweeper', label: 'Sweeper' }]} />
        )}
        <ErrorText>{error?.message}</ErrorText>
      </div>
    </Sheet>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div className="rounded-2xl border border-line p-3"><dt className="text-xs text-muted">{label}</dt><dd className="font-bold tabular-nums">{children}</dd></div>
}
