import { LocateFixed, Minus, Plus } from 'lucide-react'
import { IconButton } from '@/components/ui/button'
import { cn } from '@/lib/cn'

interface Props {
  following: boolean
  onZoom: (factor: number) => void
  onRecenter: () => void
}

export function MapControls({ following, onZoom, onRecenter }: Props) {
  return (
    <div className="absolute right-3.5 bottom-9 z-[1] grid gap-2.5 wide:right-6 wide:bottom-6">
      <div className="hidden overflow-hidden rounded-full shadow-lift wide:grid">
        <IconButton label="Zoom in" className="rounded-none" onClick={() => onZoom(1.25)}><Plus size={20} /></IconButton>
        <IconButton label="Zoom out" className="rounded-none border-t border-line" onClick={() => onZoom(0.8)}><Minus size={20} /></IconButton>
      </div>
      <IconButton label="Center convoy" aria-pressed={following} className={cn('shadow-lift', following && 'text-brand-text')} onClick={onRecenter}><LocateFixed size={22} /></IconButton>
    </div>
  )
}
