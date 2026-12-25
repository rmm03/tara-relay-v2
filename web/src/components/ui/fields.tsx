import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/cn'

const CONTROL = 'min-h-12 w-full min-w-0 rounded-xl border border-line bg-page px-3 text-base font-normal text-ink'

export function Field({ label, hint, className, ...props }: ComponentProps<'input'> & { label: string; hint?: string }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
      {label}
      <input className={cn(CONTROL, className)} {...props} />
      {hint && <span className="text-xs font-normal text-muted">{hint}</span>}
    </label>
  )
}

export function Select({ label, options, ...props }: ComponentProps<'select'> & { label: string; options: { value: string; label: string }[] }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
      {label}
      <select className={CONTROL} {...props}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null
  return <p role="alert" className="rounded-xl bg-danger-pale px-3 py-2 text-sm text-danger-text">{children}</p>
}
