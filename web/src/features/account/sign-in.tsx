'use client'

import { useState } from 'react'
import type { Account } from '@/application/account'
import { Button } from '@/components/ui/button'
import { ErrorText, Field } from '@/components/ui/fields'
import { useAction } from '@/hooks/use-action'
import { AccountPage } from './account-page'
import { pagePath } from '@/config/platform'

export function SignIn({ account, invited }: { account: Account; invited: boolean }) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const { run, pending, error } = useAction()

  if (sent) {
    return (
      <AccountPage title="Enter your code">
        <form className="grid gap-3.5" onSubmit={(e) => { e.preventDefault(); void run(() => account.verifyCode(email, code.trim())) }}>
          <p>We emailed a 6-digit code to <b className="break-all">{email}</b>.</p>
          <Field label="Code" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="\s*[0-9]{6}\s*" required />
          <ErrorText>{error && (error.code === 'INVALID_INPUT' ? 'That code is wrong or has expired.' : error.message)}</ErrorText>
          <Button type="submit" disabled={pending}>{pending ? 'Checking…' : 'Sign in'}</Button>
          <Button variant="text" onClick={() => { setSent(false); setCode('') }}>Use a different email</Button>
        </form>
      </AccountPage>
    )
  }
  return (
    <AccountPage title={invited ? 'Sign in to join the trip' : 'Travel together. Stay connected.'}>
      <form className="grid gap-3.5" onSubmit={async (e) => { e.preventDefault(); if (await run(() => account.requestCode(email.trim()))) setSent(true) }}>
        <Field label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        <ErrorText>{error?.message}</ErrorText>
        <Button type="submit" disabled={pending}>{pending ? 'Sending…' : 'Email me a code'}</Button>
        <a href={pagePath('/demo')} className="flex min-h-11 items-center justify-center font-semibold text-brand-text">Try the demo without signing in</a>
        <a href={pagePath('/privacy')} className="flex min-h-11 items-center justify-center text-sm text-muted underline">Privacy</a>
      </form>
    </AccountPage>
  )
}
