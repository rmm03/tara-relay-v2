'use client'

import { Bot, Check, Send, ShieldAlert, UserRoundPlus, Zap } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Card, Columns, Empty, Page, Row, Stack } from '@/components/ui/card'
import { ErrorText } from '@/components/ui/fields'
import type { Message } from '@/domain/trip'
import { useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'
import { cn } from '@/lib/cn'
import { ALERTS } from './alert-kinds'
import { TalkButton } from './talk-button'
import { useRadio } from './use-radio'

export function ConnectView() {
  const { open, session, state } = useTrip()
  const demo = session.mode === 'demo'
  return (
    <Page title="Connect" action={<Button variant="outlineDanger" onClick={() => open('safety')}><ShieldAlert size={18} aria-hidden />Safety</Button>}>
      <Columns>
        <Stack>
          <Card title="Convoy radio">
            <RadioStatus demo={demo} />
            {state.trip.status !== 'ended' && (
              <div className="mb-1 flex gap-3">
                <TalkButton className="flex-1" />
                <Button variant="soft" onClick={() => open('alerts')}><Zap size={19} aria-hidden />Alerts</Button>
              </div>
            )}
          </Card>
          <Card>
            <Row icon={Bot} title="Ask Takumi" detail="Answers from your trip data" onClick={() => open('takumi')} />
            <Row icon={UserRoundPlus} title="Invite members" detail="Trip code and QR" onClick={() => open('invite')} />
          </Card>
        </Stack>
        <Chat />
      </Columns>
    </Page>
  )
}

function RadioStatus({ demo }: { demo: boolean }) {
  const { nameOf } = useTrip()
  const { radio, view } = useRadio()
  const text = demo ? 'Demo channel. No audio is recorded or sent.'
    : !radio ? 'Voice is not set up for this app yet. Use alerts or chat.'
      : view.status === 'off' ? 'Talk with everyone on this trip who has joined. Nothing is recorded. Your microphone is on only while you hold the button.'
        : view.talkers.length > 0 ? `${view.talkers.map(nameOf).join(', ')} talking`
          : view.status === 'on' ? 'You are on the radio. Keep the app open to hear others.' : 'Connecting to the radio…'
  return (
    <div className="mb-3">
      <p role="status" className="text-sm text-muted">{text}</p>
      <ErrorText>{view.error?.message}</ErrorText>
      {radio && view.status !== 'off' && <Button variant="text" onClick={() => radio.leave()}>Leave radio</Button>}
    </div>
  )
}

function Chat() {
  const { state, outbox, session } = useTrip()
  const [text, setText] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const pending = outbox.entries.filter((e) => !state.messages.some((m) => m.id === e.id))
  const count = state.messages.length + pending.length

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [count])

  function submit(e: FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    setText('')
    void outbox.send(body)
  }

  return (
    <Card title="Group chat">
      <div ref={list} role="log" aria-label="Messages" tabIndex={0} className="mb-3 flex max-h-[44dvh] flex-col gap-2.5 overflow-y-auto">
        {count === 0 && <Empty>No messages yet.</Empty>}
        {state.messages.map((m) => <Bubble key={m.id} message={m} />)}
        {pending.map((e) => (
          <div key={e.id} className="max-w-[88%] self-end rounded-2xl rounded-br border border-line bg-pale px-3.5 py-2.5 text-[0.94rem] break-words">
            {e.text}
            {e.error ? (
              <div role="alert" className="mt-1 text-sm text-danger-text">
                Not sent. {e.error.message}
                <div className="flex gap-3">
                  <Button variant="text" onClick={() => outbox.retry(e.id)}>Retry</Button>
                  <Button variant="textDanger" onClick={() => outbox.discard(e.id)}>Discard</Button>
                </div>
              </div>
            ) : <span className="block text-xs text-muted">Sending…</span>}
          </div>
        ))}
      </div>
      {state.trip.status !== 'ended' && (
        <form className="flex gap-2" onSubmit={submit}>
          <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Message convoy" placeholder="Message convoy" maxLength={280} className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-page px-3 text-base" />
          <Button type="submit" aria-label="Send" disabled={!text.trim()}><Send size={18} /></Button>
        </form>
      )}
      {session.mode === 'demo' && <p className="mt-2 text-[0.84rem] text-muted">Demo messages stay on this device. Mika’s replies are simulated.</p>}
    </Card>
  )
}

function Bubble({ message }: { message: Message }) {
  const { state, session, nameOf, clock } = useTrip()
  const { run, pending, error } = useAction()
  const mine = message.authorId === state.meId
  const alert = message.alert && ALERTS[message.alert]
  const seen = message.acknowledgedBy
  return (
    <div className={cn('max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[0.94rem] break-words', mine ? 'self-end rounded-br bg-brand text-white' : 'self-start rounded-bl bg-sunken', message.alert === 'sos' && 'bg-danger text-white')}>
      <span className="mb-0.5 block text-xs opacity-85">{nameOf(message.authorId)} · {clock(message.sentAt)}</span>
      <span className="flex items-start gap-2">{alert && <alert.icon size={18} className="mt-0.5 shrink-0" aria-label={alert.name} />}{message.text}</span>
      {alert && mine && <span className="mt-1 block text-xs opacity-90">{seen.length > 0 ? `Seen by ${seen.map(nameOf).join(', ')}` : 'Delivered. No one has confirmed yet.'}</span>}
      {alert && !mine && (seen.includes(state.meId)
        ? <span className="mt-1 flex items-center gap-1 text-xs"><Check size={14} aria-hidden />You acknowledged this</span>
        : <Button variant="outline" className="mt-2" disabled={pending} onClick={() => run(() => session.chat.acknowledge(message.id))}>Got it</Button>)}
      {error && <span role="alert" className="mt-1 block text-xs">{error.message}</span>}
    </div>
  )
}
