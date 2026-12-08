// M1c: statements that can't both be true. Both stay visible; nothing picks a winner by itself.
// The freelancer can settle one (recorded as their decision, not the client's), say "not a conflict", or reopen it.
// Settling it through the client's accepted answer happens on the Questions tab.
import { useState } from 'react'
import type { Conflict, ConflictType, Review } from '../types'
import type { Action } from '../state/reviewReducer'
import { shortDate } from '../lib/brief'
import { AlertIcon } from './icons'

const TYPE_NAME: Record<ConflictType, string> = {
  functional: 'Feature',
  scope: 'Scope',
  platform: 'Platform',
  budget: 'Budget',
  timeline: 'Deadline',
  quality: 'Quality',
  stakeholder: 'Who decides',
  scope_change: 'Change of plan',
}

const now = () => new Date().toISOString()

const WHO: Record<string, string> = { code: 'Code', ai: 'The AI', freelancer: 'You', client: 'The client' }
const DID: Record<string, string> = {
  found: 'found it',
  resolved: 'settled it',
  dismissed: 'marked it as not a conflict',
  reopened: 'reopened it',
}

function Status({ c }: { c: Conflict }) {
  if (c.status === 'open')
    return (
      <span className="rounded-full border border-miss-line bg-miss-bg px-2 py-0.5 text-xs font-semibold text-miss">
        Not settled
      </span>
    )
  if (c.status === 'dismissed')
    return <span className="rounded-full border border-line px-2 py-0.5 text-xs font-semibold text-muted">Not a conflict</span>
  return (
    <span className="rounded-full border border-ok-line bg-ok-bg px-2 py-0.5 text-xs font-semibold text-ok">
      Settled by {c.resolved_by === 'client' ? 'the client' : 'you'}
    </span>
  )
}

