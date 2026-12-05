// FR-1 + FR-11: paste a request (or pick a sample) and start a review. No login.
// /new?sample=cafe fills the box with a sample (the landing page's "Try an example").
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { ProjectType } from '../types'
import { MAX_CHARS, validateRequest } from '../lib/api'
import { SAMPLES } from '../lib/samples'
import { PROJECT_TYPE_LABEL } from '../lib/categories'
import { LabelBadge } from '../components/ui'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { useTitle } from '../lib/useTitle'
import { AlertIcon, ArrowRightIcon, ShieldIcon } from '../components/icons'

const STEPS = [
  'Masking phone numbers and emails',
  'Numbering every sentence',
  'Extracting requirements with quotes',
  'Checking every quote against the original',
  'Second model double-checks confirmed points',
  'Finding missing decisions and ranking questions',
]

interface Props {
  busy: boolean
  error: string | null
  onSubmit: (text: string, projectType: ProjectType | 'auto') => void
}

function Progress() {
  const [step, setStep] = useState(0)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 1100)
    const s = setTimeout(() => setSlow(true), 15000)
    return () => {
      clearInterval(t)
      clearTimeout(s)
    }
  }, [])
  return (
    <>
    {slow && (
      <p role="status" className="mb-4 rounded-lg bg-warn-bg px-3 py-2 text-sm text-warn">
        Waking up the server. Free hosting sleeps when nobody uses it, so the first review can take up to a minute.
        Later reviews take a few seconds.
      </p>
    )}
    <ol className="space-y-2.5 py-2" aria-live="polite">
      {STEPS.map((s, n) => (
        <li key={s} className={`flex items-center gap-3 text-sm ${n > step ? 'text-muted/50' : ''}`}>
          <span
            className={`size-2.5 shrink-0 rounded-full ${
              n < step ? 'bg-ok' : n === step ? 'animate-pulse bg-brand-500' : 'bg-line'
            }`}
          />
          {s}
          {n === step && <span className="sr-only">(in progress)</span>}
        </li>
      ))}
    </ol>
    </>
  )
}

export function NewReview({ busy, error, onSubmit }: Props) {
  useTitle('New review · ALIGNORA')
  const [params] = useSearchParams()
  const [text, setText] = useState(() => SAMPLES.find((s) => s.id === params.get('sample'))?.text ?? '')
  const [projectType, setProjectType] = useState<ProjectType | 'auto'>('auto')
  const [touched, setTouched] = useState(false)

  const problem = touched ? validateRequest(text) : null
  const shown = error ?? problem
  const over = text.length > MAX_CHARS

  const submit = () => {
    setTouched(true)
    if (!validateRequest(text)) onSubmit(text, projectType)
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />

      <main className="mx-auto grid max-w-6xl gap-8 px-5 pt-8 pb-16 lg:grid-cols-[1.25fr_1fr] lg:gap-12 lg:pt-12">
        <section aria-label="Start a review" className="rounded-2xl border border-line bg-white p-5 shadow-[0_8px_30px_-12px_rgba(16,19,42,0.15)] sm:p-6">
          {busy ? (
            <div className="min-h-[22rem]">
              <p className="font-display text-xl font-bold">Reviewing the request…</p>
              <p className="mb-5 text-sm text-muted">Usually under 10 seconds.</p>
              <Progress />
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                submit()
              }}
            >
              <label htmlFor="request" className="font-display text-lg font-bold">
                Paste the client’s request
              </label>
              <p className="mb-3 text-sm text-muted">A WhatsApp message, email or chat. Any length up to about 2,500 words.</p>
              <textarea
                id="request"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={9}
                placeholder="e.g. Hi! Need a modern website for my café, quickly pls. I'll send the logo."
                aria-invalid={!!shown}
                aria-describedby="request-help"
                className={`w-full resize-y rounded-xl border bg-canvas/50 p-3.5 text-[15px] leading-relaxed outline-none transition focus:bg-white focus:ring-4 ${
                  shown ? 'border-miss focus:ring-miss-bg' : 'border-line focus:border-brand-500 focus:ring-brand-100'
                }`}
              />
              <div id="request-help" className="mt-1.5 flex items-start justify-between gap-3 text-xs">
                <span className="flex items-start gap-1 text-miss" role={shown ? 'alert' : undefined}>
                  {shown && (
                    <>
                      <AlertIcon width={14} height={14} className="mt-px shrink-0" /> {shown}
                    </>
                  )}
                </span>
                <span className={`shrink-0 tabular-nums ${over ? 'font-semibold text-miss' : 'text-muted'}`}>
                  {text.length.toLocaleString()} / {MAX_CHARS.toLocaleString()}
                </span>
              </div>

              <div className="mt-4">
                <p className="mb-2 text-sm font-medium">No request handy? Try a sample:</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {SAMPLES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setText(s.text)
                        setTouched(false)
                      }}
                      className={`rounded-xl border px-3 py-2 text-left transition hover:border-brand-500 hover:bg-brand-50 ${
                        text === s.text ? 'border-brand-500 bg-brand-50' : 'border-line'
                      }`}
                    >
                      <span className="block text-sm font-semibold">{s.title}</span>
                      <span className="block text-xs text-muted">{s.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                <label className="flex items-center gap-2 text-sm text-muted">
                  Project type
                  <select
                    value={projectType}
                    onChange={(e) => setProjectType(e.target.value as ProjectType | 'auto')}
                    className="rounded-lg border border-line bg-white px-2 py-1.5 text-sm text-ink"
                  >
                    <option value="auto">Auto-detect</option>
                    {Object.entries(PROJECT_TYPE_LABEL).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-ink px-5 py-3 font-semibold text-white transition hover:bg-brand-700 sm:ml-auto"
                >
                  Review request <ArrowRightIcon />
                </button>
              </div>

              <p className="mt-4 flex items-center gap-1.5 text-xs text-muted">
                <ShieldIcon width={14} height={14} className="shrink-0" />
                Phone numbers and emails are masked before analysis. Nothing is stored.
              </p>
            </form>
          )}
        </section>
        <aside className="order-first lg:order-last lg:pt-2">
          <h1 className="font-display text-3xl font-bold tracking-tight">New review</h1>
          <p className="mt-2 text-muted">
            Paste what the client sent. You’ll get every point labelled with the client’s own words, an editable brief,
            a deliverables checklist and the questions to ask.
          </p>
          <ul className="mt-6 space-y-3 text-[15px]">
            <li className="flex items-start gap-3">
              <LabelBadge label="confirmed" />
              <span className="text-muted">Clearly stated. Quoted, and checked against the original.</span>
            </li>
            <li className="flex items-start gap-3">
              <LabelBadge label="unclear" />
              <span className="text-muted">Mentioned, but too vague to act on, like “modern” or “quickly”.</span>
            </li>
            <li className="flex items-start gap-3">
              <LabelBadge label="missing" />
              <span className="text-muted">Not mentioned at all, but needed. It becomes a question, never a guess.</span>
            </li>
          </ul>
        </aside>
      </main>

      <SiteFooter />
    </div>
  )
}
