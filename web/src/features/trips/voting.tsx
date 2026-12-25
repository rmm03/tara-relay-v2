'use client'

import { Check, Plus, ThumbsUp } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, Empty, Progress } from '@/components/ui/card'
import { ErrorText, Field } from '@/components/ui/fields'
import { Sheet } from '@/components/ui/sheet'
import { canManageTrip } from '@/domain/permissions'
import type { Poll } from '@/domain/trip'
import { useTrip } from '@/features/session/trip-context'
import { useAction } from '@/hooks/use-action'

const MAX_OPTIONS = 8

export function Voting() {
  const { state } = useTrip()
  const [creating, setCreating] = useState(false)
  return (
    <div className="grid gap-3.5">
      {state.trip.status !== 'ended' && <Button variant="soft" className="justify-self-start" onClick={() => setCreating(true)}><Plus size={17} aria-hidden />New vote</Button>}
      {state.polls.length === 0 && <Card><Empty>No votes yet. Ask the group where to eat or stop.</Empty></Card>}
      {state.polls.map((poll) => <PollCard key={poll.id} poll={poll} />)}
      {creating && <PollForm onClose={() => setCreating(false)} />}
    </div>
  )
}

function PollCard({ poll }: { poll: Poll }) {
  const { state, session, me } = useTrip()
  const { run, pending, error } = useAction()
  const counts = poll.options.map((o) => Object.values(poll.votes).filter((v) => v === o.id).length)
  const total = counts.reduce((a, b) => a + b, 0)
  const open = !poll.closed && state.trip.status !== 'ended'
  return (
    <Card title={poll.question}>
      <div className="grid gap-4">
        {poll.options.map((option, i) => {
          const mine = poll.votes[state.meId] === option.id
          return (
            <div key={option.id} className="grid gap-2">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 font-semibold break-words">{option.label}<span className="block text-[0.84rem] font-normal text-muted">{counts[i]} vote{counts[i] === 1 ? '' : 's'}</span></span>
                {(open || mine) && <Button variant={mine ? 'soft' : 'outline'} aria-label={`${mine ? 'Voted for' : 'Vote for'} ${option.label}`} aria-pressed={mine} disabled={pending || !open} className="shrink-0 rounded-full" onClick={() => run(() => session.plan.vote(poll.id, option.id))}>{mine ? <Check size={17} aria-hidden /> : <ThumbsUp size={17} aria-hidden />}{mine ? 'Voted' : 'Vote'}</Button>}
              </div>
              <Progress value={counts[i]!} max={total} label={`${option.label} votes`} />
            </div>
          )
        })}
      </div>
      <p className="mt-3 text-[0.84rem] text-muted">{open ? 'One vote each. You can change yours until voting closes.' : 'Voting is closed.'}</p>
      {open && canManageTrip(me) && <Button variant="text" disabled={pending} onClick={() => run(() => session.plan.closePoll(poll.id))}>Close voting</Button>}
      <ErrorText>{error?.message}</ErrorText>
    </Card>
  )
}

function PollForm({ onClose }: { onClose: () => void }) {
  const { session } = useTrip()
  const [id] = useState(() => crypto.randomUUID())
  const [question, setQuestion] = useState('Where to next?')
  const [options, setOptions] = useState(['', ''])
  const { run, pending, error } = useAction()
  const filled = options.map((o) => o.trim()).filter(Boolean)
  return (
    <Sheet title="New vote" onClose={onClose}>
      <form className="grid gap-3.5" onSubmit={async (e) => { e.preventDefault(); if (await run(() => session.plan.createPoll(id, question.trim(), filled))) onClose() }}>
        <Field label="Question" value={question} onChange={(e) => setQuestion(e.target.value)} required pattern=".*\S.*" maxLength={100} />
        {options.map((option, i) => <Field key={i} label={`Option ${i + 1}`} value={option} onChange={(e) => setOptions((all) => all.map((o, j) => (j === i ? e.target.value : o)))} required={i < 2} maxLength={65} />)}
        {options.length < MAX_OPTIONS && <Button variant="text" className="justify-self-start" onClick={() => setOptions((all) => [...all, ''])}><Plus size={17} aria-hidden />Add option</Button>}
        <ErrorText>{error?.message}</ErrorText>
        <Button type="submit" disabled={pending || filled.length < 2}>{pending ? 'Starting…' : 'Start vote'}</Button>
      </form>
    </Sheet>
  )
}
