'use client'

import Image from 'next/image'
import type { VehicleStatus } from '@/domain/convoy'
import { useTrip } from '@/features/session/trip-context'
import { formatAge, formatGap } from '@/lib/format'

const ROLE_LABEL = { leader: 'Leader', member: 'Member', sweeper: 'Sweeper' } as const
export const roleLabel = (status: VehicleStatus) => ROLE_LABEL[status.vehicle.convoyRole]

/** One line that never presents an old reading as current. */
export function positionLabel(status: VehicleStatus, isMine: boolean): string {
  if (status.freshness === 'offline') return 'Not sharing'
  if (status.freshness === 'stale') return `Seen ${formatAge(status.ageMs ?? 0)}`
  return isMine ? 'Your vehicle' : formatGap(status.gapM)
}

export const speedLabel = (status: VehicleStatus) => (status.speedKmh === null ? '—' : String(status.speedKmh))

export function MemberRow({ status }: { status: VehicleStatus }) {
  const { nameOf, open, myVehicle } = useTrip()
  const { vehicle } = status
  return (
    <button type="button" onClick={() => open({ vehicle: vehicle.id })} className="flex w-full items-center gap-3 py-2.5 text-left">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-sunken">
        <Image src={`/vehicles/${vehicle.icon}`} alt="" width={50} height={50} className="rotate-[37deg]" />
      </span>
      <span className="min-w-0 flex-1 break-words">
        <b className="block text-[0.98rem]">{nameOf(vehicle.driverId)}</b>
        <span className="block text-[0.8rem] text-muted">{vehicle.model} · {roleLabel(status)}</span>
      </span>
      <span className="shrink-0 text-right">
        <b className="block tabular-nums">{speedLabel(status)} km/h</b>
        <span className="block text-[0.8rem] text-muted">{positionLabel(status, vehicle.id === myVehicle?.id)}</span>
      </span>
    </button>
  )
}
