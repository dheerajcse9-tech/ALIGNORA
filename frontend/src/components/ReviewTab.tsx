// The "Review" tab: labelled items with quotes (FR-3, FR-4), second-model badges (FR-13),
// Meaning Picker (FR-14), Missing decisions (FR-5), the top question (FR-7) and how the review was made (FR-26).
// Layout (FR-23): one summary card (verdict, counts, first question) → Confirmed → Unclear → Missing.
// Calm by design: colour only as small dots and thin lines; the words always carry the meaning.
import { useMemo } from 'react'
import type { Item, Label, Review, ReviewState } from '../types'
import type { Action } from '../state/reviewReducer'
import { categoryLabel } from '../lib/categories'
import { shortDate } from '../lib/brief'
import { computeReadiness } from '../lib/readiness'
import { AssumptionTag, EditableText, ReadinessRing, VerificationBadge } from './ui'
import { PipelineStrip } from './PipelineStrip'
import { ConflictsPanel } from './ConflictsPanel'
import { AlertIcon, ArrowRightIcon, CheckIcon } from './icons'
import { checkDeadline, fullDate, type DateCheck } from '../lib/dates'

interface Props {
  state: ReviewState
  dispatch: (a: Action) => void
  selectedId: string | null
  onSelect: (id: string) => void
  onOpenQuestions: () => void
  showEvidence: boolean
}

const LABELS: Label[] = ['confirmed', 'unclear', 'missing']

// Colour only marks meaning (a small dot or a thin line); the words always say it too (NFR-9).
const GROUP: Record<Label, { title: string; short: string; hint: string; dot: string; quote: string }> = {
  confirmed: {
    title: 'Confirmed',
    short: 'Clearly said',
    hint: 'The client said this clearly. It goes into the brief.',
    dot: 'bg-ok',
    quote: 'border-ok-line',
  },
  unclear: {
    title: 'Unclear',
    short: 'Too vague',
    hint: 'The client mentioned it, but too vaguely to build or price it. Each one becomes a question.',
    dot: 'bg-[#e0a526]',
    quote: 'border-warn-line',
  },
  missing: {
    title: 'Missing',
    short: 'Not mentioned',
    hint: 'Not mentioned at all, but needed to plan and price the work. Each one becomes a question.',
    dot: 'bg-miss',
    quote: 'border-miss-line',
  },
}

const Dot = ({ label }: { label: Label }) => <span className={`size-2.5 shrink-0 rounded-full ${GROUP[label].dot}`} aria-hidden />

/** "Show evidence": how this one point was checked, in plain words. */
function howWeKnow(item: Item): string {
  if (item.source === 'freelancer') return 'You set this. It is not confirmed by the client.'
  const part = item.part_of ? ` (one of several features in “${item.part_of}”)` : ''
  const where = `The exact words were found by code in sentence ${item.sentence_ids.join(', ')}${part}`
  if (item.label === 'unclear' && item.verification === 'disagreed') return `${where}. A second AI said it is not clearly stated.`
  if (item.label === 'unclear') return `${where}. Vague wording is never marked Confirmed.`
  if (item.verification === 'agreed') return `${where}. A second AI, from a different company, agreed it is clearly stated.`
  return `${where}. The second AI check was not available for this one.`
}

