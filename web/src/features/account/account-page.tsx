import type { ReactNode } from 'react'
import { Brand } from '@/components/layouts/brand'

export function AccountPage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 px-5 py-8">
      <Brand />
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {children}
    </main>
  )
}
