// FR-42: the Plan tab. Code suggests a way of working and a delivery plan from the review's own numbers.
// It is the freelancer's tool: marked "ALIGNORA suggestion", every part can be edited, reordered or deleted,
// and it never counts as the client's words or in Readiness.
import { useMemo, useState } from 'react'
import type { ReviewState } from '../types'
import type { Action } from '../state/reviewReducer'
import { buildPlan, METHOD_HOW, METHOD_LABEL, phaseRange, planToMarkdown, type Method, type PlanPhase } from '../lib/plan'
import { buildBrief } from '../lib/brief'
import { copyText } from '../lib/clipboard'
import { EditableText } from './ui'
import { CopyIcon, DownIcon, PlusIcon, SparkIcon, TrashIcon, UndoIcon, UpIcon, UserIcon } from './icons'

interface Props {
  state: ReviewState
  dispatch: (a: Action) => void
  onToast: (message: string) => void
}

const METHODS: Method[] = ['fixed', 'agile', 'design']
const input = 'rounded-md border border-line bg-white px-2 py-1.5 text-sm'
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

function YourChange() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-own-bg px-2 py-0.5 text-xs font-medium text-own">
      <UserIcon width={12} height={12} /> Your change
    </span>
  )
}

function AddTask({ phase, dispatch }: { phase: PlanPhase; dispatch: Props['dispatch'] }) {
  const [text, setText] = useState('')
  return (
    <form
      className="mt-2 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        dispatch({ type: 'plan_add_task', phaseId: phase.id, text })
        setText('')
      }}
    >
      <input
        aria-label={`New task in ${phase.title}`}
        placeholder="Add a task"
        value={text}
        onChange={(e) => setText(e.target.value)}
        className={`${input} min-w-0 flex-1`}
      />
      <button
        type="submit"
        disabled={!text.trim()}
        aria-label={`Add task to ${phase.title}`}
        className="inline-flex items-center gap-1 rounded-lg border border-line px-3 text-sm font-semibold hover:border-ink disabled:opacity-50"
      >
        <PlusIcon width={14} height={14} /> Add
      </button>
    </form>
  )
}

