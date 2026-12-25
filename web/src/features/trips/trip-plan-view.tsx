'use client'

import { Page } from '@/components/ui/card'
import { Memories } from '@/features/memories/memories'
import { cn } from '@/lib/cn'
import { Itinerary } from './itinerary'
import { Packing } from './packing'
import { Voting } from './voting'

export const SECTIONS = ['itinerary', 'packing', 'vote', 'memories'] as const
export type Section = (typeof SECTIONS)[number]
const VIEWS = { itinerary: Itinerary, packing: Packing, vote: Voting, memories: Memories }

export function TripPlanView({ section, onSection }: { section: Section; onSection: (s: Section) => void }) {
  const View = VIEWS[section]
  return (
    <Page title="Trip">
      <div role="group" aria-label="Trip sections" className="mb-4 flex gap-0.5 rounded-[14px] bg-sunken p-1">
        {SECTIONS.map((s) => (
          <button key={s} type="button" aria-pressed={s === section} onClick={() => onSection(s)} className={cn('min-h-11 min-w-0 flex-auto rounded-[11px] px-1 text-[0.82rem] font-semibold capitalize', s === section ? 'bg-surface text-brand-text shadow-sm' : 'text-muted')}>{s}</button>
        ))}
      </div>
      <View />
    </Page>
  )
}
