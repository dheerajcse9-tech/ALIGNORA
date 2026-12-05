// FR-7: ranked questions for the client. Edit, reorder, remove, add, copy.
import { useState } from 'react'
import type { ReviewState } from '../types'
import type { Action } from '../state/reviewReducer'
import { categoryLabel } from '../lib/categories'
import { EditableText } from './ui'
import { CopyIcon, DownIcon, PlusIcon, TrashIcon, UpIcon } from './icons'

interface Props {
  state: ReviewState
  dispatch: (a: Action) => void
  onCopy: () => void
}

export function QuestionsTab({ state, dispatch, onCopy }: Props) {
  const [draft, setDraft] = useState('')
  const questions = [...state.review.questions].sort((a, b) => a.rank - b.rank)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Ranked by what they block: deadline, scope, platform and budget first.</p>
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <CopyIcon width={14} height={14} /> Copy {questions.length} questions
        </button>
      </div>

      <ol className="space-y-3">
        {questions.map((q, n) => (
          <li key={q.id} className="animate-rise flex gap-3 rounded-xl border border-line bg-white p-4">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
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
              {(q.options.length > 0 || q.blocks.length > 0) && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                  {q.options.map((o) => (
                    <span key={o} className="rounded-md border border-line px-2 py-0.5">
                      ☐ {o}
                    </span>
                  ))}
                  {q.blocks.map((b) => (
                    <span key={b} className="rounded-md bg-miss-bg px-2 py-0.5 text-miss">
                      Blocks: {categoryLabel(b, state.review.project_type)}
                    </span>
                  ))}
                </div>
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
                disabled={n === questions.length - 1}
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
        ))}
      </ol>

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