export function PlanTab({ state, dispatch, onToast }: Props) {
  const plan = useMemo(() => buildPlan(state), [state])
  const [newPhase, setNewPhase] = useState({ title: '', days: '' })
  const order = plan.phases.map((p) => p.id)
  const projectName = buildBrief(state).projectName

  const copy = async () => {
    const ok = await copyText(planToMarkdown(plan, projectName))
    onToast(ok ? 'Copied the delivery plan as Markdown.' : 'Copy failed: select the text and copy it manually.')
  }

  return (
    <div className="space-y-5">
      <p className="flex flex-wrap items-center gap-2 rounded-xl border border-brand-100 bg-brand-50/60 px-4 py-3 text-sm">
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-brand-700">
          <SparkIcon width={12} height={12} /> ALIGNORA suggestion
        </span>
        <span>
          Worked out by code from this review, not the client’s words. Change anything to fit how you work. It never
          changes the review or the readiness score.
        </span>
      </p>

      <section aria-label="Way of working" className="rounded-xl border border-line bg-white p-4">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">
          {plan.chosen ? 'Your way of working' : 'Suggested way of working'}
        </p>
        <p className="mt-1 font-display text-xl font-bold">{METHOD_LABEL[plan.method]}</p>
        <p className="mt-1 text-sm">{METHOD_HOW[plan.method]}</p>
        <p className="mt-3 text-sm font-semibold">Why</p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm" aria-label="Why this way of working">
          {plan.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <fieldset className="mt-4">
          <legend className="text-sm font-semibold">Way of working</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {METHODS.map((m) => (
              <label
                key={m}
                className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm ${plan.method === m ? 'border-ink bg-ink text-white' : 'border-line hover:border-ink'}`}
              >
                <input
                  type="radio"
                  name="plan-method"
                  className="sr-only"
                  checked={plan.method === m}
                  onChange={() => dispatch({ type: 'plan_set_method', method: m === plan.suggested ? null : m })}
                />
                {METHOD_LABEL[m]}
                {m === plan.suggested ? ' (suggested)' : ''}
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section
        aria-label="Timing"
        className={`rounded-xl border px-4 py-3 text-sm ${plan.timing.kind === 'deadline' ? 'border-ok-line bg-ok-bg' : 'border-line bg-white'}`}
      >
        <span
          className={`mr-2 rounded-full px-2 py-0.5 text-xs font-semibold ${plan.timing.kind === 'deadline' ? 'bg-white text-ok' : 'bg-warn-bg text-warn'}`}
        >
          {plan.timing.kind === 'deadline' ? 'Client’s deadline' : 'Estimate'}
        </span>
        {plan.timing.text}
        {plan.timing.warning && (
          <p role="alert" className="mt-2 rounded-md bg-warn-bg px-2 py-1.5 font-medium text-warn">
            {plan.timing.warning}
          </p>
        )}
      </section>

      <ol aria-label="Delivery plan" className="space-y-3">
        {plan.phases.map((p, k) => (
          <li key={p.id} aria-label={`Phase ${k + 1}: ${p.title}`} className="rounded-xl border border-line bg-white">
            <div className="flex flex-wrap items-start gap-x-3 gap-y-2 border-b border-line px-4 py-3">
              <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-canvas text-sm font-bold">{k + 1}</span>
              <div className="min-w-0 flex-1">
                <EditableText
                  value={p.title}
                  label={`phase ${p.title}`}
                  className="font-semibold"
                  onSave={(title) => dispatch({ type: 'plan_edit_phase', id: p.id, title })}
                />
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span>{phaseRange(p)}</span>
                  {plan.timing.kind === 'estimate' && <span>· estimate</span>}
                  {p.late && <span className="rounded-full bg-warn-bg px-2 py-0.5 font-semibold text-warn">After the deadline</span>}
                  {p.edited && <YourChange />}
                </p>
              </div>
              <label className="flex items-center gap-1.5 text-xs text-muted">
                <input
                  type="number"
                  min={0}
                  aria-label={`Days for ${p.title}`}
                  value={p.days}
                  onChange={(e) => dispatch({ type: 'plan_edit_phase', id: p.id, days: Number(e.target.value) })}
                  className={`${input} w-16 tabular-nums`}
                />
                days
              </label>
              <span className="flex gap-1">
                <button
                  type="button"
                  aria-label={`Move ${p.title} up`}
                  disabled={k === 0}
                  onClick={() => dispatch({ type: 'plan_move_phase', id: p.id, by: -1, order })}
                  className="rounded p-1.5 text-muted hover:text-ink disabled:opacity-30"
                >
                  <UpIcon width={16} height={16} />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${p.title} down`}
                  disabled={k === plan.phases.length - 1}
                  onClick={() => dispatch({ type: 'plan_move_phase', id: p.id, by: 1, order })}
                  className="rounded p-1.5 text-muted hover:text-ink disabled:opacity-30"
                >
                  <DownIcon width={16} height={16} />
                </button>
                <button
                  type="button"
                  aria-label={`Remove phase ${p.title}`}
                  onClick={() => dispatch({ type: 'plan_remove_phase', id: p.id })}
                  className="rounded p-1.5 text-muted hover:text-miss"
                >
                  <TrashIcon width={16} height={16} />
                </button>
              </span>
            </div>
            <div className="px-4 py-3">
              {p.tasks.length > 0 ? (
                <ul className="space-y-2" aria-label={`Tasks in ${p.title}`}>
                  {p.tasks.map((t) => (
                    <li key={t.id} className="flex items-start gap-2 text-sm">
                      <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full border border-muted" />
                      <span className="min-w-0 flex-1">
                        <EditableText value={t.text} label={`task ${t.text}`} onSave={(text) => dispatch({ type: 'plan_edit_task', id: t.id, text })} />
                        {(t.source || t.edited) && (
                          <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                            {t.source && <span>{t.source}</span>}
                            {t.edited && <YourChange />}
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove task ${t.text}`}
                        onClick={() => dispatch({ type: 'plan_remove_task', id: t.id })}
                        className="rounded p-1 text-muted hover:text-miss"
                      >
                        <TrashIcon width={14} height={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">No tasks yet.</p>
              )}
              {p.removedTasks.length > 0 && (
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                  Removed:
                  {p.removedTasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => dispatch({ type: 'plan_restore_task', id: t.id })}
                      className="inline-flex items-center gap-1 font-medium text-brand-600 hover:underline"
                    >
                      <UndoIcon width={12} height={12} /> Put back “{t.text}”
                    </button>
                  ))}
                </p>
              )}
              <AddTask phase={p} dispatch={dispatch} />
              <p className="mt-3 flex flex-wrap items-baseline gap-1.5 border-t border-dashed border-line pt-2 text-sm">
                <span className="font-semibold">Milestone:</span>
                <EditableText value={p.milestone} label={`milestone of ${p.title}`} onSave={(milestone) => dispatch({ type: 'plan_edit_phase', id: p.id, milestone })} />
              </p>
            </div>
          </li>
        ))}
      </ol>

      {plan.removedPhases.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          Removed phases:
          {plan.removedPhases.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => dispatch({ type: 'plan_restore_phase', id: p.id })}
              className="inline-flex items-center gap-1 font-medium text-brand-600 hover:underline"
            >
              <UndoIcon width={12} height={12} /> Put back “{p.title}”
            </button>
          ))}
        </p>
      )}

      <form
        aria-label="Add a phase"
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          dispatch({ type: 'plan_add_phase', title: newPhase.title, days: Number(newPhase.days) || 1 })
          setNewPhase({ title: '', days: '' })
        }}
      >
        <input
          aria-label="New phase name"
          placeholder="Add a phase, e.g. Training"
          value={newPhase.title}
          onChange={(e) => setNewPhase({ ...newPhase, title: e.target.value })}
          className={`${input} min-w-0 flex-1`}
        />
        <input
          type="number"
          min={1}
          aria-label="New phase days"
          placeholder="days"
          value={newPhase.days}
          onChange={(e) => setNewPhase({ ...newPhase, days: e.target.value })}
          className={`${input} w-20`}
        />
        <button
          type="submit"
          disabled={!newPhase.title.trim()}
          className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-semibold hover:border-ink disabled:opacity-50"
        >
          <PlusIcon width={14} height={14} /> Add phase
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-canvas px-4 py-3">
        <p className="font-display text-lg font-bold" aria-live="polite">
          About {plural(plan.totalDays, 'working day')}
          <span className="ml-2 text-sm font-medium text-muted">{plural(plan.phases.length, 'phase')}</span>
        </p>
        <span className="ml-auto flex flex-wrap items-center gap-3">
          {plan.edited && (
            <button type="button" onClick={() => dispatch({ type: 'plan_reset' })} className="text-xs font-medium text-brand-600 hover:underline">
              Undo all my changes
            </button>
          )}
          <button
            type="button"
            onClick={copy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold hover:border-ink"
          >
            <CopyIcon width={14} height={14} /> Copy as Markdown
          </button>
        </span>
      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm">
        <input
          type="checkbox"
          role="switch"
          checked={plan.inSrs}
          onChange={() => dispatch({ type: 'plan_toggle_srs' })}
          className="mt-0.5 size-4 accent-brand-600"
        />
        <span>
          <span className="font-semibold">Add this plan to the SRS</span>
          <span className="block text-muted">
            It appears in the Documents tab as “8. Delivery plan (ALIGNORA suggestion)”. The client’s Project Scope
            Document never includes it.
          </span>
        </span>
      </label>
    </div>
  )
}
