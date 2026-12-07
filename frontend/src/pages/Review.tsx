// The main review screen (deck slide 11): readiness + copy in the header,
// original request on the left, tabs on the right.
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { ProjectType, ReviewState } from '../types'
import type { Action } from '../state/reviewReducer'
import { computeReadiness } from '../lib/readiness'
import { briefToMarkdown, questionsToMarkdown } from '../lib/markdown'
import { categoryLabel, PROJECT_TYPE_LABEL } from '../lib/categories'
import { OriginalRequest } from '../components/OriginalRequest'
import { ReviewTab } from '../components/ReviewTab'
import { BriefTab } from '../components/BriefTab'
import { ChecklistTab } from '../components/ChecklistTab'
import { QuestionsTab } from '../components/QuestionsTab'
import { Logo, Toast } from '../components/ui'
import { useTitle } from '../lib/useTitle'
import { copyText } from '../lib/clipboard'
import { ArrowLeftIcon, CopyIcon } from '../components/icons'

export type Tab = 'review' | 'brief' | 'checklist' | 'questions'

interface Props {
  state: ReviewState
  dispatch: (a: Action) => void
  onNew: () => void
  /** Extra controls in the header: "Save to my work" for guests, save status + project status when saved. */
  toolbar?: ReactNode
  /** Passed to the Questions tab (FR-17). */
  questionsExtra?: Pick<React.ComponentProps<typeof QuestionsTab>, 'client' | 'hint'>
  /** Open a tab first, e.g. Questions when the client has answered. */
  initialTab?: Tab
}

function Readiness({ state }: { state: ReviewState }) {
  const r = computeReadiness(state.review.items)
  const pt = state.review.project_type
  const color = r.percent >= 80 ? 'bg-ok' : r.percent >= 50 ? 'bg-warn-line' : 'bg-[#c2580e]'
  return (
    <div className="order-3 flex min-w-0 basis-full flex-wrap items-center gap-x-3 gap-y-1 lg:order-none lg:flex-1 lg:basis-auto">
      <span className="text-sm font-semibold whitespace-nowrap">Readiness {r.percent}%</span>
      <div
        className="h-2 w-28 overflow-hidden rounded-full bg-line sm:w-36"
        role="progressbar"
        aria-valuenow={r.percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${r.settled} of ${r.total} key decisions confirmed by the client`}
      >
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${Math.max(r.percent, 3)}%` }} />
      </div>
      <span className="text-sm text-muted">
        {r.settled} of {r.total} confirmed
      </span>
      {r.blocking.length > 0 ? (
        <span className="text-sm font-medium text-miss" title={r.blocking.map((c) => categoryLabel(c, pt)).join(', ')}>
          {r.blocking.length} blocking decision{r.blocking.length > 1 ? 's' : ''} missing
          <span className="hidden xl:inline"> ({r.blocking.map((c) => categoryLabel(c, pt).toLowerCase()).join(', ')})</span>
          {' · '}don’t quote yet
        </span>
      ) : (
        <span className="text-sm font-medium text-ok">No blocking decisions left · safe to quote</span>
      )}
    </div>
  )
}

const EVIDENCE_KEY = 'alignora:show-evidence'

/** FR-23: simple view by default; "Show evidence" adds sentence numbers and how each point was checked. */
function EvidenceSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="inline-flex items-center gap-2 rounded-md text-xs font-medium text-muted hover:text-ink"
      title="Show sentence numbers and how each point was checked"
    >
      <span className={`relative h-4 w-7 rounded-full transition ${on ? 'bg-brand-600' : 'bg-line'}`}>
        <span className={`absolute top-0.5 size-3 rounded-full bg-white shadow transition-all ${on ? 'left-3.5' : 'left-0.5'}`} />
      </span>
      Show evidence
    </button>
  )
}

