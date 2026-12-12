// FR-7: ranked questions for the client. Edit, reorder, remove, add, copy.
// FR-29: every open decision has a question. The first 8 are the shortlist (copied and sent to the client);
// the rest sit under "Other decisions to clarify", still editable, and can be moved into the shortlist.
// FR-17 + M2: on a saved project, each question shows the client's answers, their status and the actions.
// Answered questions leave the shortlist (they are not sent again) and are listed under "Answered".
import { useState, type ReactNode } from 'react'
import type { Priority, Question, QuestionKind, ReviewState } from '../types'
import type { Action } from '../state/reviewReducer'
import type { Thread } from '../lib/answers'
import { categoryLabel } from '../lib/categories'
import { splitForReview } from '../lib/questions'
import { AnswerThread } from './AnswerThread'
import { ClientLanguageCopy } from './ClientLanguageCopy'
import { EditableText } from './ui'
import { CopyIcon, DownIcon, PlusIcon, TrashIcon, UpIcon } from './icons'

interface Props {
  state: ReviewState
  dispatch: (a: Action) => void
  onCopy: () => void
  /** Saved projects: the "send to client" panel, and each question's answer thread (M2). */
  client?: { panel: ReactNode; projectId: string; thread: (questionId: string) => Thread | null; onChange: () => void }
  /** Guests: a hint that this needs a saved project. */
  hint?: ReactNode
}

const PRIORITY: Record<Priority, { label: string; className: string }> = {
  essential: { label: 'Essential', className: 'border-miss-line text-miss' },
  important: { label: 'Important', className: 'border-line text-ink/80' },
  refinement: { label: 'Can wait', className: 'border-line text-muted' },
}

/** FR-33: the four kinds of client question, in plain words. */
const KIND_LABEL: Record<QuestionKind, string> = {
  functional: 'Functional clarification',
  technical: 'Technical dependency',
  content: 'Content & resources',
  planning: 'Project planning',
}

interface CardProps {
  q: Question
  n: number
  total: number
  state: ReviewState
  dispatch: (a: Action) => void
  client?: Props['client']
  inShortlist: boolean
  answered?: boolean
}

function QuestionCard({ q, n, total, state, dispatch, client, inShortlist, answered }: CardProps) {
  const item = state.review.items.find((i) => i.id === q.item_id)
  const because = item?.decision ? item.because : null
  const level = q.priority ? PRIORITY[q.priority] : null
  return (
    <li className="animate-rise flex gap-3 rounded-xl border border-line bg-white p-4">
      <span
        className={`flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
          answered ? 'bg-ok-bg text-ok' : inShortlist ? 'bg-brand-600 text-white' : 'bg-canvas text-muted'
        }`}
      >
        {answered ? '✓' : n + 1}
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
        {q.trace && q.basis !== 'freelancer' ? (
          <p className="mt-0.5 text-sm text-muted italic">Why I’m asking: {q.trace}</p>
        ) : (
          because && <p className="mt-0.5 text-sm text-muted italic">Asked because the client wrote “{because.quote}”.</p>
        )}
        {(q.options.length > 0 || q.blocks.length > 0 || level || q.kind) && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            {level && <span className={`rounded-md border px-2 py-0.5 font-medium ${level.className}`}>{level.label}</span>}
            {q.kind && <span className="rounded-md bg-canvas px-2 py-0.5 text-ink/80">{KIND_LABEL[q.kind]}</span>}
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
        {!inShortlist && !answered && (
          <button
            type="button"
            onClick={() => dispatch({ type: 'to_shortlist', id: q.id })}
            className="mt-2 text-sm font-medium text-brand-600 hover:underline"
          >
            Move to the shortlist
          </button>
        )}
        {client && (
          <AnswerThread
            q={q}
            thread={client.thread(q.id)}
            state={state}
            dispatch={dispatch}
            projectId={client.projectId}
            onChange={client.onChange}
          />
        )}
      </div>
      {!answered && (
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
      )}
    </li>
  )
}

export function QuestionsTab({ state, dispatch, onCopy, client, hint }: Props) {
  const [draft, setDraft] = useState('')
  const { shortlist, others, answered } = splitForReview(state.review)
  const total = shortlist.length + others.length
  const card = (inShortlist: boolean, offset: number, done = false) => (q: Question, n: number) => (
    <QuestionCard
      key={q.id}
      q={q}
      n={n + offset}
      total={done ? answered.length : total}
      state={state}
      dispatch={dispatch}
      client={client}
      inShortlist={inShortlist}
      answered={done}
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

      <ClientLanguageCopy state={state} dispatch={dispatch} />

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

      {answered.length > 0 && (
        <details open className="group rounded-2xl border border-line bg-white/60 p-4">
          <summary className="cursor-pointer list-none font-semibold marker:hidden">
            <span className="mr-1 inline-block transition group-open:rotate-90" aria-hidden>
              ›
            </span>
            Answered ({answered.length})
            <span className="mt-0.5 block text-sm font-normal text-muted">
              Settled by the client’s answer or your decision. Not sent again; open one to see its history or undo it.
            </span>
          </summary>
          <ol className="mt-3 space-y-3" aria-label="Answered questions">
            {answered.map(card(false, 0, true))}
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
