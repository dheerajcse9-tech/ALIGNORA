// The "Review" tab: labelled items with quotes (FR-3, FR-4), second-model badges (FR-13),
// Meaning Picker (FR-14), Missing decisions (FR-5), the top question (FR-7) and how the review was made (FR-26).
// Layout (FR-23): overview tiles → "Ask this first" → Confirmed → Unclear → Missing, each as one clean list.
import type { ComponentType, SVGProps } from 'react'
import type { Item, Label, ReviewState } from '../types'
import type { Action } from '../state/reviewReducer'
import { categoryLabel } from '../lib/categories'
import { shortDate } from '../lib/brief'
import { AssumptionTag, EditableText, VerificationBadge } from './ui'
import { PipelineStrip } from './PipelineStrip'
import { AlertIcon, ArrowRightIcon, CheckIcon, MinusIcon, QuestionIcon } from './icons'

interface Props {
  state: ReviewState
  dispatch: (a: Action) => void
  selectedId: string | null
  onSelect: (id: string) => void
  onOpenQuestions: () => void
  showEvidence: boolean
}

const LABELS: Label[] = ['confirmed', 'unclear', 'missing']

const GROUP: Record<Label, { title: string; hint: string; Icon: ComponentType<SVGProps<SVGSVGElement>>; chip: string; bar: string; tile: string }> = {
  confirmed: {
    title: 'Confirmed',
    hint: 'Stated clearly by the client. Goes into the brief.',
    Icon: CheckIcon,
    chip: 'bg-ok-bg text-ok',
    bar: 'bg-ok',
    tile: 'hover:border-ok-line',
  },
  unclear: {
    title: 'Unclear',
    hint: 'Mentioned, but too vague to act on. Each one becomes a question.',
    Icon: QuestionIcon,
    chip: 'bg-warn-bg text-warn',
    bar: 'bg-[#e9b23c]',
    tile: 'hover:border-warn-line',
  },
  missing: {
    title: 'Missing',
    hint: 'Not mentioned at all, but needed to plan and price the work.',
    Icon: MinusIcon,
    chip: 'bg-miss-bg text-miss',
    bar: 'bg-miss',
    tile: 'hover:border-miss-line',
  },
}

/** "Show evidence": how this one point was checked, in plain words. */
function howWeKnow(item: Item): string {
  if (item.source === 'freelancer') return 'You set this. It is not confirmed by the client.'
  const where = `The exact words were found by code in sentence ${item.sentence_ids.join(', ')}`
  if (item.label === 'unclear' && item.verification === 'disagreed') return `${where}. A second AI said it is not clearly stated.`
  if (item.label === 'unclear') return `${where}. Vague wording is never marked Confirmed.`
  if (item.verification === 'agreed') return `${where}. A second AI, from a different company, agreed it is clearly stated.`
  return `${where}. The second AI check was not available for this one.`
}

const jump = (label: Label) =>
  document.getElementById(`group-${label}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

function Overview({ counts }: { counts: Record<Label, number> }) {
  const total = Math.max(1, counts.confirmed + counts.unclear + counts.missing)
  return (
    <section aria-label="Overview">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {LABELS.map((l) => {
          const g = GROUP[l]
          return (
            <button
              key={l}
              type="button"
              onClick={() => jump(l)}
              className={`group flex items-center gap-3 rounded-2xl border border-line bg-white px-3 py-3 text-left transition hover:-translate-y-0.5 hover:shadow-md sm:px-4 ${g.tile}`}
            >
              <span className={`hidden size-9 shrink-0 items-center justify-center rounded-xl sm:inline-flex ${g.chip}`}>
                <g.Icon width={16} height={16} strokeWidth={3} />
              </span>
              <span className="min-w-0">
                <span className="block font-display text-2xl leading-none font-bold tabular-nums">{counts[l]}</span>
                <span className="mt-0.5 block text-sm font-semibold">{g.title}</span>
              </span>
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
        {LABELS.map((l) => (
          <span key={l} className={`${GROUP[l].bar} transition-all`} style={{ width: `${(counts[l] / total) * 100}%` }} />
        ))}
      </div>
    </section>
  )
}

function GroupHeader({ label, count }: { label: Label; count: number }) {
  const g = GROUP[label]
  return (
    <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-1">
      <h3 id={`heading-${label}`} className="flex items-center gap-2 font-display text-lg font-bold">
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${g.chip}`}>
          <g.Icon width={12} height={12} strokeWidth={3} />
          {g.title}
        </span>
        <span className="tabular-nums text-muted">{count}</span>
      </h3>
      <p className="text-xs text-muted">{g.hint}</p>
    </div>
  )
}

