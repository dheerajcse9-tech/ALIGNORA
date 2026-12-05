// The "Review" tab: labelled items with quotes (FR-3, FR-4), second-model badges (FR-13),
// Meaning Picker (FR-14), Missing decisions (FR-5) and the top question (FR-7).
import type { Item, Label, ReviewState } from '../types'
import type { Action } from '../state/reviewReducer'
import { categoryLabel } from '../lib/categories'
import { shortDate } from '../lib/brief'
import { AssumptionTag, EditableText, LabelBadge, VerificationBadge } from './ui'
import { AlertIcon } from './icons'

interface Props {
  state: ReviewState
  dispatch: (a: Action) => void
  selectedId: string | null
  onSelect: (id: string) => void
  onOpenQuestions: () => void
  showEvidence: boolean
}

const LABELS: Label[] = ['confirmed', 'unclear', 'missing']

/** "Show evidence": how this one point was checked, in plain words. */
function howWeKnow(item: Item): string {
  if (item.source === 'freelancer') return 'You set this. It is not confirmed by the client.'
  const where = `The exact words were found by code in sentence ${item.sentence_ids.join(', ')}`
  if (item.label === 'unclear' && item.verification === 'disagreed') return `${where}. A second AI said it is not clearly stated.`
  if (item.label === 'unclear') return `${where}. Vague wording is never marked Confirmed.`
  if (item.verification === 'agreed') return `${where}. A second AI, from a different company, agreed it is clearly stated.`
  return `${where}. The second AI check was not available for this one.`
}

