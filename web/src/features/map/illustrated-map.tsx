/* eslint-disable @next/next/no-img-element -- static SVG artwork, already sized */
'use client'

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { VehicleStatus } from '@/domain/convoy'
import { useTrip } from '@/features/session/trip-context'
import { MapControls } from './map-controls'
import { VehicleMarker } from './vehicle-marker'

/** Where each sample car sits on the artwork, relative to "You". */
const PLACES: Record<string, { x: number; y: number; heading: number }> = {
  v1: { x: 0, y: 0, heading: 53 },
  v2: { x: 54, y: -146, heading: 27 },
  v3: { x: -64, y: 142, heading: 17 },
}
const HOME = { x: 0, y: 0, zoom: 1 }
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))

/** Room a right-hand label needs beside its marker, and the corner the SOS button occupies. */
const LABEL_REACH = 130
const SOS_CORNER = { width: 100, height: 80 }

/** Demo artwork from the prototype. Not a real map: positions are illustrative. */
export function IllustratedMap({ statuses }: { statuses: VehicleStatus[] }) {
  const { nameOf, open, myVehicle } = useTrip()
  const frame = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 390, height: 460 })
  const [camera, setCamera] = useState(HOME)
  const drag = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const element = frame.current!
    const observer = new ResizeObserver(() => setSize({ width: element.clientWidth, height: element.clientHeight }))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const wide = size.width > 800
  const fit = Math.max(0.35, Math.min((size.height - 35) / 440, wide ? 1.65 : size.width / 372))
  const scale = fit * camera.zoom
  const zoomBy = (factor: number) => setCamera((c) => ({ ...c, zoom: Math.max(0.7, Math.min(2.6, c.zoom * factor)) }))

  function labelSide(place: { x: number; y: number }): 'left' | undefined {
    const x = size.width / 2 + camera.x + place.x * scale
    const y = size.height / 2 + camera.y + place.y * scale
    const edge = y < SOS_CORNER.height ? size.width - SOS_CORNER.width : size.width
    return !wide && x + LABEL_REACH > edge ? 'left' : undefined
  }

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
          {statuses.filter((s) => s.freshness !== 'offline').map((status) => {
            const place = PLACES[status.vehicle.id]
            if (!place) return null
            return (
              <div key={status.vehicle.id} className="absolute size-0" style={{ left: place.x, top: place.y, transform: `scale(${1 / scale})` }}>
                <VehicleMarker status={status} name={nameOf(status.vehicle.driverId)} isMine={status.vehicle.id === myVehicle?.id} headingDeg={place.heading} labelSide={labelSide(place)} onSelect={() => open({ vehicle: status.vehicle.id })} />
              </div>
            )
          })}
        </div>
      </div>
      <MapControls following={camera.x === 0 && camera.y === 0} onZoom={zoomBy} onRecenter={() => setCamera(HOME)} />
    </>
  )
}
