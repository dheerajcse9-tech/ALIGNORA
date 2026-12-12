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
import { DocumentsTab } from '../components/DocumentsTab'
import { ProposalTab } from '../components/ProposalTab'
import { BrandingContext, useMyBranding } from '../lib/billing'
import { useAuth } from '../state/auth'
import { PlanTab } from '../components/PlanTab'
import { Logo, ReadinessRing, Toast } from '../components/ui'
import { useTitle } from '../lib/useTitle'
import { copyText } from '../lib/clipboard'
import { CopyIcon } from '../components/icons'

export type Tab = 'review' | 'brief' | 'checklist' | 'questions' | 'documents' | 'proposal' | 'plan'

interface Props {
  state: ReviewState
  dispatch: (a: Action) => void
  onNew: () => void
  /** Extra controls in the header: "Save to my work" for guests, save status + project status when saved. */
  toolbar?: ReactNode
  /** Passed to the Questions tab (FR-17). */
  questionsExtra?: Pick<React.ComponentProps<typeof QuestionsTab>, 'client' | 'hint'>
  /** FR-40: a saved project can keep document versions and share links. */
  documentsExtra?: Pick<React.ComponentProps<typeof DocumentsTab>, 'projectId' | 'preparedBy'>
  /** Open a tab first, e.g. Questions when the client has answered. */
  initialTab?: Tab
}

/** Compact readiness for the header, visible on every tab (FR-15). The full verdict is on the Review tab. */
function Readiness({ state }: { state: ReviewState }) {
  const r = computeReadiness(state.review.items)
  const pt = state.review.project_type
  const blocking = r.blocking.map((c) => categoryLabel(c, pt).toLowerCase()).join(', ')
  return (
    <span
      className="inline-flex items-center gap-1.5 text-sm text-muted"
      title={blocking ? `Missing: ${blocking}` : 'No must-know decision is missing'}
    >
      <ReadinessRing
        percent={r.percent}
        size={16}
        label={`${r.settled} of ${r.total} key decisions confirmed by the client`}
      />
      <span className="font-semibold text-ink">{r.percent}% ready</span>
      <span>· {r.blocking.length ? 'don’t quote yet' : 'safe to quote'}</span>
    </span>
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
        <span
          className={`absolute top-0.5 size-3 rounded-full bg-white shadow transition-all ${on ? 'left-3.5' : 'left-0.5'}`}
        />
      </span>
      Show evidence
    </button>
  )
}

/** FR-43: the signed-in user's business name and logo on their documents and proposals (Pro only). */
function MyBranding({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  return <BrandingContext.Provider value={useMyBranding(user)}>{children}</BrandingContext.Provider>
}

export function Review({
  state,
  dispatch,
  onNew,
  toolbar,
  questionsExtra,
  documentsExtra,
  initialTab = 'review',
}: Props) {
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
    setToast(
      ok
        ? `Copied the ${what}. Paste it into WhatsApp, email or Notes.`
        : 'Copy failed: select the text and copy it manually.',
    )
    setTimeout(() => setToast(null), 2600)
  }

  const showToast = (message: string) => {
    setToast(message)
    setTimeout(() => setToast(null), 3200)
  }

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'review', label: 'Review' },
    { id: 'brief', label: 'Brief' },
    { id: 'checklist', label: 'Checklist' },
    { id: 'questions', label: 'Questions', count: state.review.questions.length },
    { id: 'documents', label: 'Documents' },
    { id: 'proposal', label: 'Proposal' },
    { id: 'plan', label: 'Plan' },
  ]

  return (
    <div className="min-h-screen">
      <header className="z-20 border-b border-line bg-white/90 backdrop-blur lg:sticky lg:top-0">
        <div className="mx-auto flex max-w-[90rem] flex-wrap items-center gap-x-5 gap-y-2.5 px-4 py-3 sm:px-6">
          <Link to="/" aria-label="ALIGNORA home" className="rounded-md">
            <Logo />
          </Link>
          <span className="hidden h-8 w-px bg-line sm:block" aria-hidden />
          <div className="min-w-0 flex-1 basis-48">
            <p className="truncate font-display text-[17px] leading-tight font-bold" title={state.review.project_name}>
              {state.review.project_name}
            </p>
            <Readiness state={state} />
          </div>
          {toolbar && <div className="flex flex-wrap items-center gap-2 text-sm">{toolbar}</div>}
          <div className="flex w-full gap-2 sm:w-auto">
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

      <main className="mx-auto grid max-w-[90rem] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(300px,2fr)_minmax(0,3fr)] lg:gap-8">
        <aside className="self-start rounded-2xl border border-line bg-white p-5 sm:p-6 lg:sticky lg:top-[88px] lg:max-h-[calc(100vh-108px)] lg:overflow-y-auto">
          <OriginalRequest
            sentences={state.review.sentences}
            items={state.review.items}
            selectedId={selectedId}
            onSelect={select}
            showEvidence={showEvidence}
            onNew={onNew}
            conflicts={state.review.conflicts}
            aids={state.review.reading_aids}
            references={state.review.references}
          />
        </aside>

        <section className="min-w-0">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 border-b border-line">
            <div role="tablist" aria-label="Result views" className="-mb-px flex gap-5 overflow-x-auto sm:gap-7">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`tab-${t.id}`}
                  aria-selected={tab === t.id}
                  aria-controls={`panel-${t.id}`}
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 border-b-2 pt-1 pb-3 text-[15px] font-semibold whitespace-nowrap transition ${
                    tab === t.id ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'
                  }`}
                >
                  {t.label}
                  {t.count != null && (
                    <span
                      className={`rounded-full px-1.5 py-px text-xs tabular-nums ${tab === t.id ? 'bg-ink text-white' : 'bg-line text-muted'}`}
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-4 pb-3">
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
            <MyBranding>
              {tab === 'documents' && <DocumentsTab state={state} onToast={showToast} {...documentsExtra} />}
              {tab === 'proposal' && (
                <ProposalTab state={state} dispatch={dispatch} onToast={showToast} {...documentsExtra} />
              )}
            </MyBranding>
            {tab === 'plan' && <PlanTab state={state} dispatch={dispatch} onToast={showToast} />}
          </div>
        </section>
      </main>
      <Toast message={toast} />
    </div>
  )
}
