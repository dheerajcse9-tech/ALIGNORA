// FR-26: "How this review was made". The real steps recorded while the review ran, on the finished review.
import { useState } from 'react'
import type { Step } from '../types'
import { STEP_INFO } from '../lib/steps'
import { STEP_ICON } from './stepIcons'

const DOT: Record<Step['status'], string> = {
  done: 'bg-ok-bg text-ok ring-1 ring-ok-line',
  failed: 'bg-warn-bg text-warn ring-1 ring-warn-line',
  skipped: 'bg-white text-muted border border-dashed border-line',
  working: 'bg-brand-50 text-brand-600 ring-1 ring-brand-100',
}

export function PipelineStrip({ steps }: { steps: Step[] }) {
  const [open, setOpen] = useState(false)
  const ai = steps.filter((s) => STEP_INFO[s.id].ai && s.status === 'done').length
  const models = [...new Set(steps.map((s) => s.model).filter(Boolean))]
  return (
    <section aria-label="How this review was made" className="rounded-2xl border border-line bg-white px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-semibold">
          How this review was made
          <span className="ml-2 font-normal text-muted">
            {ai} AI step{ai === 1 ? '' : 's'}
            {models.length > 0 && ` (${models.join(', ')})`}, checked by code
          </span>
        </p>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="text-xs font-semibold text-brand-600 hover:underline"
        >
          {open ? 'Hide steps' : 'See each step'}
        </button>
      </div>

      <ol className="mt-3 flex items-start" aria-label="Steps">
        {steps.map((s, n) => {
          const Icon = STEP_ICON[s.id]
          return (
            <li key={s.id} className="flex min-w-0 flex-1 items-start last:flex-none" title={`${STEP_INFO[s.id].name}: ${s.detail}`}>
              <div className="flex flex-col items-center gap-1">
                <span className={`flex size-8 items-center justify-center rounded-full ${DOT[s.status]}`}>
                  <Icon width={15} height={15} />
                </span>
                <span className="hidden max-w-[5.5rem] text-center text-[11px] leading-tight text-muted xl:block">
                  {STEP_INFO[s.id].name}
                </span>
              </div>
              {n < steps.length - 1 && <span className="mx-1 mt-4 h-px flex-1 bg-gradient-to-r from-ok-line to-brand-100" aria-hidden />}
            </li>
          )
        })}
      </ol>

      {open && (
        <ul className="anim-rise mt-3 divide-y divide-line border-t border-line">
          {steps.map((s) => {
            const Icon = STEP_ICON[s.id]
            const info = STEP_INFO[s.id]
            return (
              <li key={s.id} className="flex items-start gap-3 py-2.5 text-sm">
                <Icon width={16} height={16} className="mt-0.5 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {info.name}{' '}
                    <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${info.ai ? 'bg-own-bg text-own' : 'bg-canvas text-muted'}`}>
                      {info.ai ? `AI${s.model ? ` · ${s.model}` : ''}` : 'Code'}
                    </span>
                  </p>
                  <p className={s.status === 'failed' ? 'text-warn' : 'text-muted'}>{s.detail}</p>
                </div>
                {s.secs != null && <span className="text-xs text-muted tabular-nums">{s.secs < 0.1 ? '<0.1' : s.secs.toFixed(1)} s</span>}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
