// FR-34: the Hackathon Demo Guide. A step-by-step tour of what ALIGNORA really does, for judges and first-time users.
// Content lives in lib/guide.ts; progress stays in this browser (localStorage). Links open the real app in a new tab,
// so the guide stays open beside it. Nothing here changes how a review works or bypasses sign-in.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { ReadinessRing, Toast } from '../components/ui'
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, CopyIcon, ShieldIcon, SparkIcon, UserIcon } from '../components/icons'
import { copyText } from '../lib/clipboard'
import { DEMO_FILES } from '../lib/demoFiles'
import { LIVE } from '../lib/api'
import { GUIDE_SAMPLES, SAMPLES } from '../lib/samples'
import { useTitle } from '../lib/useTitle'
import {
  EMPTY_PROGRESS,
  FEATURE_GROUPS,
  PIPELINE,
  PROGRESS_KEY,
  QUICK_DEMO,
  SCENARIOS,
  STACK,
  STATUS_TEXT,
  STEPS,
  WORKFLOW,
  parseProgress,
  stepsPercent,
  toggleDone,
  totalMinutes,
  viewFromHash,
  type GuideProgress,
  type GuideStatus,
  type GuideStep,
  type Scenario,
} from '../lib/guide'

const card = 'rounded-2xl border border-line bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold tracking-[0.14em] text-muted uppercase'

function loadProgress(): GuideProgress {
  try {
    return parseProgress(localStorage.getItem(PROGRESS_KEY))
  } catch {
    return parseProgress(null)
  }
}

function sampleById(id: string) {
  return [...GUIDE_SAMPLES, ...SAMPLES].find((s) => s.id === id)
}

/** Opens the real app in a new tab, so the guide stays where it is. */
function AppLink({ to, children, primary = false }: { to: string; children: ReactNode; primary?: boolean }) {
  return (
    <Link
      to={to}
      target="_blank"
      rel="noopener"
      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
        primary ? 'bg-ink text-white hover:bg-brand-700' : 'border border-line bg-white text-ink hover:border-brand-500'
      }`}
    >
      {children}
      <ArrowRightIcon width={14} height={14} aria-hidden />
      <span className="sr-only">(opens in a new tab)</span>
    </Link>
  )
}

function Pill({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'account' | 'brand' }) {
  const tones = {
    plain: 'border-line bg-white text-muted',
    account: 'border-own/30 bg-own-bg text-own',
    brand: 'border-brand-100 bg-brand-50 text-brand-700',
  }
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  )
}

function AccountPill({ needed }: { needed: boolean }) {
  return needed ? (
    <Pill tone="account">
      <UserIcon width={12} height={12} aria-hidden /> Free account needed
    </Pill>
  ) : (
    <Pill>No account needed</Pill>
  )
}

/** A sample request with "Copy text" and "Open with this sample". */
function SampleBox({ id, onCopy }: { id: string; onCopy: (ok: boolean) => void }) {
  const sample = sampleById(id)
  if (!sample) return null
  return (
    <div className="rounded-xl border border-line bg-canvas p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={eyebrow}>Sample to paste · {sample.title}</p>
      </div>
      <p className="mt-2 text-[15px] leading-7 whitespace-pre-line">{sample.text}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <AppLink to={`/new?sample=${sample.id}`} primary>
          Open with this sample
        </AppLink>
        <button
          type="button"
          onClick={async () => onCopy(await copyText(sample.text))}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3.5 py-2 text-sm font-semibold hover:border-brand-500"
        >
          <CopyIcon width={14} height={14} aria-hidden /> Copy text
        </button>
      </div>
    </div>
  )
}

function DoneToggle({ done, onToggle, what }: { done: boolean; onToggle: () => void; what: string }) {
  return (
    <button
      type="button"
      aria-pressed={done}
      onClick={onToggle}
      className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold transition ${
        done ? 'border-ok-line bg-ok-bg text-ok' : 'border-line bg-white text-ink hover:border-brand-500'
      }`}
    >
      <span
        aria-hidden
        className={`grid size-4 place-items-center rounded border ${done ? 'border-ok bg-ok text-white' : 'border-muted'}`}
      >
        {done && <CheckIcon width={11} height={11} strokeWidth={3} />}
      </span>
      {done ? `${what} done` : `Mark ${what.toLowerCase()} as done`}
    </button>
  )
}