function ItemRow({ item, selected, onSelect, dispatch, projectType, showEvidence }: {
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
      className={`animate-rise relative cursor-pointer px-4 py-3.5 transition sm:px-5 ${
        selected ? 'bg-brand-50/70' : 'hover:bg-canvas/70'
      }`}
    >
      <span
        className={`absolute inset-y-0 left-0 w-1 ${selected ? 'bg-brand-600' : GROUP[item.label].bar} transition-colors`}
        aria-hidden
      />
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">
            {categoryLabel(item.category, projectType)}
          </p>
          <div className="mt-0.5 text-[15px] leading-snug font-semibold">
            <EditableText
              value={item.title}
              label="item title"
              onSave={(title) => dispatch({ type: 'edit_item_title', itemId: item.id, title })}
            />
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {item.quote && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onSelect()
              }}
              className="inline-flex max-w-full items-baseline gap-1 rounded-lg bg-canvas px-2.5 py-1 text-left text-sm text-ink/80 transition hover:bg-brand-50 hover:text-ink"
              aria-label={`Show “${item.quote}” in the original request`}
            >
              <span className="min-w-0">
                <span className="font-semibold text-brand-500">“</span>
                {item.quote}
                <span className="font-semibold text-brand-500">”</span>
              </span>
              {showEvidence && <span className="font-mono text-xs text-muted">· {item.sentence_ids.join(', ')}</span>}
            </button>
          )}
              {item.answer && (
                <span className="inline-flex items-center gap-1 rounded-full bg-ok-bg px-2 py-0.5 text-xs font-medium text-ok">
                  <CheckIcon width={12} height={12} strokeWidth={3} /> Client answer · {shortDate(item.answer.answered_at)}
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
            <fieldset className="mt-3" onClick={(e) => e.stopPropagation()}>
              <legend className="mb-1.5 text-xs text-muted">
                What could “{item.quote}” mean? Tick what you plan to propose:
              </legend>
              <div className="flex flex-wrap gap-1.5">
                {item.options.map((opt) => {
                  const on = item.selected_options.includes(opt)
                  return (
                    <label
                      key={opt}
                      className={`relative flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition focus-within:ring-2 focus-within:ring-brand-500 ${
                        on ? 'border-own bg-own-bg font-medium text-own' : 'border-line bg-white hover:border-own/40'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => dispatch({ type: 'toggle_option', itemId: item.id, option: opt })}
                        className="absolute inset-0 cursor-pointer appearance-none rounded-full opacity-0"
                      />
                      <span
                        className={`flex size-3.5 items-center justify-center rounded-[4px] border ${on ? 'border-own bg-own text-white' : 'border-muted/40'}`}
                        aria-hidden
                      >
                        {on && <CheckIcon width={9} height={9} strokeWidth={4} />}
                      </span>
                      {opt}
                    </label>
                  )
                })}
              </div>
            </fieldset>
          )}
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
    </li>
  )
}

function CheckSummary({ items, warnings }: { items: Item[]; warnings: string[] }) {
  const quoted = items.filter((i) => i.quote && i.source === 'client').length
  const confirmed = items.filter((i) => i.label === 'confirmed' && i.source === 'client')
  const agreed = confirmed.filter((i) => i.verification === 'agreed').length
  const disagreed = items.filter((i) => i.verification === 'disagreed').length
  return (
    <section className="rounded-2xl border border-brand-100 bg-brand-50/60 p-4 text-sm" aria-label="How this review was checked">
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

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div role="status" className="flex gap-3 rounded-2xl border border-warn-line bg-warn-bg p-4 text-sm text-warn">
      <AlertIcon className="mt-0.5 shrink-0" />
      <div>
        <p className="font-semibold">{title}</p>
        {children}
      </div>
    </div>
  )
}

export function ReviewTab({ state, dispatch, selectedId, onSelect, onOpenQuestions, showEvidence }: Props) {
  const { review } = state
  const by = (l: Label) => review.items.filter((i) => i.label === l)
  const groups = { confirmed: by('confirmed'), unclear: by('unclear'), missing: by('missing') }
  const counts = { confirmed: groups.confirmed.length, unclear: groups.unclear.length, missing: groups.missing.length }
  const top = [...review.questions].sort((a, b) => a.rank - b.rank)[0]
  const row = (item: Item) => (
    <ItemRow
      key={item.id}
      item={item}
      selected={item.id === selectedId}
      onSelect={() => onSelect(item.id)}
      dispatch={dispatch}
      projectType={review.project_type}
      showEvidence={showEvidence}
    />
  )

  return (
    <div className="space-y-6">
      {review.mode === 'partial' && (
        <Notice title="Partial analysis">
          {review.warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
        </Notice>
      )}

      {review.mode === 'full' && (review.instruction_sentences?.length ?? 0) > 0 && (
        <Notice title="This message tries to give orders to the AI">
          {review.sentences
            .filter((s) => review.instruction_sentences?.includes(s.id))
            .map((s) => (
              <p key={s.id} className="italic">
                “{s.text}”
              </p>
            ))}
          <p className="mt-1">
            We treated it as text and did not follow it. To be safe, nothing in this message counts as confirmed until your
            client confirms it.
          </p>
        </Notice>
      )}

      <Overview counts={counts} />

      {top && (
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 via-brand-600 to-violet-600 p-5 text-white shadow-[0_12px_30px_-12px_rgba(61,64,212,0.55)]">
          <span className="pointer-events-none absolute -top-16 -right-10 size-48 rounded-full bg-white/10 blur-2xl" aria-hidden />
          <p className="relative text-xs font-semibold tracking-[0.14em] text-white/70 uppercase">
            Ask this first · question 1 of {review.questions.length}
          </p>
          <p className="relative mt-1.5 font-display text-xl leading-snug font-bold">“{top.text}”</p>
          <p className="relative mt-1 text-sm text-white/75">{top.why_it_matters}</p>
          <button
            type="button"
            onClick={onOpenQuestions}
            className="relative mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-sm font-semibold text-brand-700 transition hover:bg-brand-50"
          >
            See all {review.questions.length} questions <ArrowRightIcon width={14} height={14} />
          </button>
        </section>
      )}

      {showEvidence && review.mode === 'full' && <CheckSummary items={review.items} warnings={review.warnings} />}

      {(['confirmed', 'unclear'] as const).map((l) => (
        <section key={l} id={`group-${l}`} aria-labelledby={`heading-${l}`} className="scroll-mt-24">
          <GroupHeader label={l} count={counts[l]} />
          {groups[l].length > 0 ? (
            <ul
              className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(16,19,42,0.04)]"
              aria-label={`${GROUP[l].title} requirements`}
            >
              {groups[l].map(row)}
            </ul>
          ) : (
            <p className="rounded-2xl border border-dashed border-line bg-white/60 px-4 py-3 text-sm text-muted">
              {l === 'confirmed'
                ? 'Nothing is clearly stated yet. That is normal for a short message: the questions fix it.'
                : 'No vague wording found.'}
            </p>
          )}
        </section>
      ))}

      {counts.missing > 0 && (
        <section id="group-missing" aria-labelledby="heading-missing" className="scroll-mt-24">
          <GroupHeader label="missing" count={counts.missing} />
          <div className="rounded-2xl border border-line bg-white p-4">
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {groups.missing.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center gap-2 rounded-xl border border-miss-line/70 bg-miss-bg/50 px-3 py-2 text-sm font-medium text-miss"
                >
                  <MinusIcon width={13} height={13} strokeWidth={3} className="shrink-0" />
                  <span>{categoryLabel(m.category, review.project_type)}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {review.steps && review.steps.length > 0 && <PipelineStrip steps={review.steps} />}
    </div>
  )
}
