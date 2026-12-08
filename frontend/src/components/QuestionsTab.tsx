// FR-7: ranked questions for the client. Edit, reorder, remove, add, copy.
// FR-29: every open decision has a question. The first 8 are the shortlist (copied and sent to the client);
// the rest sit under "Other decisions to clarify", still editable, and can be moved into the shortlist.
// FR-17: on a saved project, the client's answers from the question form show under each question.
import { useState, type ReactNode } from 'react'
import type { Category, Priority, Question, ReviewState } from '../types'
import { answerItemId, type Action } from '../state/reviewReducer'
import { answerText, type ClientAnswer } from '../lib/clientForm'
import { shortDate } from '../lib/brief'
import { categoryLabel } from '../lib/categories'
import { splitQuestions } from '../lib/questions'
import { EditableText } from './ui'
import { CopyIcon, DownIcon, PlusIcon, TrashIcon, UpIcon } from './icons'

interface Props {
  state: ReviewState
  dispatch: (a: Action) => void
  onCopy: () => void
  /** Saved projects: the "send to client" panel, and the client's answers by question id. */
  client?: { panel: ReactNode; answers: Record<string, { answer: ClientAnswer; answeredAt: string }> }
  /** Guests: a hint that this needs a saved project. */
  hint?: ReactNode
}

/** Which topic an answer settles: the question's item, else the first decision it blocks. */
function topicOf(q: Question, state: ReviewState): Category | null {
  return state.review.items.find((i) => i.id === q.item_id)?.category ?? q.blocks[0] ?? null
}

function AnswerBox({ q, state, dispatch, answer, answeredAt }: {
  q: Question
  state: ReviewState
  dispatch: (a: Action) => void
  answer: ClientAnswer
  answeredAt: string
}) {
  const text = answerText(answer)
  const accepted = state.review.items.some((i) => i.id === answerItemId(q.id))
  const topic = topicOf(q, state)
  return (
    <div className="mt-2.5 rounded-lg border border-ok/30 bg-ok-bg/50 px-3 py-2 text-sm">
      <p className="text-xs font-semibold tracking-wide text-ok uppercase">Client answered · {shortDate(answeredAt)}</p>
      <p className="mt-0.5 font-medium">{answer.not_sure && !text ? 'Not sure yet' : `“${text}”`}</p>
      {text && topic && (
        <div className="mt-1.5 flex items-center gap-2">
          {accepted ? (
            <>
              <span className="text-ok">✓ Added to the brief as confirmed by the client</span>
              <button
                type="button"
                onClick={() => dispatch({ type: 'undo_answer', questionId: q.id })}
                className="font-medium text-brand-600 hover:underline"
              >
                Undo
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() =>
                dispatch({ type: 'accept_answer', questionId: q.id, category: topic, text, answeredAt, itemId: q.item_id })
              }
              className="rounded-lg bg-ok px-3 py-1 text-sm font-semibold text-white hover:opacity-90"
            >
              Accept into the brief
            </button>
          )}
        </div>
      )}
      {answer.not_sure && <p className="mt-1 text-xs text-muted">The client isn’t sure yet: this point stays open.</p>}
    </div>
  )
}

const PRIORITY: Record<Priority, { label: string; className: string }> = {
  essential: { label: 'Essential', className: 'border-miss-line text-miss' },
  important: { label: 'Important', className: 'border-line text-ink/80' },
  refinement: { label: 'Can wait', className: 'border-line text-muted' },
}

interface CardProps {
  q: Question
  n: number
  total: number
  state: ReviewState
  dispatch: (a: Action) => void
  client?: Props['client']
  inShortlist: boolean
}