function Block({ title, children, tone = 'plain' }: { title: string; children: ReactNode; tone?: 'plain' | 'brand' }) {
  return (
    <section className={`rounded-xl p-4 ${tone === 'brand' ? 'bg-brand-50' : 'bg-canvas'}`}>
      <h3 className={eyebrow}>{title}</h3>
      <div className="mt-2 text-[15px] leading-7">{children}</div>
    </section>
  )
}

function Workflow() {
  return (
    <ol aria-label="How ALIGNORA works" className="flex flex-wrap items-stretch gap-2">
      {WORKFLOW.map((w, i) => (
        <li key={w.label} className="flex items-center gap-2">
          <span
            className={`rounded-xl border px-3 py-2 text-sm ${
              w.later
                ? 'border-dashed border-line bg-white text-muted'
                : w.by === 'ai'
                  ? 'border-brand-100 bg-brand-50'
                  : w.by === 'code'
                    ? 'border-ok-line bg-ok-bg'
                    : 'border-line bg-white'
            }`}
          >
            <span className="block text-[11px] font-semibold tracking-wide text-muted uppercase">
              {w.later ? 'Coming later' : w.by === 'ai' ? 'AI suggests' : w.by === 'code' ? 'Code decides' : 'People'}
            </span>
            {w.label}
          </span>
          {i < WORKFLOW.length - 1 && (
            <ArrowRightIcon width={14} height={14} className="shrink-0 text-muted" aria-hidden />
          )}
        </li>
      ))}
    </ol>
  )
}

