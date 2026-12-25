import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'

const VARIANTS = {
  primary: 'px-4 bg-brand text-white',
  soft: 'px-4 bg-pale text-brand-text',
  danger: 'px-4 bg-danger text-white',
  outline: 'px-4 border border-line bg-surface text-ink',
  outlineDanger: 'px-4 border border-line bg-surface text-danger-text',
  text: 'text-brand-text',
  textDanger: 'text-danger-text',
  /** For use on the solid blue wallet banner. */
  inverse: 'px-4 bg-white text-[#254fdf]',
  /** Hold-to-talk while held. */
  transmitting: 'px-4 bg-[#008763] text-white',
} as const

interface Props extends ComponentProps<'button'> {
  variant?: keyof typeof VARIANTS
}

/** Colour comes from the variant only: competing colour classes in `className` have no reliable winner. 44px minimum height everywhere, so controls stay usable in a moving car. */
export function Button({ variant = 'primary', className, type = 'button', ...props }: Props) {
  return (
    <button
      type={type}
      className={cn('inline-flex min-h-11 items-center justify-center gap-2 rounded-[15px] text-[0.95rem] font-semibold transition-transform active:scale-[.98] disabled:opacity-50', VARIANTS[variant], className)}
      {...props}
    />
  )
}

export function IconButton({ label, className, ...props }: ComponentProps<'button'> & { label: string }) {
  return <button type="button" aria-label={label} className={cn('grid size-11 shrink-0 place-items-center rounded-full bg-surface', className)} {...props} />
}