export function Review({ state, dispatch, onNew, toolbar, questionsExtra, initialTab = 'review' }: Props) {
  useTitle(`${state.review.project_name} · ALIGNORA`)
  const [tab, setTab] = useState<Tab>(initialTab)
  const [showEvidence, setShowEvidence] = useState(() => localStorage.getItem(EVIDENCE_KEY) === '1')
  useEffect(() => localStorage.setItem(EVIDENCE_KEY, showEvidence ? '1' : '0'), [showEvidence])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const select = (id: string) => {
    setSelectedId(id)
    setTab('review')
  }

  const copy = async (what: 'brief' | 'questions') => {
    const ok = await copyText(what === 'brief' ? briefToMarkdown(state) : questionsToMarkdown(state))
    setToast(ok ? `Copied the ${what}. Paste it into WhatsApp, email or Notes.` : 'Copy failed: select the text and copy it manually.')
    setTimeout(() => setToast(null), 2600)
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'review', label: 'Review' },
    { id: 'brief', label: 'Brief' },
    { id: 'checklist', label: 'Checklist' },
    { id: 'questions', label: `Questions (${state.review.questions.length})` },
  ]

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[90rem] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
          <Link to="/" aria-label="ALIGNORA home" className="rounded-md">
            <Logo />
          </Link>
          <Readiness state={state} />
          {toolbar && <div className="ml-auto flex flex-wrap items-center gap-2 text-sm lg:ml-0">{toolbar}</div>}
          <div className="order-4 flex w-full gap-2 sm:w-auto lg:order-none">
            <button
              type="button"
              onClick={() => copy('questions')}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold hover:border-ink sm:flex-none"
            >
              <CopyIcon width={14} height={14} /> Copy questions
            </button>
            <button
              type="button"
              onClick={() => copy('brief')}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700 sm:flex-none"
            >
              <CopyIcon width={14} height={14} /> Copy brief
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[90rem] gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-0 lg:py-0">
        <aside className="rounded-xl border border-line bg-white p-5 lg:sticky lg:top-[65px] lg:h-[calc(100vh-65px)] lg:overflow-y-auto lg:rounded-none lg:border-0 lg:border-r lg:bg-transparent lg:py-7 lg:pr-8 lg:pl-2">
          <button
            type="button"
            onClick={onNew}
            className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"
          >
            <ArrowLeftIcon width={14} height={14} /> New request
          </button>
          <OriginalRequest
            sentences={state.review.sentences}
            items={state.review.items}
            selectedId={selectedId}
            onSelect={select}
            showEvidence={showEvidence}
          />
        </aside>

        <section className="min-w-0 lg:py-6 lg:pl-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Result views"
              className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1 shadow-[0_1px_2px_rgba(16,19,42,0.04)]"
            >
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`tab-${t.id}`}
                  aria-selected={tab === t.id}
                  aria-controls={`panel-${t.id}`}
                  onClick={() => setTab(t.id)}
                  className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition ${
                    tab === t.id ? 'bg-ink text-white shadow-sm' : 'text-muted hover:bg-canvas hover:text-ink'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-4">
            <EvidenceSwitch on={showEvidence} onChange={setShowEvidence} />
            <label className="flex items-center gap-2 text-xs text-muted">
              Project type
              <select
                value={state.review.project_type}
                onChange={(e) => dispatch({ type: 'set_project_type', projectType: e.target.value as ProjectType })}
                className="rounded-md border border-line bg-white px-1.5 py-1 text-xs text-ink"
              >
                {Object.entries(PROJECT_TYPE_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            </div>
          </div>

          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="pb-16">
            {tab === 'review' && (
              <ReviewTab
                state={state}
                dispatch={dispatch}
                selectedId={selectedId}
                onSelect={select}
                onOpenQuestions={() => setTab('questions')}
                showEvidence={showEvidence}
              />
            )}
            {tab === 'brief' && <BriefTab state={state} dispatch={dispatch} />}
            {tab === 'checklist' && <ChecklistTab state={state} dispatch={dispatch} />}
            {tab === 'questions' && (
              <QuestionsTab state={state} dispatch={dispatch} onCopy={() => copy('questions')} {...questionsExtra} />
            )}
          </div>
        </section>
      </main>
      <Toast message={toast} />
    </div>
  )
}