const jump = (label: Label) =>
  document.getElementById(`group-${label}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

const andList = (words: string[]) =>
  words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : (words[0] ?? '')

/** FR-15 + FR-7: one calm card with the verdict, the three counts and the first question to ask. */
function Summary({ review, counts, onOpenQuestions }: { review: Review; counts: Record<Label, number>; onOpenQuestions: () => void }) {
  const r = computeReadiness(review.items)
  const missing = r.blocking.map((c) => categoryLabel(c, review.project_type).toLowerCase())
  const top = [...review.questions].sort((a, b) => a.rank - b.rank)[0]
  const clashes = (review.conflicts ?? []).filter((c) => c.status === 'open').length
  const hold = missing.length > 0 || clashes > 0
  return (
    <section aria-label="Summary" className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_1px_3px_rgba(16,19,42,0.05)]">
      <div className="flex items-center gap-4 p-5">
        <ReadinessRing percent={r.percent} size={64} label={`${r.settled} of ${r.total} key decisions confirmed by the client`} />
        <div className="min-w-0">
          <h2 className="font-display text-xl leading-tight font-bold">{hold ? 'Don’t quote yet' : 'Ready to quote'}</h2>
          <p className="mt-1 text-[15px] leading-snug text-muted">
            {missing.length ? (
              <>
                <span className="font-medium text-ink">
                  {missing.length} must-know decision{missing.length > 1 ? 's are' : ' is'} missing: {andList(missing)}.
                </span>{' '}
              </>
            ) : (
              'No must-know decision is missing. '
            )}
            {clashes > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => document.getElementById('group-conflicts')?.scrollIntoView({ behavior: 'smooth' })}
                  className="font-medium text-miss hover:underline"
                >
                  {clashes} pair{clashes > 1 ? 's' : ''} of statements contradict each other.
                </button>{' '}
              </>
            )}
            The client has settled {r.settled} of {r.total} key decisions.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 border-t border-line">
        {LABELS.map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => jump(l)}
            className="border-l border-line px-4 py-3 text-left transition first:border-l-0 hover:bg-canvas sm:px-5"
          >
            <span className="flex items-center gap-2">
              <Dot label={l} />
              <span className="font-display text-2xl leading-none font-bold tabular-nums">{counts[l]}</span>
            </span>
            <span className="mt-1 block text-sm font-semibold">{GROUP[l].title}</span>
            <span className="block text-xs text-muted">{GROUP[l].short}</span>
          </button>
        ))}
      </div>

      {top && (
        <div className="border-t border-line bg-brand-50/50 px-5 py-4">
          <p className="text-xs font-semibold text-brand-700">Ask your client first</p>
          <p className="mt-1 text-[17px] leading-snug font-semibold">“{top.text}”</p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p className="text-sm text-muted">{top.why_it_matters}</p>
            <button
              type="button"
              onClick={onOpenQuestions}
              className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline"
            >
              See all {review.questions.length} questions <ArrowRightIcon width={14} height={14} />
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

function GroupHeader({ label, count }: { label: Label; count: number }) {
  return (
    <div className="mb-3 px-1">
      <h3 id={`heading-${label}`} className="flex items-center gap-2.5 font-display text-lg font-bold">
        <Dot label={label} />
        {GROUP[label].title}
        <span className="font-sans text-sm font-semibold text-muted tabular-nums">{count}</span>
      </h3>
      <p className="mt-0.5 text-sm text-muted">{GROUP[label].hint}</p>
    </div>
  )
}

/** FR-44: the calendar date code read from a client-confirmed deadline, and its warnings (labels never change). */
function DateLine({ check }: { check: DateCheck }) {
  return (
    <div className="mt-2 text-sm" data-testid="deadline-date">
      <p className="text-ink">
        <span className="font-semibold">{fullDate(check.date)}</span>
        <span className="text-muted">
          {check.relative ? ' · counted from today, read by code' : ' · read by code from the client’s words'}
        </span>
      </p>
      {check.warnings.map((w) => (
        <p key={w} className="mt-1 flex items-start gap-1.5 text-warn">
          <AlertIcon width={14} height={14} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            <span className="sr-only">Warning: </span>
            {w}
          </span>
        </p>
      ))}
    </div>
  )
}

function ItemRow({ item, selected, onSelect, dispatch, projectType, showEvidence, dateCheck }: {
  item: Item
  dateCheck?: DateCheck | null
  selected: boolean
  showEvidence: boolean
  onSelect: () => void
  dispatch: Props['dispatch']
  projectType: ReviewState['review']['project_type']
}) {
  const facts = item.answer || item.verification !== 'not_checked' || item.source === 'freelancer'
  // Titles made by code for vague points look like `Style: “easy to use”`. The quote is shown right below,
  // so show just "Style" (the full title is still what gets edited and copied).
  const made = /^([^:“]+): “(.+)”$/.exec(item.title)
  const shortTitle = made && made[2] === item.quote ? made[1] : null
  return (
    <li
      onClick={onSelect}
      className={`relative cursor-pointer px-5 py-4 transition ${selected ? 'bg-brand-50/60' : 'hover:bg-canvas/60'}`}
    >
      {selected && <span className="absolute inset-y-0 left-0 w-[3px] bg-brand-600" aria-hidden />}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {!shortTitle && <p className="text-xs font-medium text-muted">{categoryLabel(item.category, projectType)}</p>}
          <div className={`${shortTitle ? '' : 'mt-0.5 '}text-base leading-snug font-semibold`}>
            <EditableText
              value={item.title}
              label="item title"
              onSave={(title) => dispatch({ type: 'edit_item_title', itemId: item.id, title })}
            >
              {shortTitle ?? undefined}
            </EditableText>
          </div>
        </div>
        <label
          className="relative shrink-0 cursor-pointer rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap text-muted transition hover:bg-canvas hover:text-ink focus-within:ring-2 focus-within:ring-brand-500"
          onClick={(e) => e.stopPropagation()}
        >
          Change label ▾
          <select
            value={item.label}
            aria-label={`Change label for ${item.title}`}
            onChange={(e) => dispatch({ type: 'set_label', itemId: item.id, label: e.target.value as Label })}
            className="absolute inset-0 cursor-pointer opacity-0"
          >
            {LABELS.map((l) => (
              <option key={l} value={l}>
                {GROUP[l].title}
              </option>
            ))}
          </select>
        </label>
      </div>

      {item.quote && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onSelect()
          }}
          className={`mt-2 block max-w-full border-l-2 pl-3 text-left text-[15px] leading-relaxed text-ink/70 italic transition hover:text-ink ${GROUP[item.label].quote}`}
          aria-label={`Show “${item.quote}” in the original request`}
        >
          “{item.quote}”
          {showEvidence && <span className="ml-1.5 font-mono text-xs not-italic text-muted">· {item.sentence_ids.join(', ')}</span>}
        </button>
      )}

      {facts && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          {item.answer && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-ok">
              <CheckIcon width={12} height={12} strokeWidth={3} /> Client answer · {shortDate(item.answer.answered_at)}
            </span>
          )}
          <VerificationBadge item={item} />
          {item.source === 'freelancer' && <AssumptionTag />}
        </div>
      )}

      {dateCheck && <DateLine check={dateCheck} />}
      {item.note && !(item.decision && item.answer) && <p className="mt-2 text-sm text-muted">{item.note}</p>}
      {showEvidence && item.quote && (
        <p className="mt-2 rounded-lg bg-canvas px-3 py-2 text-xs text-muted">
          <span className="font-semibold text-ink">How we know: </span>
          {howWeKnow(item)}
        </p>
      )}

      {item.options.length > 0 && (
        <fieldset className="mt-3" onClick={(e) => e.stopPropagation()}>
          <legend className="mb-2 text-sm text-muted">
            What could “{item.quote}” mean? Tick what you’ll offer the client:
          </legend>
          <div className="flex flex-wrap gap-2">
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
        <li>Missing points and follow-up decisions come from fixed checklists in code, not from the AI.</li>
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
  const gaps = groups.missing.filter((i) => !i.decision)
  const followUps = groups.missing.filter((i) => i.decision)
  const counts = { confirmed: groups.confirmed.length, unclear: groups.unclear.length, missing: groups.missing.length }
  const deadline = useMemo(() => checkDeadline(review), [review])
  const row = (item: Item) => (
    <ItemRow
      key={item.id}
      item={item}
      dateCheck={deadline?.itemId === item.id ? deadline : null}
      selected={item.id === selectedId}
      onSelect={() => onSelect(item.id)}
      dispatch={dispatch}
      projectType={review.project_type}
      showEvidence={showEvidence}
    />
  )

  return (
    <div className="space-y-8">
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

      <Summary review={review} counts={counts} onOpenQuestions={onOpenQuestions} />

      {showEvidence && review.mode === 'full' && <CheckSummary items={review.items} warnings={review.warnings} />}

      <ConflictsPanel review={review} selectedId={selectedId} onSelect={onSelect} dispatch={dispatch} />

      {(['confirmed', 'unclear'] as const).map((l) => (
        <section key={l} id={`group-${l}`} aria-labelledby={`heading-${l}`} className="scroll-mt-24">
          <GroupHeader label={l} count={counts[l]} />
          {groups[l].length > 0 ? (
            <ul
              className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white shadow-[0_1px_3px_rgba(16,19,42,0.05)]"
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
          {gaps.length > 0 && (
            <ul className="grid gap-2 sm:grid-cols-2" aria-label="Missing decisions">
              {gaps.map((m) => (
                <li key={m.id} className="flex items-center gap-2.5 rounded-xl border border-line bg-white px-4 py-2.5 text-[15px] font-medium">
                  <Dot label="missing" />
                  {categoryLabel(m.category, review.project_type)}
                </li>
              ))}
            </ul>
          )}
          {followUps.length > 0 && (
            <div className="mt-5">
              <h4 className="font-semibold">Follow-up decisions</h4>
              <p className="mt-0.5 text-sm text-muted">
                The client asked for these features, and each one needs a few more decisions. ALIGNORA added these from a
                checklist; the client did not say them.
              </p>
              <ul
                className="mt-2.5 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white"
                aria-label="Follow-up decisions"
              >
                {followUps.map((f) => (
                  <li key={f.id} className={`px-4 py-3 ${f.id === selectedId ? 'bg-brand-50/60' : ''}`}>
                    <p className="flex items-center gap-2.5 text-[15px] font-medium">
                      <Dot label="missing" />
                      {f.title}
                    </p>
                    {f.because && (
                      <button
                        type="button"
                        onClick={() => onSelect(f.id)}
                        aria-label={`Show “${f.because.quote}” in the original request`}
                        className="mt-1 ml-5 text-left text-sm text-muted hover:text-ink"
                      >
                        Because the client asked for <span className="italic">“{f.because.quote}”</span>
                        {showEvidence && <span className="ml-1.5 font-mono text-xs not-italic">· {f.because.sentence_ids.join(', ')}</span>}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {review.steps && review.steps.length > 0 && <PipelineStrip steps={review.steps} />}
    </div>
  )
}