function StepView({ step, progress, toggle, onCopy }: ViewProps & { step: GuideStep }) {
  const i = STEPS.indexOf(step)
  const prev = STEPS[i - 1]
  const next = STEPS[i + 1]
  const done = progress.steps.includes(step.id)
  return (
    <article className="space-y-5">
      <header>
        <p className={eyebrow}>
          Step {step.n} of {STEPS.length}
        </p>
        <h2 tabIndex={-1} data-view-heading className="mt-1 font-display text-3xl font-bold tracking-tight outline-none">
          {step.title}
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <Pill>About {step.minutes} min</Pill>
          <AccountPill needed={step.account} />
        </div>
        <p className="mt-3 text-lg text-muted">{step.goal}</p>
      </header>

      {step.id === 'step-1' && (
        <div className={card}>
          <h3 className={eyebrow}>The workflow</h3>
          <div className="mt-3">
            <Workflow />
          </div>
          <p className="mt-3 text-sm text-muted">
            Green boxes are decided by code, blue boxes are AI suggestions that code checks.
          </p>
        </div>
      )}

      {step.sample && <SampleBox id={step.sample} onCopy={onCopy} />}

      {step.id === 'step-7' && (
        <div className={card}>
          <h3 className={eyebrow}>Demo files (made up, no real person’s data)</h3>
          <p className="mt-2 text-[15px] text-muted">
            On New review, one click adds them for you. To try drag and drop or the file picker, download them here.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(Object.keys(DEMO_FILES) as (keyof typeof DEMO_FILES)[]).map((k) => (
              <a
                key={k}
                href={DEMO_FILES[k].path}
                download={DEMO_FILES[k].name}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3.5 py-2 text-sm font-semibold hover:border-brand-500"
              >
                Download: {DEMO_FILES[k].label}
              </a>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        <Block title="Do this">
          <ol className="list-decimal space-y-1.5 pl-5">
            {step.doThis.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ol>
        </Block>
        <Block title="Look for">
          <ul className="space-y-1.5">
            {step.lookFor.map((l) => (
              <li key={l} className="flex gap-2">
                <CheckIcon width={15} height={15} className="mt-1.5 shrink-0 text-ok" strokeWidth={3} aria-hidden />
                <span>{l}</span>
              </li>
            ))}
          </ul>
        </Block>
      </div>

      <Block title="Why it matters" tone="brand">
        <p>{step.why}</p>
      </Block>

      {step.notes && (
        <Block title="Good to know">
          <ul className="list-disc space-y-1 pl-5 text-muted">
            {step.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </Block>
      )}

      <div className={`${card} flex flex-wrap items-center gap-2`}>
        <span className="mr-1 text-sm font-semibold">Try it yourself:</span>
        {step.tryIt.map((t) => (
          <AppLink key={t.to} to={t.to}>
            {t.label}
          </AppLink>
        ))}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
        <DoneToggle done={done} onToggle={() => toggle('steps', step.id)} what={`Step ${step.n}`} />
        <div className="flex gap-2">
          <Link
            to={prev ? `#${prev.id}` : '#start'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3.5 py-2 text-sm font-semibold hover:border-brand-500"
          >
            <ArrowLeftIcon width={14} height={14} aria-hidden /> Previous
          </Link>
          <Link
            to={next ? `#${next.id}` : '#done'}
            className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            {next ? 'Next' : 'Finish'} <ArrowRightIcon width={14} height={14} aria-hidden />
          </Link>
        </div>
      </footer>
    </article>
  )
}

interface ViewProps {
  progress: GuideProgress
  toggle: (kind: keyof GuideProgress, id: string) => void
  reset: () => void
  onCopy: (ok: boolean) => void
}

function StartView({ progress }: ViewProps) {
  const firstOpen = STEPS.find((s) => !progress.steps.includes(s.id)) ?? STEPS[0]
  return (
    <div className="space-y-6">
      <header>
        <Pill tone="brand">
          <SparkIcon width={12} height={12} aria-hidden /> CodeAstra India 2026 · Round 3 final
        </Pill>
        <h1 tabIndex={-1} data-view-heading className="mt-4 font-display text-4xl font-bold tracking-tight outline-none">
          Hackathon Demo Guide
        </h1>
        <p className="mt-3 max-w-2xl text-lg text-muted">
          A client writes “I want a modern store, ready soon”. ALIGNORA shows what is clear, vague and missing, quoting
          the client’s own words, asks the client the right questions (in a form or a chat, in their language), and
          turns the answers into a client document, a developer SRS and a priced scope the client locks. This guide
          walks you through each part on the real app.
        </p>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <section className={`${card} border-brand-100`}>
          <p className={eyebrow}>Short on time</p>
          <h2 className="mt-1 font-display text-xl font-bold">Quick demo · 5 minutes</h2>
          <ol className="mt-3 space-y-2 text-[15px]">
            {QUICK_DEMO.map((q, i) => (
              <li key={q.step} className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">
                  {i + 1}
                </span>
                <Link to={`#${q.step}`} className="underline decoration-line underline-offset-4 hover:decoration-brand-500">
                  {q.text}
                </Link>
              </li>
            ))}
          </ol>
          <div className="mt-4">
            <AppLink to="/new?sample=guide-store" primary>
              Start the quick demo
            </AppLink>
          </div>
        </section>
        <section className={card}>
          <p className={eyebrow}>The full tour</p>
          <h2 className="mt-1 font-display text-xl font-bold">Full walkthrough · about {totalMinutes()} minutes</h2>
          <p className="mt-3 text-[15px] text-muted">
            {STEPS.length} steps, from the problem to a locked, priced scope. Tick each step as you go; your progress
            stays in this browser.
          </p>
          <ul className="mt-3 space-y-1 text-sm">
            <li className="flex gap-2">
              <ShieldIcon width={15} height={15} className="mt-0.5 text-ok" aria-hidden /> Steps 1–11 need no
              account.
            </li>
            <li className="flex gap-2">
              <UserIcon width={15} height={15} className="mt-0.5 text-own" aria-hidden /> The client links (steps
              12–14) need a free account: Google, or any email.
            </li>
          </ul>
          <div className="mt-4">
            <Link
              to={`#${firstOpen.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              {progress.steps.length ? `Continue with step ${firstOpen.n}` : 'Start step 1'}
              <ArrowRightIcon width={14} height={14} aria-hidden />
            </Link>
          </div>
        </section>
      </div>

      <section className={card}>
        <h2 className="font-display text-xl font-bold">More to explore</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {[
            { to: '#explore', title: 'Explore ALIGNORA yourself', text: 'Five scenarios to test it your way.' },
            { to: '#features', title: 'Feature reference', text: 'What is available today and what comes later.' },
            { to: '#tech', title: 'How it is built', text: 'The real stack and the review pipeline.' },
          ].map((x) => (
            <Link key={x.to} to={x.to} className="rounded-xl bg-canvas p-4 transition hover:bg-brand-50">
              <span className="font-semibold">{x.title}</span>
              <span className="mt-1 block text-sm text-muted">{x.text}</span>
            </Link>
          ))}
        </div>
      </section>

      <p className="text-sm text-muted">
        AI wording changes a little from run to run. The guide tells you what to look for, not the exact words you will
        see.
      </p>
    </div>
  )
}

function ScenarioCard({ s, progress, toggle, onCopy }: ViewProps & { s: Scenario }) {
  const done = progress.scenarios.includes(s.id)
  return (
    <section className={card} aria-labelledby={`scenario-${s.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid size-8 place-items-center rounded-lg bg-ink font-display font-bold text-white">
          {s.letter}
        </span>
        <h3 id={`scenario-${s.id}`} className="font-display text-xl font-bold">
          {s.title}
        </h3>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Pill tone="brand">Tests: {s.capability}</Pill>
        <Pill>About {s.minutes} min</Pill>
        <AccountPill needed={s.account} />
      </div>
      {s.sample && (
        <div className="mt-4">
          <SampleBox id={s.sample} onCopy={onCopy} />
        </div>
      )}
      {s.id === 'types' && (
        <div className="mt-3">
          <SampleBox id="guide-gym" onCopy={onCopy} />
        </div>
      )}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Block title="What to do">
          <ol className="list-decimal space-y-1 pl-5">
            {s.doThis.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ol>
        </Block>
        <Block title="What to observe">
          <ul className="space-y-1">
            {s.observe.map((o) => (
              <li key={o} className="flex gap-2">
                <CheckIcon width={15} height={15} className="mt-1.5 shrink-0 text-ok" strokeWidth={3} aria-hidden />
                <span>{o}</span>
              </li>
            ))}
          </ul>
        </Block>
      </div>
      <div className="mt-4">
        <DoneToggle done={done} onToggle={() => toggle('scenarios', s.id)} what={`Scenario ${s.letter}`} />
      </div>
    </section>
  )
}

function ExploreView(props: ViewProps) {
  return (
    <div className="space-y-5">
      <header>
        <p className={eyebrow}>Your turn</p>
        <h2 tabIndex={-1} data-view-heading className="mt-1 font-display text-3xl font-bold tracking-tight outline-none">
          Explore ALIGNORA yourself
        </h2>
        <p className="mt-3 text-lg text-muted">
          Each scenario tests one ability. Paste your own messages too: anything up to 15,000 characters works.
        </p>
      </header>
      {SCENARIOS.map((s) => (
        <ScenarioCard key={s.id} s={s} {...props} />
      ))}
    </div>
  )
}

const STATUS_STYLE: Record<GuideStatus, string> = {
  available: 'border-ok-line bg-ok-bg text-ok',
  partial: 'border-warn-line bg-warn-bg text-warn',
  later: 'border-line bg-canvas text-muted',
}

function FeaturesView() {
  return (
    <div className="space-y-5">
      <header>
        <p className={eyebrow}>Reference</p>
        <h2 tabIndex={-1} data-view-heading className="mt-1 font-display text-3xl font-bold tracking-tight outline-none">
          Feature reference
        </h2>
        <p className="mt-3 text-lg text-muted">
          Only what you can use on this site is marked Available. Planned work is marked Coming later.
        </p>
      </header>
      <div className="grid gap-4 lg:grid-cols-2">
        {FEATURE_GROUPS.map((g) => (
          <section key={g.title} className={card}>
            <h3 className="font-display text-lg font-bold">{g.title}</h3>
            <ul className="mt-3 divide-y divide-line">
              {g.features.map((f) => (
                <li key={f.name} className="flex items-start justify-between gap-3 py-2.5 text-[15px]">
                  <span>
                    {f.name}
                    {f.note && <span className="mt-0.5 block text-sm text-muted">{f.note}</span>}
                  </span>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${STATUS_STYLE[f.status]}`}
                  >
                    {STATUS_TEXT[f.status]}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}

function TechView() {
  return (
    <div className="space-y-5">
      <header>
        <p className={eyebrow}>For the technical judge</p>
        <h2 tabIndex={-1} data-view-heading className="mt-1 font-display text-3xl font-bold tracking-tight outline-none">
          How it is built
        </h2>
      </header>
      <details open className={`${card} group`}>
        <summary className="cursor-pointer font-display text-lg font-bold">The stack</summary>
        <dl className="mt-3 divide-y divide-line">
          {STACK.map((s) => (
            <div key={s.part} className="grid gap-1 py-2.5 sm:grid-cols-[8rem_1fr]">
              <dt className="font-semibold">{s.part}</dt>
              <dd className="text-muted">{s.tech}</dd>
            </div>
          ))}
        </dl>
      </details>
      <details className={card}>
        <summary className="cursor-pointer font-display text-lg font-bold">The review pipeline</summary>
        <ol aria-label="Review pipeline" className="mt-4 flex flex-wrap items-center gap-2">
          {PIPELINE.map((p, i) => (
            <li key={p.label} className="flex items-center gap-2">
              <span
                className={`rounded-xl border px-3 py-2 text-sm ${p.by === 'ai' ? 'border-brand-100 bg-brand-50' : 'border-ok-line bg-ok-bg'}`}
              >
                <span className="block text-[11px] font-semibold tracking-wide text-muted uppercase">
                  {p.by === 'ai' ? 'AI' : 'Code'}
                </span>
                {p.label}
              </span>
              {i < PIPELINE.length - 1 && <ArrowRightIcon width={14} height={14} className="text-muted" aria-hidden />}
            </li>
          ))}
        </ol>
        <p className="mt-4 text-[15px] text-muted">
          The AI only suggests. Code checks every quote, finds missing decisions, conflicts and follow-ups, ranks the
          questions and builds the brief. If the AI fails, you still get a partial result with a clear banner. The
          second check and the question writer run at the same time, so a review uses three AI calls.
        </p>
      </details>
      <details className={card}>
        <summary className="cursor-pointer font-display text-lg font-bold">How accuracy is checked</summary>
        <p className="mt-3 text-[15px] text-muted">
          A gold set of 40 requests (12 hand-labelled originals and 28 made up and marked: websites, apps, design,
          Hinglish, an injection attempt, contradictions…) is run with{' '}
          <code className="rounded bg-canvas px-1">python -m tests.eval</code>. Latest full run: 100% of quotes found, 0
          invented Confirmed points, labels 98%, 99% of missing decisions caught; 6 of 7 targets met, and the missed one
          is shown plainly. See the{' '}
          <Link to="/accuracy" className="font-semibold text-brand-600 hover:underline">
            Accuracy page
          </Link>
          .
        </p>
      </details>
    </div>
  )
}

function DoneView({ progress, reset }: ViewProps) {
  const all = progress.steps.length === STEPS.length
  return (
    <div className="space-y-5">
      <header className="text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-ok-bg text-ok">
          <CheckIcon width={28} height={28} strokeWidth={3} aria-hidden />
        </span>
        <h2 tabIndex={-1} data-view-heading className="mt-4 font-display text-3xl font-bold tracking-tight outline-none">
          {all ? 'You’ve seen all of ALIGNORA' : 'End of the walkthrough'}
        </h2>
        <p className="mt-2 text-lg text-muted">
          {progress.steps.length} of {STEPS.length} steps and {progress.scenarios.length} of {SCENARIOS.length}{' '}
          scenarios marked as done.
        </p>
      </header>
      {!all && (
        <section className={card}>
          <h3 className="font-semibold">Steps still open</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {STEPS.filter((s) => !progress.steps.includes(s.id)).map((s) => (
              <li key={s.id}>
                <Link to={`#${s.id}`} className="inline-block rounded-lg bg-canvas px-3 py-1.5 text-sm hover:bg-brand-50">
                  {s.n}. {s.short}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className={`${card} text-center`}>
        <p className="text-[15px]">Try it on a real message you received, or test it your own way.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <AppLink to="/new" primary>
            Review your own message
          </AppLink>
          <Link
            to="#explore"
            className="inline-flex items-center rounded-lg border border-line bg-white px-3.5 py-2 text-sm font-semibold hover:border-brand-500"
          >
            Explore scenarios
          </Link>
          <button
            type="button"
            onClick={reset}
            className="rounded-lg px-3.5 py-2 text-sm font-semibold text-muted hover:text-ink"
          >
            Start over
          </button>
        </div>
      </section>
    </div>
  )
}

function GuideNav({ view, progress }: { view: string; progress: GuideProgress }) {
  const navRef = useRef<HTMLElement>(null)
  // On a phone the sections are one sideways-scrolling row: keep the current one in sight.
  useEffect(() => {
    const nav = navRef.current
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]')
    if (nav && current && nav.scrollWidth > nav.clientWidth)
      nav.scrollLeft = current.offsetLeft - nav.clientWidth / 2 + current.clientWidth / 2
  }, [view])
  const item = (id: string, label: ReactNode, done?: boolean) => (
    <Link
      key={id}
      to={`#${id}`}
      aria-current={view === id ? 'page' : undefined}
      className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm whitespace-nowrap transition ${
        view === id ? 'bg-ink font-semibold text-white' : 'text-muted hover:bg-white hover:text-ink'
      }`}
    >
      {done !== undefined && (
        <span
          aria-label={done ? 'done' : 'not done'}
          className={`grid size-4 shrink-0 place-items-center rounded-full border ${
            done ? 'border-ok bg-ok text-white' : view === id ? 'border-white/60' : 'border-line'
          }`}
        >
          {done && <CheckIcon width={10} height={10} strokeWidth={3} aria-hidden />}
        </span>
      )}
      {label}
    </Link>
  )
  return (
    <nav ref={navRef} aria-label="Guide sections" className="relative -mx-5 flex gap-1 overflow-x-auto px-5 pb-2 lg:mx-0 lg:flex-col lg:px-0">
      {item('start', 'Overview')}
      {STEPS.map((s) => item(s.id, `${s.n}. ${s.short}`, progress.steps.includes(s.id)))}
      <span className="hidden lg:my-2 lg:block lg:border-t lg:border-line" />
      {item('explore', 'Explore yourself')}
      {item('features', 'Feature reference')}
      {item('tech', 'How it is built')}
      {item('done', 'Finish')}
    </nav>
  )
}

export function Guide() {
  useTitle('Hackathon Demo Guide · ALIGNORA')
  const { hash } = useLocation()
  const view = viewFromHash(hash)
  const [progress, setProgress] = useState<GuideProgress>(loadProgress)
  const [toast, setToast] = useState<string | null>(null)
  const mainRef = useRef<HTMLDivElement>(null)
  const first = useRef(true)

  // A new section starts at the top, and keyboard / screen-reader users land on its heading.
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    window.scrollTo({ top: 0 })
    mainRef.current?.querySelector<HTMLElement>('[data-view-heading]')?.focus({ preventScroll: true })
  }, [view])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2600)
    return () => clearTimeout(t)
  }, [toast])

  const save = (next: GuideProgress) => {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(next))
    } catch {
      // private mode or storage full: progress still works for this visit
    }
    return next
  }
  const toggle = (kind: keyof GuideProgress, id: string) => setProgress((p) => save(toggleDone(p, kind, id)))
  const reset = () => setProgress(save(EMPTY_PROGRESS))
  const onCopy = (ok: boolean) =>
    setToast(ok ? 'Copied. Paste it into the box on the New review page.' : 'Copy failed: select the text and copy it.')

  const props: ViewProps = { progress, toggle, reset, onCopy }
  const step = STEPS.find((s) => s.id === view)
  const percent = stepsPercent(progress)

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 pt-8 pb-16">
        {!LIVE && (
          <p className="mb-5 rounded-xl border border-warn-line bg-warn-bg px-4 py-3 text-sm text-warn">
            This copy runs without a server, so only the three built-in samples show a real result. Use the public site
            for the full demo.
          </p>
        )}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <aside className="min-w-0 lg:sticky lg:top-20 lg:self-start">
            <div className="mb-4 flex items-center gap-3 rounded-2xl border border-line bg-white p-3">
              <ReadinessRing percent={percent} size={44} label={`Guide progress: ${percent}%`} />
              <div className="text-sm">
                <p className="font-semibold">
                  {progress.steps.length} of {STEPS.length} steps done
                </p>
                <p className="text-muted">Saved in this browser</p>
              </div>
            </div>
            <GuideNav view={view} progress={progress} />
          </aside>
          <div ref={mainRef} className="min-w-0 anim-rise" key={view}>
            {view === 'start' && <StartView {...props} />}
            {step && <StepView step={step} {...props} />}
            {view === 'explore' && <ExploreView {...props} />}
            {view === 'features' && <FeaturesView />}
            {view === 'tech' && <TechView />}
            {view === 'done' && <DoneView {...props} />}
          </div>
        </div>
      </main>
      <SiteFooter />
      <Toast message={toast} />
    </div>
  )
}
