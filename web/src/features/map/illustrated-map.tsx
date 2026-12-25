/* eslint-disable @next/next/no-img-element -- static SVG artwork, already sized */
'use client'

import { useRef, useState, type PointerEvent } from 'react'
import type { VehicleStatus } from '@/domain/convoy'
import { useTrip } from '@/features/session/trip-context'
import { isWide, placeLabels } from './label-placement'
import { MapControls } from './map-controls'
import { useSize } from './use-size'
import { VehicleMarker } from './vehicle-marker'

/** Where each sample car sits on the artwork, relative to "You". */
const PLACES: Record<string, { x: number; y: number; heading: number }> = {
  v1: { x: 0, y: 0, heading: 53 },
  v2: { x: 54, y: -146, heading: 27 },
  v3: { x: -64, y: 142, heading: 17 },
}
const HOME = { x: 0, y: 0, zoom: 1 }
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))

/** Demo artwork from the prototype. Not a real map: positions are illustrative. */
export function IllustratedMap({ statuses }: { statuses: VehicleStatus[] }) {
  const { nameOf, open, myVehicle } = useTrip()
  const frame = useRef<HTMLDivElement>(null)
  const size = useSize(frame)
  const [camera, setCamera] = useState(HOME)
  const drag = useRef<{ x: number; y: number } | null>(null)

  const wide = isWide(size)
  const fit = Math.max(0.35, Math.min((size.height - 35) / 440, wide ? 1.65 : size.width / 372))
  const scale = fit * camera.zoom
  const zoomBy = (factor: number) => setCamera((c) => ({ ...c, zoom: Math.max(0.7, Math.min(2.6, c.zoom * factor)) }))

  const shown = statuses.flatMap((status) => {
    const place = PLACES[status.vehicle.id]
    return place && status.freshness !== 'offline' ? [{ status, place, name: nameOf(status.vehicle.driverId), isMine: status.vehicle.id === myVehicle?.id }] : []
  })
  const sides = placeLabels(shown.map(({ status, place, name, isMine }) => ({
    id: status.vehicle.id, name, isMine,
    x: size.width / 2 + (wide ? 170 : 0) + camera.x + place.x * scale,
    y: size.height / 2 + camera.y + place.y * scale,
  })), size)

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX - camera.x, y: e.clientY - camera.y }
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    const { x, y } = drag.current
    setCamera((c) => ({ ...c, x: clamp(e.clientX - x, 480), y: clamp(e.clientY - y, 340) }))
  }
  const endDrag = () => { drag.current = null }

  return (
    <>
      <div ref={frame} className="absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag} onWheel={(e) => zoomBy(e.deltaY > 0 ? 0.9 : 1.1)}>
        <div className="absolute top-1/2 size-0" style={{ left: wide ? 'calc(50% + 170px)' : '50%', transform: `translate(${camera.x}px, ${camera.y}px) scale(${scale})` }}>
          <img src="/assets/demo-map.svg" alt="" draggable={false} className="pointer-events-none absolute -top-[900px] -left-[1300px] h-[1800px] w-[2600px] max-w-none" />
          {shown.map(({ status, place, name, isMine }) => (
            <div key={status.vehicle.id} className="absolute size-0" style={{ left: place.x, top: place.y, transform: `scale(${1 / scale})` }}>
              <VehicleMarker status={status} name={name} isMine={isMine} headingDeg={place.heading} labelSide={sides[status.vehicle.id]!} onSelect={() => open({ vehicle: status.vehicle.id })} />
            </div>
          ))}
        </div>
      </div>
      <MapControls following={camera.x === 0 && camera.y === 0} onZoom={zoomBy} onRecenter={() => setCamera(HOME)} />
    </>
  )
}
