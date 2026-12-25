'use client'

import Image from 'next/image'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ErrorText, Field } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'
import { cn } from '@/lib/cn'

const ICONS = [
  { file: 'xpander-black.png', label: 'Black MPV' }, { file: 'montero-white.png', label: 'White SUV' }, { file: 'montero-gray.png', label: 'Gray SUV' },
  { file: 'kona-green.png', label: 'Green crossover' }, { file: 'venue.png', label: 'Compact crossover' }, { file: 'civic.png', label: 'Sedan' },
]

export function VehicleForm({ onClose }: { onClose: () => void }) {
  const { session, myVehicle } = useTrip()
  const [model, setModel] = useState(myVehicle?.model ?? '')
  const [icon, setIcon] = useState(myVehicle?.icon ?? ICONS[0]!.file)
  const { run, pending, error } = useAction()
  return (
    <Sheet title={myVehicle ? 'My vehicle' : 'Add my vehicle'} onClose={onClose}>
      <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); if (await run(() => session.convoy.saveVehicle(model.trim(), icon))) onClose() }}>
        <Field label="Model" value={model} onChange={(e) => setModel(e.target.value)} required pattern=".*\S.*" maxLength={60} placeholder="Xpander" />
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Map icon</legend>
          <div className="grid grid-cols-3 gap-2">
            {ICONS.map((o) => (
              <label key={o.file} className={cn('grid cursor-pointer place-items-center rounded-2xl border-2 p-1.5 has-focus-visible:outline-3 has-focus-visible:outline-[#6986ff]', icon === o.file ? 'border-brand bg-pale' : 'border-line')}>
                <input type="radio" name="icon" className="sr-only" checked={icon === o.file} onChange={() => setIcon(o.file)} aria-label={o.label} />
                <Image src={`/vehicles/${o.file}`} alt="" width={64} height={64} />
              </label>
            ))}
          </div>
        </fieldset>
        <ErrorText>{error?.message}</ErrorText>
        <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save vehicle'}</Button>
      </form>
    </Sheet>
  )
}
