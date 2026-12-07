// FR-26: "AI agents at work". Shows each real step of the review as the server reports it (deck slide 21).
// Nothing here is timed or invented: a step lights up only when the server says it started, and shows the
// real result it reported. If several reports arrive at once (a remembered review, or a proxy that bundles
// lines), they are played one after another so the eye can follow, still with the real results.
import { useEffect, useState } from 'react'
import type { Step, StepId } from '../types'
import { latestSteps, STEP_INFO } from '../lib/steps'
import { CheckIcon } from './icons'
import { STEP_ICON } from './stepIcons'

// Rows from top to bottom; the checker and the question writer really run at the same time.
const ROWS: StepId[][] = [['privacy'], ['extractor'], ['referee'], ['gaps'], ['checker', 'questions'], ['brief']]

interface Props {
  events: Step[] // every report received so far, in order
  finished: boolean // the final review has arrived
  cached: boolean // this exact message was reviewed before: its recorded steps are replayed
  startedAt: number
  onPlayed: () => void // called once every report has been shown
}

function Node({ step, id, size = 'lg' }: { step?: Step; id: StepId; size?: 'lg' | 'sm' }) {
  const Icon = STEP_ICON[id]
  const s = step?.status
  const box = size === 'lg' ? 'size-10' : 'size-8'
  const look =
    s === 'working'
      ? 'bg-brand-500 text-white shadow-[0_0_24px_rgba(99,102,241,0.7)]'
      : s === 'done'
        ? 'border border-emerald-400/50 bg-emerald-400/15 text-emerald-300'
        : s === 'failed'
          ? 'border border-amber-400/50 bg-amber-400/15 text-amber-300'
          : s === 'skipped'
            ? 'border border-dashed border-white/25 text-white/40'
            : 'border border-white/10 bg-white/[0.04] text-white/30'
  return (
    <span className={`relative flex shrink-0 items-center justify-center rounded-full transition-all duration-500 ${box} ${look}`}>
      {s === 'working' && (
        <>
          <span className="anim-ping absolute inset-0 rounded-full bg-brand-500" aria-hidden />
          <span className="anim-arrive absolute -top-1 left-1/2 -ml-1 size-2 rounded-full bg-white shadow-[0_0_10px_white]" aria-hidden />
        </>
      )}
      <Icon width={size === 'lg' ? 18 : 15} height={size === 'lg' ? 18 : 15} className="relative" />
      {s === 'done' && (
        <span className="absolute -right-0.5 -bottom-0.5 flex size-4 items-center justify-center rounded-full bg-emerald-400 text-ink">
          <CheckIcon width={10} height={10} strokeWidth={3.5} />
        </span>
      )}
    </span>
  )
}

function Kind({ id, step }: { id: StepId; step?: Step }) {
  if (!STEP_INFO[id].ai)
    return <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-white/60">Code</span>
  return (
    <span className="rounded-full bg-gradient-to-r from-violet-500/35 to-brand-500/35 px-2 py-0.5 text-[11px] font-semibold text-violet-100">
      AI{step?.model ? ` · ${step.model}` : ''}
    </span>
  )
}

function Result({ step }: { step?: Step }) {
  if (!step) return null
  if (step.status === 'working')
    return (
      <p className="mt-1 text-sm text-brand-100">
        Working<span className="anim-dots" aria-hidden />
      </p>
    )
  const tone = step.status === 'done' ? 'text-emerald-200' : step.status === 'failed' ? 'text-amber-200' : 'text-white/45 italic'
  return <p className={`anim-rise mt-1 text-sm ${tone}`}>{step.detail}</p>
}

function Agent({ id, step, compact = false }: { id: StepId; step?: Step; compact?: boolean }) {
  const info = STEP_INFO[id]
  return (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={`font-semibold ${step ? 'text-white' : 'text-white/45'}`}>{info.name}</span>
        <Kind id={id} step={step} />
        {step?.secs != null && step.status !== 'working' && (
          <span className="ml-auto text-xs text-white/40 tabular-nums">{step.secs < 0.1 ? 'under 0.1 s' : `${step.secs.toFixed(1)} s`}</span>
        )}
      </div>
      {!compact && <p className="text-xs text-white/40">{info.role}</p>}
      <Result step={step} />
    </div>
  )
}

