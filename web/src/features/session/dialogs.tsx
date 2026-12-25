'use client'

import type { Id } from '@/domain/trip'
import { TakumiDialog } from '@/features/assistant/takumi-dialog'
import { AlertsDialog } from '@/features/connect/alerts-dialog'
import { NotificationsDialog } from '@/features/connect/notifications-dialog'
import { InviteDialog } from '@/features/convoy/invite-dialog'
import { SettingsDialog } from '@/features/convoy/settings-dialog'
import { SharingDialog } from '@/features/convoy/sharing-dialog'
import { VehicleDialog } from '@/features/convoy/vehicle-dialog'
import { VehicleForm } from '@/features/convoy/vehicle-form'
import { RouteDialog } from '@/features/map/route-planner'
import { NearbySheet } from '@/features/places/nearby-sheet'
import { usePlaces } from '@/features/places/use-places'
import { SafetyDialog } from '@/features/safety/safety-dialog'
import { SosDialog } from '@/features/safety/sos-dialog'
import { useTrip } from './trip-context'

export type DialogName =
  | 'alerts' | 'invite' | 'my-vehicle' | 'nearby-help' | 'notifications' | 'route' | 'safety' | 'settings' | 'sharing' | 'sos' | 'takumi'
  | { vehicle: Id }

export interface GapSetting {
  triggerKm: number
  setTriggerKm: (km: number) => void
}

interface Props {
  dialog: DialogName
  onClose: () => void
  gap: GapSetting
  onLocate: () => void
  onExit?: () => void
}

/** Dialogs reachable from more than one tab. */
export function Dialogs({ dialog, onClose, gap, onLocate, onExit }: Props) {
  const { mapboxToken } = useTrip()
  const places = usePlaces()
  if (typeof dialog === 'object') return <VehicleDialog vehicleId={dialog.vehicle} onClose={onClose} onLocate={onLocate} />
  switch (dialog) {
    case 'alerts': return <AlertsDialog onClose={onClose} />
    case 'invite': return <InviteDialog onClose={onClose} />
    case 'my-vehicle': return <VehicleForm onClose={onClose} />
    case 'nearby-help': return places && <NearbySheet finder={places} purpose="help" onClose={onClose} />
    case 'notifications': return <NotificationsDialog onClose={onClose} />
    case 'route': return mapboxToken && <RouteDialog token={mapboxToken} onClose={onClose} />
    case 'safety': return <SafetyDialog onClose={onClose} />
    case 'settings': return <SettingsDialog onClose={onClose} gap={gap} onExit={onExit} />
    case 'sharing': return <SharingDialog onClose={onClose} />
    case 'sos': return <SosDialog onClose={onClose} />
    case 'takumi': return <TakumiDialog onClose={onClose} />
  }
}