function ItemCard({ item, selected, onSelect, dispatch, projectType, showEvidence }: {
  item: Item
  selected: boolean
  showEvidence: boolean
  onSelect: () => void
  dispatch: Props['dispatch']
  projectType: ReviewState['review']['project_type']
}) {
  return (
    <li
      onClick={onSelect}
      className={`animate-rise cursor-pointer rounded-xl border bg-white px-4 py-3.5 transition ${
        selected ? 'border-brand-600 ring-2 ring-brand-100' : 'border-line hover:border-brand-100'
      }`}
    >
      <div className="flex items-start gap-3">
        <LabelBadge label={item.label} />
        <div className="min-w-0 flex-1 font-semibold leading-snug">
          <EditableText
            value={item.title}
            label="item title"
            onSave={(title) => dispatch({ type: 'edit_item_title', itemId: item.id, title })}
          />
        </div>
        <label
          className="relative shrink-0 cursor-pointer rounded-md px-1.5 py-0.5 text-xs text-muted hover:bg-canvas hover:text-ink focus-within:ring-2 focus-within:ring-brand-500"
          onClick={(e) => e.stopPropagation()}
        >
          Relabel ▾
          <select
            value={item.label}
            aria-label={`Change label for ${item.title}`}
            onChange={(e) => dispatch({ type: 'set_label', itemId: item.id, label: e.target.value as Label })}
            className="absolute inset-0 cursor-pointer opacity-0"
          >
            {LABELS.map((l) => (
              <option key={l} value={l}>
                {l[0].toUpperCase() + l.slice(1)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
        <span className="text-xs font-medium tracking-wide text-muted uppercase">{categoryLabel(item.category, projectType)}</span>
        {item.quote && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onSelect()
            }}
            className="rounded text-left text-muted hover:text-ink"
            aria-label={`Show “${item.quote}” in the original request`}
          >
            · “{item.quote}”
            {showEvidence && <span className="font-mono text-xs"> · {item.sentence_ids.join(', ')}</span>}
          </button>
        )}
        {item.answer && (
          <span className="inline-flex items-center gap-1 rounded-full bg-ok-bg px-2 py-0.5 text-xs font-medium text-ok">
            Client answer · {shortDate(item.answer.answered_at)}
          </span>
        )}
        <VerificationBadge item={item} />
        {item.source === 'freelancer' && <AssumptionTag />}
      </div>

      {item.note && <p className="mt-2 text-sm text-muted">{item.note}</p>}
      {showEvidence && item.quote && (
        <p className="mt-2 border-l-2 border-brand-100 pl-2.5 text-xs text-muted">
          <span className="font-semibold text-ink">How we know: </span>
          {howWeKnow(item)}
        </p>
      )}

      {item.options.length > 0 && (
        <fieldset className="mt-2.5" onClick={(e) => e.stopPropagation()}>
          <legend className="mb-1.5 text-xs text-muted">
            What could “{item.quote}” mean? Tick what you plan to propose:
          </legend>
          <div className="flex flex-wrap gap-2">
            {item.options.map((opt) => {
              const on = item.selected_options.includes(opt)
              return (
                <label
                  key={opt}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-sm transition ${
                    on ? 'border-own bg-own-bg text-own' : 'border-line bg-white hover:border-muted/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => dispatch({ type: 'toggle_option', itemId: item.id, option: opt })}
                    className="accent-[var(--color-own)]"
                  />
                  {opt}
                </label>
              )
            })}
          </div>
        </fieldset>
      )}
    </li>
  )
}

function CheckSummary({ items, warnings }: { items: Item[]; warnings: string[] }) {
  const quoted = items.filter((i) => i.quote && i.source === 'client').length
  const confirmed = items.filter((i) => i.label === 'confirmed' && i.source === 'client')
  const agreed = confirmed.filter((i) => i.verification === 'agreed').length
  const disagreed = items.filter((i) => i.verification === 'disagreed').length
  return (
    <section className="rounded-xl border border-brand-100 bg-brand-50/60 p-4 text-sm" aria-label="How this review was checked">
      <p className="font-semibold">How this review was checked</p>
      <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-muted">
        <li>{quoted} points quote the client’s exact words, and code confirmed each quote is in the message.</li>
        <li>
          {agreed} of {confirmed.length} confirmed points were also confirmed by a second AI from a different company
          {disagreed > 0 && `; ${disagreed} it disagreed with were moved to Unclear`}.
        </li>
        <li>Missing points come from a fixed checklist for this type of project, not from the AI.</li>
        {warnings.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
    </section>
  )
}

export function ReviewTab({ state, dispatch, selectedId, onSelect, onOpenQuestions, showEvidence }: Props) {
  const { review } = state
  const stated = review.items.filter((i) => i.label !== 'missing')
  const missing = review.items.filter((i) => i.label === 'missing')
  const top = [...review.questions].sort((a, b) => a.rank - b.rank)[0]

  return (
    <div className="space-y-4">
      {review.mode === 'partial' && (
        <div role="status" className="flex gap-2 rounded-xl border border-warn-line bg-warn-bg p-3 text-sm text-warn">
          <AlertIcon className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Partial analysis</p>
            {review.warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
          </div>
        </div>
      )}

      {review.mode === 'full' && (review.instruction_sentences?.length ?? 0) > 0 && (
        <div role="status" className="flex gap-2 rounded-xl border border-warn-line bg-warn-bg p-3 text-sm text-warn">
          <AlertIcon className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">This message tries to give orders to the AI</p>
            {review.sentences
              .filter((s) => review.instruction_sentences?.includes(s.id))
              .map((s) => (
                <p key={s.id} className="italic">
                  “{s.text}”
                </p>
              ))}
            <p className="mt-1">
              We treated it as text and did not follow it. To be safe, nothing in this message counts as confirmed until
              your client confirms it.
            </p>
          </div>
        </div>
      )}

      {showEvidence && review.mode === 'full' && <CheckSummary items={review.items} warnings={review.warnings} />}

      {stated.length > 0 && (
        <ul className="space-y-3" aria-label="Stated requirements">
          {stated.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              selected={item.id === selectedId}
              onSelect={() => onSelect(item.id)}
              dispatch={dispatch}
              projectType={review.project_type}
              showEvidence={showEvidence}
            />
          ))}
        </ul>
      )}

      {missing.length > 0 && (
        <section className="rounded-xl border border-line bg-white p-4" aria-labelledby="missing-heading">
          <div className="flex items-center gap-3">
            <LabelBadge label="missing" />
            <h3 id="missing-heading" className="font-semibold">
              Not mentioned at all · {missing.length}
            </h3>
          </div>
          <p className="mt-1 text-sm text-muted">Needed to plan and price the work. Each one becomes a question.</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {missing.map((m) => (
              <li key={m.id} className="rounded-lg border border-miss-line bg-miss-bg/60 px-2.5 py-1 text-sm text-miss">
                {categoryLabel(m.category, review.project_type)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {top && (
        <section className="rounded-xl bg-[#eceef5] p-4">
          <p className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">
            Top question · ranked 1 of {review.questions.length}
          </p>
          <p className="mt-1 font-semibold">“{top.text}”</p>
          <p className="mt-0.5 text-sm text-muted">{top.why_it_matters}</p>
          <button type="button" onClick={onOpenQuestions} className="mt-2 text-sm font-semibold text-brand-600 hover:underline">
            See all {review.questions.length} questions →
          </button>
        </section>
      )}
    </div>
  )
}
