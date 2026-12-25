import { ChevronRight, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

const TONES = {
  blue: 'bg-pale text-brand-text',
  green: 'bg-good-pale text-good',
  orange: 'bg-warn-pale text-warn',
  red: 'bg-danger-pale text-danger-text',
} as const
export type Tone = keyof typeof TONES

export function Card({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('min-w-0 rounded-[22px] border border-line bg-surface p-4 wide:p-5', className)}>
      {title && (
        <div className="mb-1 flex min-h-11 items-center justify-between gap-3">
          <h2 className="text-[1.08rem] font-bold tracking-tight">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function IconTile({ icon: Icon, tone = 'blue' }: { icon: LucideIcon; tone?: Tone }) {
  return <span className={cn('grid size-[42px] shrink-0 place-items-center rounded-[14px]', TONES[tone])}><Icon size={21} aria-hidden /></span>
}

interface RowProps {
  icon: LucideIcon
  tone?: Tone
  title: string
  detail?: ReactNode
  end?: ReactNode
  onClick?: () => void
}

/** List row. Becomes a button only when it does something. */
export function Row({ icon, tone, title, detail, end, onClick }: RowProps) {
  const body = (
    <>
      <IconTile icon={icon} tone={tone} />
      <span className="min-w-0 flex-1 break-words">
        <span className="block text-[0.97rem] font-semibold">{title}</span>
        {detail && <span className="block text-[0.84rem] text-muted">{detail}</span>}
      </span>
      {end ?? (onClick && <ChevronRight size={17} className="shrink-0 text-muted" aria-hidden />)}
    </>
  )
  const style = 'flex w-full items-center gap-3 border-line py-3 text-left not-first:border-t'
  return onClick ? <button type="button" className={style} onClick={onClick}>{body}</button> : <div className={style}>{body}</div>
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="py-3 text-sm text-muted">{children}</p>

export function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} className="h-[7px] overflow-hidden rounded-md bg-pale">
      <div className="h-full rounded-md bg-brand" style={{ width: `${max > 0 ? (100 * value) / max : 0}%` }} />
    </div>
  )
}

export function Page({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[900px] px-4 pt-5 pb-9 wide:px-6 wide:pt-8">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="min-w-0 text-[1.75rem] leading-tight font-bold tracking-tight break-words">{title}</h1>
        {action}
      </div>
      {children}
    </div>
  )
}

export const Columns = ({ children }: { children: ReactNode }) => <div className="grid items-start gap-3.5 wide:grid-cols-2 wide:gap-[18px]">{children}</div>
export const Stack = ({ children }: { children: ReactNode }) => <div className="grid min-w-0 gap-3.5">{children}</div>