export function AgentPipeline({ events, finished, cached, startedAt, onPlayed }: Props) {
  const [shown, setShown] = useState(0)
  const [now, setNow] = useState(() => Date.now())

  // Show the reports one at a time: right away when they trickle in live, a little apart when they arrive together.
  useEffect(() => {
    if (shown < events.length) {
      const t = setTimeout(() => setShown((n) => n + 1), shown === 0 ? 0 : finished ? 200 : 320)
      return () => clearTimeout(t)
    }
    if (finished) {
      const t = setTimeout(onPlayed, 700)
      return () => clearTimeout(t)
    }
  }, [shown, events.length, finished, onPlayed])

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(t)
  }, [])

  const steps = latestSteps(events.slice(0, shown))
  const all = finished && shown >= events.length
  const waiting = events.length === 0 && now - startedAt > 6000

  return (
    <section
      aria-label="AI agents at work"
      className="relative overflow-hidden rounded-2xl bg-ink p-5 text-white shadow-[0_20px_60px_-20px_rgba(16,19,42,0.6)] sm:p-6"
    >
      <div
        className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-brand-500/25 blur-3xl"
        aria-hidden
      />
      <div className="pointer-events-none absolute -bottom-28 -left-20 size-64 rounded-full bg-violet-500/15 blur-3xl" aria-hidden />

      <header className="relative flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-brand-100/70 uppercase">Live</p>
          <h2 className="font-display text-xl font-bold">{all ? 'Review ready' : 'AI agents at work'}</h2>
          <p className="mt-0.5 text-sm text-white/50">
            {cached
              ? 'This exact message was reviewed before: replaying the steps recorded then.'
              : 'Each step lights up when the server reports it, with its real result.'}
          </p>
        </div>
        <span className="rounded-lg bg-white/10 px-2.5 py-1 font-mono text-sm text-white/80 tabular-nums" aria-hidden>
          {((now - startedAt) / 1000).toFixed(1)} s
        </span>
      </header>

      {waiting && (
        <p role="status" className="relative mt-4 rounded-lg bg-amber-400/15 px-3 py-2 text-sm text-amber-100">
          Waking up the server. Free hosting sleeps when nobody uses it, so the first review can take up to a minute.
        </p>
      )}

      <ol className="relative mt-5" aria-live="polite">
        {ROWS.map((row, r) => {
          const rowSteps = row.map((id) => steps[id])
          const rowDone = rowSteps.every((s) => s && s.status !== 'working')
          const last = r === ROWS.length - 1
          return (
            <li key={row.join('+')} className="relative flex gap-4 pb-4 last:pb-0">
              {!last && (
                <span
                  className={`absolute top-10 bottom-0 left-[19px] w-0.5 rounded-full transition-colors duration-700 ${
                    rowDone ? 'anim-flow bg-gradient-to-b from-emerald-400/70 via-brand-500/70 to-emerald-400/70' : 'bg-white/10'
                  }`}
                  aria-hidden
                />
              )}
              {row.length === 1 ? (
                <>
                  <Node id={row[0]} step={rowSteps[0]} />
                  <div className="pt-1.5 flex min-w-0 flex-1">
                    <Agent id={row[0]} step={rowSteps[0]} />
                  </div>
                </>
              ) : (
                <>
                  <span className="relative flex size-10 shrink-0 items-center justify-center">
                    <span
                      className={`size-3 rounded-full transition-colors ${
                        rowSteps.some((s) => s?.status === 'working') ? 'bg-brand-500 shadow-[0_0_14px_rgba(99,102,241,0.9)]' : rowDone ? 'bg-emerald-400' : 'bg-white/15'
                      }`}
                      aria-hidden
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="pt-2.5 text-[11px] font-semibold tracking-[0.14em] text-white/40 uppercase">
                      Two AIs at the same time
                    </p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {row.map((id, k) => (
                        <div
                          key={id}
                          className={`flex gap-3 rounded-xl border p-3 transition-colors duration-500 ${
                            rowSteps[k]?.status === 'working' ? 'border-brand-500/60 bg-brand-500/10' : 'border-white/10 bg-white/[0.03]'
                          }`}
                        >
                          <Node id={id} step={rowSteps[k]} size="sm" />
                          <Agent id={id} step={rowSteps[k]} compact />
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </li>
          )
        })}
      </ol>

      {all && (
        <p role="status" className="anim-rise relative mt-5 flex items-center gap-2 font-semibold text-emerald-300">
          <CheckIcon strokeWidth={3} /> Done. Opening your review…
        </p>
      )}
    </section>
  )
}
