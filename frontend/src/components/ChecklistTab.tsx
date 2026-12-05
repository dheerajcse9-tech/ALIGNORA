// FR-6: deliverables checklist. Tick, edit, add, remove.
import { useState } from 'react'
import type { ReviewState } from '../types'
import type { Action } from '../state/reviewReducer'
import { AssumptionTag, EditableText } from './ui'
import { PlusIcon, TrashIcon } from './icons'

export function ChecklistTab({ state, dispatch }: { state: ReviewState; dispatch: (a: Action) => void }) {
  const [draft, setDraft] = useState('')
  const items = state.review.deliverables
  const done = items.filter((d) => d.done).length

  const add = () => {
    dispatch({ type: 'add_check', text: draft })
    setDraft('')
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        What the client asked you to deliver, taken from their confirmed words.{' '}
        {items.length > 0 && (
          <span className="font-medium text-ink">
            {done} of {items.length} done
          </span>
        )}
      </p>

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-white p-6 text-center text-sm text-muted">
          The request names no clear deliverable yet. Ask the client, or add one below.
        </p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
          {items.map((d) => (
            <li key={d.id} className="group flex items-start gap-3 px-4 py-3">
              <input
                type="checkbox"
                checked={d.done}
                onChange={() => dispatch({ type: 'toggle_check', id: d.id })}
                aria-label={`Mark “${d.text}” as done`}
                className="mt-1 size-4 shrink-0 cursor-pointer accent-[var(--color-brand-600)]"
              />
              <div className={`min-w-0 flex-1 ${d.done ? 'text-muted line-through' : ''}`}>
                <EditableText value={d.text} label="deliverable" onSave={(text) => dispatch({ type: 'edit_check', id: d.id, text })} />
                {d.source === 'freelancer' && (
                  <div className="mt-1">
                    <AssumptionTag />
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => dispatch({ type: 'remove_check', id: d.id })}
                aria-label={`Remove “${d.text}”`}
                className="rounded p-1 text-muted opacity-50 hover:bg-miss-bg hover:text-miss group-hover:opacity-100 focus-visible:opacity-100"
              >
                <TrashIcon />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
        className="flex gap-2"
      >
        <label className="sr-only" htmlFor="new-deliverable">
          Add a deliverable
        </label>
        <input
          id="new-deliverable"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add a deliverable, e.g. Contact form"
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
