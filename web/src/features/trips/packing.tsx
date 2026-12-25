'use client'

import { Check, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button, IconButton } from '@/components/ui/button'
import { Card, Columns, Empty, Progress } from '@/components/ui/card'
import { ErrorText, Field, Select } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { PACKING_CATEGORIES, type PackingCategory, type PackingItem } from '@/domain/trip'
import { useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'
import { cn } from '@/lib/cn'

export function Packing() {
  const { state, session, nameOf } = useTrip()
  const [editing, setEditing] = useState<PackingItem | 'new' | null>(null)
  const { run, pending, error } = useAction()
  const items = state.packing
  const packed = items.filter((i) => i.packed).length
  const ended = state.trip.status === 'ended'
  return (
    <Columns>
      <Card title="Checklist" action={!ended && <Button variant="text" onClick={() => setEditing('new')}><Plus size={17} aria-hidden />Add item</Button>}>
        {items.length === 0 && <Empty>Nothing to pack yet.</Empty>}
        {items.map((item) => (
          <div key={item.id} className="flex items-center gap-2 border-line not-first:border-t">
            <label className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2">
              <input type="checkbox" className="peer sr-only" checked={item.packed} disabled={pending || ended} onChange={() => run(() => session.plan.savePackingItem({ ...item, packed: !item.packed }, crypto.randomUUID()))} />
              <span className={cn('grid size-[26px] shrink-0 place-items-center rounded-[9px] border peer-focus-visible:outline-3 peer-focus-visible:outline-[#6986ff]', item.packed ? 'border-transparent bg-brand text-white' : 'border-muted')}>{item.packed && <Check size={17} aria-hidden />}</span>
              <span className="min-w-0 break-words">
                <span className={cn('font-semibold', item.packed && 'text-muted line-through')}>{item.name}</span>
                <span className="block text-[0.84rem] text-muted">{item.category} · {item.assigneeId ? nameOf(item.assigneeId) : 'Unassigned'}</span>
              </span>
            </label>
            {!ended && <IconButton label={`Edit ${item.name}`} onClick={() => setEditing(item)}><Pencil size={16} /></IconButton>}
          </div>
        ))}
        <ErrorText>{error?.message}</ErrorText>
      </Card>
      <Card title="Packing progress">
        <p className="mb-2 text-sm text-muted">{packed} of {items.length} items packed</p>
        <Progress value={packed} max={items.length} label="Items packed" />
      </Card>
      {editing && <ItemForm item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Columns>
  )
}

function ItemForm({ item, onClose }: { item: PackingItem | null; onClose: () => void }) {
  const { state, session, nameOf } = useTrip()
  const [draft, setDraft] = useState<PackingItem>(() => item ?? { id: crypto.randomUUID(), name: '', category: 'Personal', assigneeId: state.meId, packed: false, revision: 0 })
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const { run, pending, error } = useAction()
  const edit = (change: Partial<PackingItem>) => { setDraft((d) => ({ ...d, ...change })); setRequestId(crypto.randomUUID()) }
  const latest = state.packing.find((p) => p.id === draft.id)
  return (
    <Sheet title={item ? 'Edit item' : 'Add item'} onClose={onClose}>
      <form className="grid gap-3.5" onSubmit={async (e) => { e.preventDefault(); if (await run(() => session.plan.savePackingItem({ ...draft, name: draft.name.trim() }, requestId))) onClose() }}>
        <Field label="Item" value={draft.name} onChange={(e) => edit({ name: e.target.value })} required pattern=".*\S.*" maxLength={65} />
        <Select label="Category" value={draft.category} onChange={(e) => edit({ category: e.target.value as PackingCategory })} options={PACKING_CATEGORIES.map((c) => ({ value: c, label: c }))} />
        <Select label="Assigned to" value={draft.assigneeId ?? ''} onChange={(e) => edit({ assigneeId: e.target.value || null })}
          options={[{ value: '', label: 'No one' }, ...state.members.filter((m) => m.active || m.id === draft.assigneeId).map((m) => ({ value: m.id, label: nameOf(m.id) }))]} />
        <ErrorText>{error?.message}</ErrorText>
        {error?.code === 'CONFLICT' && latest && <Button variant="soft" onClick={() => edit(latest)}>Load latest version</Button>}
        <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save item'}</Button>
        {item && <Button variant="textDanger" disabled={pending} onClick={async () => { if (await run(() => session.plan.removePackingItem(item.id))) onClose() }}>Remove item</Button>}
      </form>
    </Sheet>
  )
}
