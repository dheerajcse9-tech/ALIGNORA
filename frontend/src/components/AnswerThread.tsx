// M2: everything about one question and the client's answers, under the question card.
// Shows: the client's answer, which decision it settles, its status, the actions (accept / reject /
// ask for clarification / ask again / undo), and the full history. Nothing is ever deleted.
import { useState } from 'react'
import type { Category, Question, ReviewState } from '../types'
import { answerItemId, type Action } from '../state/reviewReducer'
import { answerText, clientLinks } from '../lib/clientForm'
import { STATUS_TEXT, threadStatus, waitingOnFollowUp, type Thread, type ThreadAnswer, type ThreadStatus } from '../lib/answers'
import { ApiError } from '../lib/api'
import { shortDate } from '../lib/brief'
import { categoryLabel } from '../lib/categories'
import { LANGUAGES } from '../lib/chat'

/** FR-39: an answer given in the Clarify Chat: each turn's question and the client's exact reply, then the AI's
 *  short summary, shown only as a suggestion (accepting always uses the client's own words). */
function ChatTurns({ a }: { a: ThreadAnswer }) {
  const language = LANGUAGES.find((l) => l.id === a.language)?.english ?? 'English'
  return (
    <div className="mt-1 space-y-1 text-xs">
      <p className="text-muted">Answered in the chat · {language}</p>
      {(a.turns ?? []).map((t, n) => (
        <p key={n} className="text-muted">
          {n > 0 ? 'Follow-up' : 'Asked'}: “{t.asked}” →{' '}
          <span className="font-medium text-ink">
            {[...t.choices, t.reply].filter(Boolean).join(', ') || (t.not_sure ? 'Not sure yet' : '(skipped)')}
          </span>
        </p>
      ))}
      {a.turns?.length === 1 && a.turns[0].follow_up && (
        <p className="text-muted">
          Follow-up: “{a.turns[0].follow_up.asked}” → <span className="font-medium text-warn">no reply (skipped)</span>
        </p>
      )}
      {a.suggestion && (
        <p className="rounded-md border border-dashed border-line bg-white px-2 py-1 text-muted" aria-label="AI suggestion">
          <span className="font-semibold">AI suggestion, not the client’s words:</span> {a.suggestion}
        </p>
      )}
    </div>
  )
}

const CHIP: Record<ThreadStatus | 'superseded', string> = {
  awaiting: 'border-line text-muted',
  received: 'border-brand-100 bg-brand-50 text-brand-700',
  accepted: 'border-ok-line bg-ok-bg text-ok',
  rejected: 'border-miss-line bg-miss-bg text-miss',
  clarification_requested: 'border-warn-line bg-warn-bg text-warn',
  superseded: 'border-line text-muted line-through decoration-1',
}

