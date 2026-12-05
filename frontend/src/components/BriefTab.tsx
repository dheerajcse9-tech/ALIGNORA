// FR-8 + FR-9 + FR-20: the draft brief. Built from the items; every field is editable;
// the user's edits are marked "Freelancer assumption" and can be undone.
import type { ReviewState } from '../types'
import type { Action } from '../state/reviewReducer'
import { buildBrief, shortDate } from '../lib/brief'
import { AssumptionTag, EditableText, LabelBadge } from './ui'
import { UndoIcon } from './icons'

interface Props {
  state: ReviewState
  dispatch: (a: Action) => void
}

export function BriefTab({ state, dispatch }: Props) {
  const brief = buildBrief(state)

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Built only from what the client confirmed. Click any field to edit it. Your edits are marked as
        your assumption, never as client-confirmed.
      </p>

      <div className="rounded-xl border border-line bg-white p-5">
        <p className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">Project</p>
        <h3 className="mt-1 font-display text-2xl font-bold">
          <EditableText
            value={brief.projectName}
            label="project name"
            onSave={(value) => dispatch({ type: 'edit_project_name', value })}
          />
        </h3>
        <div className="mt-2 text-[15px] text-muted">
          <EditableText
            value={brief.summary || 'Add a one-line summary'}
            label="summary"
            multiline
            onSave={(value) => dispatch({ type: 'edit_summary', value })}
          />
        </div>
      </div>

      <dl className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
        {brief.sections.map((s) => (
          <div key={s.key} className="grid gap-1 px-5 py-3.5 sm:grid-cols-[11rem_1fr] sm:gap-4">
            <dt className="pt-0.5 text-sm font-semibold">{s.title}</dt>
            <dd className="min-w-0">
              <div className={s.status === 'open' ? 'text-miss' : ''}>
                <EditableText
                  value={s.value}
                  label={s.title}
                  multiline
                  onSave={(value) => dispatch({ type: 'edit_section', key: s.key, value })}
                />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                {s.status === 'confirmed' && <LabelBadge label="confirmed" />}
                {s.status === 'assumption' && <AssumptionTag />}
                {s.evidence
                  .filter(() => s.status === 'confirmed')
                  .map((e) => (
                    <span key={e.quote}>
                      {e.answeredAt ? (
                        <>Client answer, {shortDate(e.answeredAt)}: “{e.quote}”</>
                      ) : (
                        <>
                          “{e.quote}” <span className="font-mono">· {e.sentenceIds.join(', ')}</span>
                        </>
                      )}
                    </span>
                  ))}
                {state.edits.sections[s.key] !== undefined && (
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'edit_section', key: s.key, value: null })}
                    className="inline-flex items-center gap-1 rounded px-1 font-medium text-brand-600 hover:underline"
                  >
                    <UndoIcon width={12} height={12} /> Undo my edit
                  </button>
                )}
              </div>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
