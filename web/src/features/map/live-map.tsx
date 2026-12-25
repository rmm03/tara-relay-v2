'use client'

import 'mapbox-gl/dist/mapbox-gl.css'
import mapboxgl from 'mapbox-gl'
import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { ErrorText } from '@/components/ui/fields'
import type { VehicleStatus } from '@/domain/convoy'
import { canManageTrip } from '@/domain/permissions'
import { useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'
import { planRoute, type RouteProposal } from '@/infrastructure/mapbox/plan-route'
import { formatDistance, formatDuration } from '@/lib/format'
import { MapControls } from './map-controls'
import { VehicleMarker } from './vehicle-marker'

const MANILA: [number, number] = [120.98, 14.6]
/** Below walking pace a compass heading is noise, so the icon holds still. */
const MIN_HEADING_SPEED_MPS = 1.5

export function LiveMap({ statuses, token }: { statuses: VehicleStatus[]; token: string }) {
  const { state, nameOf, open, myVehicle } = useTrip()
  const frame = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<mapboxgl.Map | null>(null)
  const [failed, setFailed] = useState(false)
  const [following, setFollowing] = useState(true)

  useEffect(() => {
    const instance = new mapboxgl.Map({ accessToken: token, container: frame.current!, style: 'mapbox://styles/mapbox/streets-v12', center: MANILA, zoom: 8 })
    instance.on('load', () => setMap(instance))
    instance.on('error', () => setFailed(true))
    instance.on('dragstart', () => setFollowing(false))
    return () => instance.remove()
  }, [token])

  const path = state.route?.path
  useEffect(() => {
    if (!map || !path) return
    map.addSource('route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: path.map((p) => [p.lng, p.lat]) } } })
    map.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#4775ff', 'line-width': 6 } })
    return () => {
      // The map may already be gone when both effects unmount together.
      if (!map.getStyle()) return
      map.removeLayer('route')
      map.removeSource('route')
    }
  }, [map, path])

  const visible = statuses.filter((s) => s.freshness !== 'offline' && s.fix?.location)
  const spots = visible.map((s) => `${s.fix!.location!.lng},${s.fix!.location!.lat}`).join(';')
  const targets = spots || (path ? [path[0]!, path.at(-1)!].map((p) => `${p.lng},${p.lat}`).join(';') : '')
  useEffect(() => {
    if (!map || !following || !targets) return
    const bounds = new mapboxgl.LngLatBounds()
    for (const pair of targets.split(';')) bounds.extend(pair.split(',').map(Number) as [number, number])
    const left = window.innerWidth > 800 ? 440 : 90
    map.fitBounds(bounds, { padding: { top: 80, bottom: 80, left, right: 90 }, maxZoom: 15, duration: 600 })
  }, [map, following, targets])

  return (
    <>
      <div ref={frame} className="absolute inset-0" aria-label="Convoy map" />
      {map && visible.map((status) => (
        <Anchor key={status.vehicle.id} map={map} lng={status.fix!.location!.lng} lat={status.fix!.location!.lat}>
          <LiveVehicle status={status} name={nameOf(status.vehicle.driverId)} isMine={status.vehicle.id === myVehicle?.id} onSelect={() => open({ vehicle: status.vehicle.id })} />
        </Anchor>
      ))}
      {failed && !map && <p role="alert" className="absolute inset-x-4 top-16 rounded-xl bg-surface p-3 text-center text-sm shadow-lift">The map could not load. Speeds and data age still update in the convoy list.</p>}
      {!state.route && <RoutePrompt token={token} />}
      <MapControls following={following} onZoom={(factor) => map?.zoomTo(map.getZoom() + Math.log2(factor))} onRecenter={() => setFollowing(true)} />
    </>
  )
}

/** Keeps the last reliable heading, so a stopped car does not spin. */
function LiveVehicle(props: Omit<ComponentProps<typeof VehicleMarker>, 'headingDeg'>) {
  const [heading, setHeading] = useState(0)
  const { headingDeg, speedMps } = props.status.fix!
  const reliable = headingDeg !== null && (speedMps ?? 0) >= MIN_HEADING_SPEED_MPS
  if (reliable && headingDeg !== heading) setHeading(headingDeg)
  return <VehicleMarker {...props} headingDeg={heading} />
}

function Anchor({ map, lng, lat, children }: { map: mapboxgl.Map; lng: number; lat: number; children: ReactNode }) {
  const element = useMemo(() => Object.assign(document.createElement('div'), { className: 'size-0' }), [])
  const marker = useRef<mapboxgl.Marker | null>(null)
  useEffect(() => {
    marker.current ??= new mapboxgl.Marker({ element })
    marker.current.setLngLat([lng, lat]).addTo(map)
  }, [map, element, lng, lat])
  useEffect(() => () => { marker.current?.remove(); marker.current = null }, [])
  return createPortal(children, element)
}

function RoutePrompt({ token }: { token: string }) {
  const { state, me, session } = useTrip()
  const [proposal, setProposal] = useState<RouteProposal | null>(null)
  const { run, pending, error } = useAction()
  if (!canManageTrip(me) || state.trip.status === 'ended') return null
  return (
    <div className="absolute inset-x-4 top-16 z-[1] grid gap-2 rounded-2xl bg-surface p-3 text-sm shadow-lift wide:right-6 wide:left-auto wide:w-80">
      {proposal ? (
        <>
          <p><b>{proposal.from}</b> to <b>{proposal.to}</b><br />{formatDistance(proposal.route.distanceM)} · {formatDuration(proposal.route.durationS * 1000)}</p>
          <Button disabled={pending} onClick={() => run(() => session.convoy.saveRoute(proposal.route))}>Use this route</Button>
          <Button variant="text" onClick={() => setProposal(null)}>Cancel</Button>
        </>
      ) : (
        <>
          <p>Plan the route to show arrival times and who is ahead or behind.</p>
          <Button variant="soft" disabled={pending} onClick={() => run(async () => setProposal(await planRoute(token, state.trip.origin, state.trip.destination)))}>{pending ? 'Finding route…' : 'Plan route'}</Button>
        </>
      )}
      <ErrorText>{error?.message}</ErrorText>
    </div>
  )
}