function ConflictCard({
  c,
  selected,
  onSelect,
  dispatch,
}: {
  c: Conflict
  selected: boolean
  onSelect: () => void
  dispatch: (a: Action) => void
}) {
  const [mode, setMode] = useState<'idle' | 'settle' | 'dismiss'>('idle')
  const [choice, setChoice] = useState('')
  const [own, setOwn] = useState('')
  const [note, setNote] = useState('')
  const answer = choice === '__own' ? own : choice
  const close = () => {
    setMode('idle')
    setChoice('')
    setOwn('')
    setNote('')
  }

  return (
    <li className={`p-4 ${selected ? 'bg-brand-50/60' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold tracking-wide text-muted uppercase">{TYPE_NAME[c.type]}</span>
        <Status c={c} />
        <span className="text-xs text-muted">
          {c.certainty === 'verified' ? '· Proven by the client’s own words' : '· Possible clash the AI noticed'}
        </span>
      </div>

      <button
        type="button"
        onClick={onSelect}
        aria-label={`Show both statements of this ${TYPE_NAME[c.type].toLowerCase()} conflict in the client’s message`}
        className="mt-2 grid w-full gap-1.5 text-left sm:grid-cols-[1fr_auto_1fr] sm:items-center"
      >
        <span className="rounded-lg border-l-2 border-warn-line bg-canvas px-3 py-2 italic">“{c.evidence[0]?.quote}”</span>
        <span className="text-center text-xs font-semibold text-muted">vs</span>
        <span className="rounded-lg border-l-2 border-warn-line bg-canvas px-3 py-2 italic">“{c.evidence[1]?.quote}”</span>
      </button>
      <p className="mt-2 text-sm text-muted">{c.explanation}</p>

      {c.status === 'open' && mode === 'idle' && (
        <>
          <p className="mt-2 text-sm">
            <span className="font-semibold">Ask:</span> {c.question}
          </p>
          <div className="mt-2 flex flex-wrap gap-3 text-sm font-medium">
            <button type="button" onClick={() => setMode('settle')} className="text-brand-600 hover:underline">
              I’ve decided…
            </button>
            <button type="button" onClick={() => setMode('dismiss')} className="text-muted hover:text-ink hover:underline">
              Not a conflict
            </button>
          </div>
        </>
      )}

      {mode === 'settle' && (
        <form
          className="mt-3 space-y-2 rounded-xl border border-line bg-white p-3 text-sm"
          onSubmit={(e) => {
            e.preventDefault()
            dispatch({ type: 'resolve_conflict', id: c.id, resolution: answer, at: now() })
            close()
          }}
        >
          <fieldset>
            <legend className="font-semibold">What did you decide?</legend>
            <p className="text-xs text-muted">Saved as your decision (a freelancer assumption), not as the client’s.</p>
            <div className="mt-2 space-y-1">
              {[...c.options, '__own'].map((o) => (
                <label key={o} className="flex items-center gap-2">
                  <input type="radio" name={`settle-${c.id}`} checked={choice === o} onChange={() => setChoice(o)} />
                  {o === '__own' ? 'Something else:' : o}
                  {o === '__own' && (
                    <input
                      value={own}
                      onChange={(e) => {
                        setOwn(e.target.value)
                        setChoice('__own')
                      }}
                      aria-label="Your own decision"
                      className="min-w-0 flex-1 rounded-md border border-line px-2 py-1"
                    />
                  )}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={!answer.trim()}
              className="rounded-lg bg-brand-600 px-3 py-1.5 font-semibold text-white disabled:opacity-40"
            >
              Save my decision
            </button>
            <button type="button" onClick={close} className="px-2 text-muted hover:text-ink">
              Cancel
            </button>
          </div>
        </form>
      )}

      {mode === 'dismiss' && (
        <form
          className="mt-3 space-y-2 rounded-xl border border-line bg-white p-3 text-sm"
          onSubmit={(e) => {
            e.preventDefault()
            dispatch({ type: 'dismiss_conflict', id: c.id, note, at: now() })
            close()
          }}
        >
          <label className="block font-semibold" htmlFor={`why-${c.id}`}>
            Why isn’t it a conflict? <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id={`why-${c.id}`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. different customers, or a planned change"
            className="w-full rounded-md border border-line px-2 py-1"
          />
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg bg-ink px-3 py-1.5 font-semibold text-white">
              Mark as not a conflict
            </button>
            <button type="button" onClick={close} className="px-2 text-muted hover:text-ink">
              Cancel
            </button>
          </div>
        </form>
      )}

      {c.status !== 'open' && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          {c.resolution && (
            <span>
              <span className="font-semibold">Decision:</span> {c.resolution}
              {c.resolved_by === 'freelancer' && (
                <span className="ml-1.5 text-xs text-own">(freelancer assumption, not confirmed by the client)</span>
              )}
            </span>
          )}
          <button
            type="button"
            onClick={() => dispatch({ type: 'reopen_conflict', id: c.id, at: now() })}
            className="font-medium text-brand-600 hover:underline"
          >
            Reopen
          </button>
        </div>
      )}

      {c.history.length > 1 && (
        <details className="mt-2 text-xs text-muted">
          <summary className="cursor-pointer">History ({c.history.length})</summary>
          <ol className="mt-1 space-y-0.5 pl-4">
            {c.history.map((h, n) => (
              <li key={n}>
                {shortDate(h.at)} · {WHO[h.by]} {DID[h.action]}
                {h.note && `: “${h.note}”`}
              </li>
            ))}
          </ol>
        </details>
      )}
    </li>
  )
}

export function ConflictsPanel({
  review,
  selectedId,
  onSelect,
  dispatch,
}: {
  review: Review
  selectedId: string | null
  onSelect: (id: string) => void
  dispatch: (a: Action) => void
}) {
  const conflicts = review.conflicts ?? []
  if (conflicts.length === 0) return null
  const open = conflicts.filter((c) => c.status === 'open').length
  return (
    <section id="group-conflicts" aria-labelledby="heading-conflicts" className="scroll-mt-24">
      <div className="mb-3 px-1">
        <h3 id="heading-conflicts" className="flex items-center gap-2 font-display text-lg font-bold">
          <AlertIcon className="text-miss" width={18} height={18} />
          Conflicting statements <span className="text-sm font-medium text-muted">{conflicts.length}</span>
        </h3>
        <p className="text-sm text-muted">
          {open > 0
            ? 'The client said things that can’t both be true. Both stay as they are until someone decides.'
            : 'All settled. The history below shows who decided what.'}
        </p>
      </div>
      <ul
        className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white"
        aria-label="Conflicting statements"
      >
        {conflicts.map((c) => (
          <ConflictCard
            key={c.id}
            c={c}
            selected={c.id === selectedId}
            onSelect={() => onSelect(c.id)}
            dispatch={dispatch}
          />
        ))}
      </ul>
    </section>
  )
}