export function StatusChip({ status }: { status: ThreadStatus | 'superseded' }) {
  return (
    <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${CHIP[status]}`}>
      {STATUS_TEXT[status]}
    </span>
  )
}

const said = (a: ThreadAnswer) => {
  const t = answerText(a)
  return t ? `“${t}”` : a.not_sure ? 'Not sure yet' : '(empty)'
}

/** Which topic an answer settles: the question's item, else the first decision it blocks. */
function topicOf(q: Question, state: ReviewState): Category | null {
  return state.review.items.find((i) => i.id === q.item_id)?.category ?? q.blocks[0] ?? null
}

/** The decision this question is about, in plain words. */
function decisionOf(q: Question, state: ReviewState): string | null {
  const { review } = state
  const item = review.items.find((i) => i.id === q.item_id)
  if (item) return item.decision ? item.title : categoryLabel(item.category, review.project_type)
  const conflict = (review.conflicts ?? []).find((c) => c.id === q.conflict_id)
  if (conflict) return `Which of two statements is right (“${conflict.evidence[0]?.quote}” vs “${conflict.evidence[1]?.quote}”)`
  return q.blocks[0] ? categoryLabel(q.blocks[0], review.project_type) : null
}

type Mode = 'idle' | 'reject' | 'clarification' | 'ask_again'

interface Props {
  q: Question
  thread: Thread | null
  state: ReviewState
  dispatch: (a: Action) => void
  projectId: string
  onChange: () => void // reload the links after a change
}

export function AnswerThread({ q, thread, state, dispatch, projectId, onChange }: Props) {
  const [mode, setMode] = useState<Mode>('idle')
  const [words, setWords] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const acceptedHere = state.review.items.some((i) => i.id === answerItemId(q.id))
  if (!thread && !acceptedHere) return null // not sent to the client yet

  const status = threadStatus(thread, acceptedHere)
  const current = thread?.current ?? null
  const text = current ? answerText(current) : ''
  const topic = topicOf(q, state)
  const decision = decisionOf(q, state)
  // A follow-up can only be added to the question the client can answer now, in a live link.
  const canAsk = Boolean(current && thread?.open && thread.open.id === current.question_id && thread.open.linkId === current.linkId)

  const run = async (job: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await job()
      setMode('idle')
      setWords('')
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
      onChange()
    }
  }

  const accept = (a: ThreadAnswer) =>
    run(async () => {
      if (!topic) return
      await clientLinks.review(projectId, a.linkId, a.id, 'accept')
      const t = answerText(a)
      dispatch({ type: 'accept_answer', questionId: q.id, category: topic, text: t, answeredAt: a.submitted_at, itemId: q.item_id })
      // Recalculate: the new decisions this answer brings (e.g. "UPI and cards" → payment provider, refunds).
      const existing = state.review.items.map((i) => i.decision).filter((d): d is string => Boolean(d))
      const found = await clientLinks.followups(projectId, { question_id: q.id, text: t, existing }).catch(() => null)
      if (found && found.items.length > 0)
        dispatch({ type: 'add_followups', questionId: q.id, items: found.items, questions: found.questions })
    })

  const undo = () =>
    run(async () => {
      if (current?.status === 'accepted') await clientLinks.review(projectId, current.linkId, current.id, 'reopen')
      dispatch({ type: 'undo_answer', questionId: q.id, at: new Date().toISOString() })
    })

  const submitForm = () => {
    if (!current) return
    if (mode === 'reject') return run(() => clientLinks.review(projectId, current.linkId, current.id, 'reject', words))
    if (mode === 'clarification' || mode === 'ask_again')
      return run(() =>
        clientLinks.askFollowUp(projectId, current.linkId, {
          parent_id: current.question_id,
          kind: mode,
          text: words,
          options: mode === 'ask_again' ? q.options : [],
        }),
      )
  }

  const open = (m: Mode) => {
    setMode(m)
    setError(null)
    setWords(m === 'ask_again' ? (thread?.open?.text ?? q.text) : '')
  }

  const link = 'font-medium text-brand-600 hover:underline disabled:opacity-40'

  return (
    <div className="mt-2.5 rounded-lg border border-line bg-canvas/60 px-3 py-2 text-sm" aria-label="Client answer">
      <div className="flex flex-wrap items-center gap-2">
        <StatusChip status={status} />
        {decision && (
          <span className="text-xs text-muted">
            Settles: <span className="font-medium text-ink/80">{decision}</span>
          </span>
        )}
      </div>

      {current && (
        <div className="mt-1.5">
          <p className="text-xs text-muted">
            Client answered {shortDate(current.submitted_at)}
            {current.question !== q.text && <> to “{current.question}”</>}
          </p>
          <p className="font-medium">{said(current)}</p>
          {current.channel === 'chat' && <ChatTurns a={current} />}
          {current.status === 'rejected' && current.reason && (
            <p className="mt-0.5 text-xs text-muted">Your reason (the client doesn’t see this): {current.reason}</p>
          )}
        </div>
      )}
      {status === 'accepted' && <p className="mt-1 text-ok">✓ In the brief as confirmed by the client</p>}
      {waitingOnFollowUp(thread) && (
        <p className="mt-1 text-xs text-muted">
          You asked: “{thread!.open!.text}” · Waiting for the client’s answer
        </p>
      )}
      {!current && status === 'awaiting' && <p className="mt-1 text-xs text-muted">Sent to the client. No answer yet.</p>}

      {mode === 'idle' && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          {status === 'accepted' ? (
            <button type="button" onClick={undo} disabled={busy} className={link}>
              Undo
            </button>
          ) : (
            current && (
              <>
                {text && topic && (
                  <button
                    type="button"
                    onClick={() => accept(current)}
                    disabled={busy}
                    className="rounded-lg bg-ok px-3 py-1 font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {current.status === 'received' ? 'Accept into the brief' : 'Accept anyway'}
                  </button>
                )}
                {current.status !== 'rejected' && (
                  <button type="button" onClick={() => open('reject')} disabled={busy} className={link}>
                    Reject
                  </button>
                )}
                {canAsk && current.status === 'received' && (
                  <button type="button" onClick={() => open('clarification')} disabled={busy} className={link}>
                    Ask for clarification
                  </button>
                )}
                {canAsk && current.status === 'rejected' && (
                  <button type="button" onClick={() => open('ask_again')} disabled={busy} className={link}>
                    Ask again
                  </button>
                )}
              </>
            )
          )}
        </div>
      )}
      {current?.not_sure && !text && status !== 'accepted' && (
        <p className="mt-1 text-xs text-muted">The client isn’t sure yet: this point stays open.</p>
      )}

      {mode !== 'idle' && (
        <form
          className="mt-2 space-y-2 rounded-lg border border-line bg-white p-2.5"
          onSubmit={(e) => {
            e.preventDefault()
            submitForm()
          }}
        >
          <label className="block font-semibold" htmlFor={`w-${q.id}`}>
            {mode === 'reject'
              ? 'Why are you rejecting it?'
              : mode === 'clarification'
                ? 'What should the client clarify?'
                : 'The question to ask again'}
          </label>
          <p className="text-xs text-muted">
            {mode === 'reject'
              ? 'Only you see this. The answer is kept, and the decision stays open.'
              : 'Added to the same client link as a new question. Their earlier answer is kept.'}
          </p>
          <textarea
            id={`w-${q.id}`}
            value={words}
            onChange={(e) => setWords(e.target.value)}
            rows={2}
            maxLength={300}
            placeholder={mode === 'reject' ? 'e.g. answers a different question' : 'e.g. Which date exactly? “Soon” is hard to plan for.'}
            className="w-full rounded-md border border-line px-2 py-1"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy || words.trim().length < (mode === 'reject' ? 1 : 3)}
              className="rounded-lg bg-ink px-3 py-1.5 font-semibold text-white disabled:opacity-40"
            >
              {mode === 'reject' ? 'Reject answer' : 'Send to the client'}
            </button>
            <button type="button" onClick={() => setMode('idle')} className="px-2 text-muted hover:text-ink">
              Cancel
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-1 text-xs text-miss">
          {error}
        </p>
      )}

      {thread && (thread.answers.length > 1 || thread.questions.length > 1 || thread.answers.some((a) => a.events.length > 1)) && (
        <details className="mt-2 text-xs text-muted">
          <summary className="cursor-pointer">History</summary>
          <p className="mt-1 font-semibold text-ink/80">Answers</p>
          <ol className="space-y-1 pl-4">
            {thread.answers.map((a) => (
              <li key={a.id}>
                <span className="mr-1.5">
                  <StatusChip status={a.status} />
                </span>
                {shortDate(a.submitted_at)} · {said(a)}
                {a.channel === 'chat' && ' (chat)'}
                {a.question !== q.text && <> (to “{a.question}”)</>}
                {a.reason && <> · your reason: {a.reason}</>}
              </li>
            ))}
          </ol>
          <p className="mt-1.5 font-semibold text-ink/80">Questions</p>
          <ol className="space-y-0.5 pl-4">
            {thread.questions.map((x) => (
              <li key={`${x.linkId}-${x.id}`}>
                {x.kind === 'clarification' ? 'Follow-up: ' : x.kind === 'ask_again' ? 'Asked again: ' : ''}“{x.text}”
                {x.closed ? ' (replaced by a follow-up)' : ''}
                {!x.linkActive ? ' (old link)' : ''}
              </li>
            ))}
          </ol>
          <p className="mt-1.5 font-semibold text-ink/80">Question versions</p>
          <ol className="space-y-0.5 pl-4">
            {thread.versions.map((v, n) => (
              <li key={n}>
                Version {v.version} · {shortDate(v.at)} · {v.reason}
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  )
}