function QuestionCard({ q, n, total, state, dispatch, client, inShortlist }: CardProps) {
  const item = state.review.items.find((i) => i.id === q.item_id)
  const because = item?.decision ? item.because : null
  const level = q.priority ? PRIORITY[q.priority] : null
  return (
    <li className="animate-rise flex gap-3 rounded-xl border border-line bg-white p-4">
      <span
        className={`flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
          inShortlist ? 'bg-brand-600 text-white' : 'bg-canvas text-muted'
        }`}
      >
        {n + 1}
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">
          <EditableText
            value={q.text}
            label={`question ${n + 1}`}
            multiline
            onSave={(text) => dispatch({ type: 'edit_question', id: q.id, text })}
          />
        </div>
        <p className="mt-0.5 text-sm text-muted">{q.why_it_matters}</p>
        {because && <p className="mt-0.5 text-sm text-muted italic">Asked because the client wrote “{because.quote}”.</p>}
        {(q.options.length > 0 || q.blocks.length > 0 || level) && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            {level && <span className={`rounded-md border px-2 py-0.5 font-medium ${level.className}`}>{level.label}</span>}
            {q.options.map((o) => (
              <span key={o} className="rounded-md border border-line px-2 py-0.5">
                ☐ {o}
              </span>
            ))}
            {!because &&
              q.blocks.map((b) => (
                <span key={b} className="rounded-md bg-miss-bg px-2 py-0.5 text-miss">
                  Blocks: {categoryLabel(b, state.review.project_type)}
                </span>
              ))}
          </div>
        )}
        {!inShortlist && (
          <button
            type="button"
            onClick={() => dispatch({ type: 'to_shortlist', id: q.id })}
            className="mt-2 text-sm font-medium text-brand-600 hover:underline"
          >
            Move to the shortlist
          </button>
        )}
        {client?.answers[q.id] && (
          <AnswerBox
            q={q}
            state={state}
            dispatch={dispatch}
            answer={client.answers[q.id].answer}
            answeredAt={client.answers[q.id].answeredAt}
          />
        )}
      </div>
      <div className="flex shrink-0 flex-col items-center gap-0.5 text-muted">
        <button
          type="button"
          disabled={n === 0}
          onClick={() => dispatch({ type: 'move_question', id: q.id, by: -1 })}
          aria-label={`Move question ${n + 1} up`}
          className="rounded p-1 hover:bg-canvas hover:text-ink disabled:opacity-25"
        >
          <UpIcon />
        </button>
        <button
          type="button"
          disabled={n === total - 1}
          onClick={() => dispatch({ type: 'move_question', id: q.id, by: 1 })}
          aria-label={`Move question ${n + 1} down`}
          className="rounded p-1 hover:bg-canvas hover:text-ink disabled:opacity-25"
        >
          <DownIcon />
        </button>
        <button
          type="button"
          onClick={() => dispatch({ type: 'remove_question', id: q.id })}
          aria-label={`Remove question ${n + 1}`}
          className="rounded p-1 hover:bg-miss-bg hover:text-miss"
        >
          <TrashIcon />
        </button>
      </div>
    </li>
  )
}

export function QuestionsTab({ state, dispatch, onCopy, client, hint }: Props) {
  const [draft, setDraft] = useState('')
  const { shortlist, others } = splitQuestions(state.review.questions)
  const total = shortlist.length + others.length
  const card = (inShortlist: boolean, offset: number) => (q: Question, n: number) => (
    <QuestionCard
      key={q.id}
      q={q}
      n={n + offset}
      total={total}
      state={state}
      dispatch={dispatch}
      client={client}
      inShortlist={inShortlist}
    />
  )

  return (
    <div className="space-y-4">
      {client?.panel}
      {hint}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold">Ask these first</h2>
          <p className="text-sm text-muted">
            The {shortlist.length} that matter most: deadline, scope, platform and budget come first. These are copied and sent.
          </p>
        </div>
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <CopyIcon width={14} height={14} /> Copy {shortlist.length} questions
        </button>
      </div>

      <ol className="space-y-3" aria-label="Questions to ask first">
        {shortlist.map(card(true, 0))}
      </ol>

      {others.length > 0 && (
        <details className="group rounded-2xl border border-line bg-white/60 p-4">
          <summary className="cursor-pointer list-none font-semibold marker:hidden">
            <span className="mr-1 inline-block transition group-open:rotate-90" aria-hidden>
              ›
            </span>
            Other decisions to clarify ({others.length})
            <span className="mt-0.5 block text-sm font-normal text-muted">
              Still open, but they can wait for the second round. Nothing is dropped.
            </span>
          </summary>
          <ol className="mt-3 space-y-3" aria-label="Other decisions to clarify">
            {others.map(card(false, shortlist.length))}
          </ol>
        </details>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          dispatch({ type: 'add_question', text: draft })
          setDraft('')
        }}
        className="flex gap-2"
      >
        <label className="sr-only" htmlFor="new-question">
          Add your own question
        </label>
        <input
          id="new-question"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add your own question"
          className="min-w-0 flex-1 rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-3 py-2 text-sm font-medium hover:border-brand-500 disabled:opacity-40"
        >
          <PlusIcon width={14} height={14} /> Add
        </button>
      </form>
    </div>
  )
}
