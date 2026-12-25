'use client'

import { Bell, CalendarDays, House, Map as MapIcon, Radio, Wallet, type LucideIcon } from 'lucide-react'
import { useCallback, useState, type ReactNode } from 'react'
import type { TripSession } from '@/application/trip-session'
import { Brand } from '@/components/layouts/brand'
import { cn } from '@/lib/cn'
import { formatAge, initials } from '@/lib/format'
import { unseenAlerts } from '@/features/connect/notifications-dialog'
import { ConnectView } from '@/features/connect/connect-view'
import { useOutbox } from '@/features/connect/use-outbox'
import { useSharing } from '@/features/convoy/sharing-dialog'
import { useGapAlert } from '@/features/convoy/use-gap-alert'
import { MapView } from '@/features/map/map-view'
import { HomeView } from '@/features/trips/home-view'
import { TripPlanView, SECTIONS, type Section } from '@/features/trips/trip-plan-view'
import { WalletView } from '@/features/wallet/wallet-view'
import { useWakeLock } from '@/hooks/use-wake-lock'
import { Dialogs, type DialogName } from './dialogs'
import { TripProvider, useNow, useTrip, useTripView } from './trip-context'

const TABS = [
  { id: 'home', label: 'Home', icon: House },
  { id: 'map', label: 'Map', icon: MapIcon },
  { id: 'trip', label: 'Trip', icon: CalendarDays },
  { id: 'wallet', label: 'Wallet', icon: Wallet },
  { id: 'connect', label: 'Connect', icon: Radio },
] as const satisfies { id: string; label: string; icon: LucideIcon }[]
export type Tab = (typeof TABS)[number]['id']

interface Props {
  session: TripSession
  mapboxToken?: string | null
  /** Shown in place of the trip while it loads. */
  loading?: ReactNode
  /** Returns to the trip list. Absent in the demo. */
  onExit?: () => void
}

function initialPlace(): { tab: Tab; section: Section } {
  const query = new URLSearchParams(typeof location === 'undefined' ? '' : location.search)
  return {
    tab: TABS.find((t) => t.id === query.get('view'))?.id ?? 'map',
    section: SECTIONS.find((s) => s === query.get('tab')) ?? 'itinerary',
  }
}

export function TripApp({ session, mapboxToken = null, loading = null, onExit }: Props) {
  const view = useTripView(session)
  const [dialog, setDialog] = useState<DialogName | null>(null)
  const outbox = useOutbox(session)
  if (!view.state) return loading
  return (
    <TripProvider session={session} view={view} state={view.state} open={setDialog} outbox={outbox} mapboxToken={mapboxToken}>
      <Shell dialog={dialog} setDialog={setDialog} onExit={onExit} />
    </TripProvider>
  )
}

function Shell({ dialog, setDialog, onExit }: { dialog: DialogName | null; setDialog: (d: DialogName | null) => void; onExit?: () => void }) {
  const { state, me, open, session } = useTrip()
  const [{ tab, section }, setPlace] = useState(initialPlace)
  const [triggerKm, setTriggerKm] = useState(2)
  const notice = useGapAlert(triggerKm)
  useWakeLock(useSharing().publishingHere)

  const go = useCallback((next: Tab, nextSection: Section = 'itinerary') => {
    setPlace({ tab: next, section: nextSection })
    setDialog(null)
    const query = new URLSearchParams({ view: next, ...(next === 'trip' && { tab: nextSection }) })
    window.history.replaceState(null, '', `?${query}`)
  }, [setDialog])

  const unseen = unseenAlerts(state).length
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="relative z-10 flex h-[calc(56px+env(safe-area-inset-top))] shrink-0 items-center justify-between border-b border-line bg-surface px-4 pt-[env(safe-area-inset-top)] wide:h-[72px] wide:px-7">
        <button type="button" className="min-h-11" onClick={() => go('home')} aria-label="TaraRelay home"><Brand /></button>
        <div className="flex items-center gap-2">
          <button type="button" className="relative grid size-11 place-items-center rounded-full" onClick={() => open('notifications')} aria-label={unseen ? `Notifications, ${unseen} waiting` : 'Notifications'}>
            <Bell size={22} />
            {unseen > 0 && <span className="absolute top-1.5 right-1.5 grid size-[18px] place-items-center rounded-full bg-danger text-[0.68rem] font-bold text-white">{unseen}</span>}
          </button>
          <button type="button" className="grid size-11 place-items-center" onClick={() => open('settings')} aria-label="Trip settings">
            <span className="grid size-[37px] place-items-center rounded-full bg-pale text-[0.8rem] font-bold text-brand-text">{initials(me.name)}</span>
          </button>
        </div>
      </header>

      <ConnectionBanner />
      {/* One status region for changes that happen without the person acting. */}
      <div role="status" className={cn(notice && 'bg-warn-pale px-4 py-2 text-center text-sm font-semibold text-warn')}>{notice}</div>

      <main className={cn('relative min-h-0 flex-1', tab !== 'map' && 'overflow-y-auto overscroll-none')}>
        {tab === 'home' && <HomeView go={go} />}
        {tab === 'map' && <MapView />}
        {tab === 'trip' && <TripPlanView section={section} onSection={(s) => go('trip', s)} />}
        {tab === 'wallet' && <WalletView />}
        {tab === 'connect' && <ConnectView />}
      </main>

      <nav aria-label="Main" className="z-10 flex shrink-0 border-t border-line bg-surface px-1.5 pb-[env(safe-area-inset-bottom)] wide:absolute wide:top-0 wide:left-1/2 wide:h-[71px] wide:-translate-x-1/2 wide:gap-3 wide:border-0">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => go(id)}
            className={cn('flex min-h-[58px] flex-1 flex-col items-center justify-center gap-1 text-xs font-semibold wide:flex-row wide:gap-2 wide:px-3 wide:text-[0.92rem]', tab === id ? 'text-brand-text' : 'text-muted')}
          >
            <Icon size={22} strokeWidth={tab === id ? 2.4 : 1.85} aria-hidden />
            {label}
          </button>
        ))}
      </nav>

      {dialog && <Dialogs dialog={dialog} onClose={() => setDialog(null)} gap={{ triggerKm, setTriggerKm }} onLocate={() => go('map')} onExit={session.mode === 'live' ? onExit : undefined} />}
    </div>
  )
}

function ConnectionBanner() {
  const { view } = useTrip()
  const now = useNow()
  if (view.connection === 'online') return null
  const age = view.lastSyncedAt === null ? '' : ` Last updated ${formatAge(Math.max(0, now - view.lastSyncedAt))}.`
  return <p role="status" className="bg-danger-pale px-4 py-2 text-center text-sm font-semibold text-danger-text">Offline. Reconnecting…{age}</p>
}
