'use client'

import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { IconButton } from './button'

/** Bottom sheet on phones, centred dialog on wide screens. The native element handles focus trapping, Escape and inertness. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      className="fixed inset-x-0 top-auto bottom-0 m-auto max-h-[92dvh] w-full max-w-[550px] overflow-y-auto overscroll-contain rounded-t-[26px] bg-surface p-0 text-ink wide:inset-0 wide:my-auto wide:max-w-[455px] wide:rounded-[26px]"
    >
      <div className="p-5 pb-[calc(24px+env(safe-area-inset-bottom))]">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={titleId} className="min-w-0 text-[1.35rem] font-bold tracking-tight break-words">{title}</h2>
          <IconButton label="Close" className="bg-sunken" onClick={onClose}><X size={20} /></IconButton>
        </div>
        {children}
      </div>
    </dialog>
  )
}
