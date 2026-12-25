import Image from 'next/image'
import type { VehicleStatus } from '@/domain/convoy'
import { speedLabel } from '@/features/convoy/member-row'
import { cn } from '@/lib/cn'
import { formatAge } from '@/lib/format'
import type { LabelSide } from './label-placement'

const LABEL_AT: Record<LabelSide, string> = {
  left: 'right-full top-1/2 mr-1.5 -translate-y-1/2',
  right: 'left-full top-1/2 ml-0.5 -translate-y-1/2',
  above: 'bottom-full left-1/2 -translate-x-1/2',
  below: 'top-full left-1/2 -translate-x-1/2',
}

interface Props {
  status: VehicleStatus
  name: string
  isMine: boolean
  headingDeg: number
  labelSide: LabelSide
  onSelect: () => void
}

/** Centred on its anchor. */
export function VehicleMarker({ status, name, isMine, headingDeg, labelSide, onSelect }: Props) {
  const stale = status.freshness !== 'live'
  return (
    <button type="button" onClick={onSelect} className="absolute -top-7 -left-7 size-14 wide:-top-8 wide:-left-8 wide:size-16" aria-label={`${name}, ${stale ? `${formatAge(status.ageMs ?? 0)}, last known position` : `${speedLabel(status)} km/h`}`}>
      {isMine && <span className="absolute -inset-1.5 rounded-full border-[1.5px] border-[#416cff50] bg-[#537aff28] shadow-[0_0_0_9px_#6c92ff1a]" />}
      <Image src={`/vehicles/${status.vehicle.icon}`} alt="" width={76} height={76} draggable={false} className={cn('relative size-full drop-shadow-md', stale && 'opacity-60 grayscale')} style={{ rotate: `${headingDeg}deg` }} />
      <span className={cn('absolute grid gap-0.5 rounded-xl px-2.5 py-1.5 text-left text-[0.78rem] leading-tight font-semibold whitespace-nowrap shadow-md', LABEL_AT[labelSide], isMine ? 'bg-brand text-white' : 'bg-surface text-ink')}>
        <span className="max-w-24 truncate">{name}</span>{' '}
        {stale ? <span className="font-normal">{formatAge(status.ageMs ?? 0)}</span> : <span><b className="text-[0.95rem] tabular-nums">{speedLabel(status)}</b> km/h</span>}
      </span>
    </button>
  )
}
