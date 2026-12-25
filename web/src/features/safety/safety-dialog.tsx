'use client'

import { Download, Hospital, MapPin, Siren } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Row } from '@/components/ui/card'
import { ErrorText } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { useSharing } from '@/features/convoy/sharing-dialog'
import { useTrip } from '@/features/session/trip-context'
import { useSaveOffline } from '@/features/trips/use-save-offline'
import { EmergencyCall } from './sos-dialog'

export function SafetyDialog({ onClose }: { onClose: () => void }) {
  const { open, session } = useTrip()
  const { active } = useSharing()
  const offline = useSaveOffline()
  return (
    <Sheet title="Safety center" onClose={onClose}>
      <div className="grid gap-3">
        <p className="text-sm text-muted">{session.mode === 'demo' ? 'This is a demo. SOS only adds a message to the chat on this device.' : 'SOS alerts the people on this trip. It does not contact emergency services.'}</p>
        <Button variant="danger" onClick={() => open('sos')}><Siren size={20} aria-hidden />{session.mode === 'demo' ? 'Preview SOS' : 'SOS'}</Button>
        <EmergencyCall />
        <div>
          <Row icon={MapPin} title="Trip location" detail={active ? 'Sharing with this trip' : 'Not sharing'} onClick={() => open('sharing')} />
          <Row icon={Download} title="Save itinerary offline" detail={offline.label} onClick={offline.save} />
          <Row icon={Hospital} title="Nearby help" detail="Not available yet. It needs a verified places service." />
        </div>
        <ErrorText>{offline.error?.message}</ErrorText>
      </div>
    </Sheet>
  )
}
