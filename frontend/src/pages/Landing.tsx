// FR-23: the front door. Explains the product in 10 seconds and gets a judge into a review in one click.
// Every claim on this page is true today (accuracy numbers: backend/tests/results/README.md).
import { Link } from 'react-router'
import { LabelBadge } from '../components/ui'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { useTitle } from '../lib/useTitle'
import { ArrowRightIcon, CheckIcon, ShieldIcon } from '../components/icons'

function Mark({ kind, children }: { kind: 'ok' | 'warn'; children: string }) {
  return (
    <mark className={`rounded px-0.5 ${kind === 'ok' ? 'bg-ok-bg text-ok' : 'bg-warn-bg text-warn'}`}>{children}</mark>
  )
}

/** A small, static picture of a real result (the café sample), built from the same badges as the app. */
function HeroDemo() {
  return (
    <div className="rounded-2xl border border-line bg-white p-5 shadow-[0_12px_40px_-16px_rgba(16,19,42,0.25)]">
      <p className="text-xs font-semibold tracking-[0.14em] text-muted uppercase">The client wrote</p>
      <p className="mt-2 rounded-xl bg-canvas px-3.5 py-3 text-[15px] leading-7">
        Hi! Need a <Mark kind="warn">modern</Mark> <Mark kind="ok">website for my café</Mark>{' '}
        <Mark kind="warn">quickly</Mark> pls, opening soon. <Mark kind="ok">I’ll send the logo</Mark>
      </p>
      <p className="mt-5 text-xs font-semibold tracking-[0.14em] text-muted uppercase">ALIGNORA found</p>
      <ul className="mt-2 space-y-2 text-sm">
        <li className="flex flex-wrap items-center gap-2">
          <LabelBadge label="confirmed" />
          <span className="font-semibold">Café website</span>
          <span className="text-muted">“website for my café”</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
            <CheckIcon width={11} height={11} strokeWidth={3} /> Verified by 2 models
          </span>
        </li>
        <li className="flex flex-wrap items-center gap-2">
          <LabelBadge label="unclear" />
          <span className="font-semibold">Style: “modern”</span>
          <span className="text-muted">Minimal? Animations? Dark mode?</span>
        </li>
        <li className="flex flex-wrap items-center gap-2">
          <LabelBadge label="missing" />
          <span className="font-semibold">Budget, pages, features</span>
          <span className="text-muted">never mentioned</span>
        </li>
      </ul>
      <div className="mt-4 rounded-xl bg-[#eceef5] px-3.5 py-3 text-sm">
        <span className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">Top question for the client</span>
        <p className="mt-0.5 font-semibold">“What date do you need the website live by?”</p>
      </div>
    </div>
  )
}

const STEPS = [
  {
    n: '1',
    title: 'Bring the client’s message',
    text: 'Paste it, add screenshots or photos, or import a WhatsApp chat. English, Hinglish or a mix. Or try a sample.',
  },
  {
    n: '2',
    title: 'See what is clear, vague and missing',
    text: 'Every point quotes the client’s exact words. Click it and the words light up in the original message.',
  },
  {
    n: '3',
    title: 'Let the client answer',
    text: 'Send the questions as a simple form or a short chat in English, Hindi, Telugu or Hinglish. You accept each answer.',
  },
  {
    n: '4',
    title: 'Hand over documents and a locked price',
    text: 'A client scope document, a developer SRS and a priced proposal, built by code. The client accepts, and that scope is locked.',
  },
]

const TRUST = [
  { title: 'No made-up facts', text: 'A point is Confirmed only if code finds the client’s exact words in the message.' },
  { title: 'Two AIs check each other', text: 'Models from two different companies. If they disagree, the point stays Unclear.' },
  {
    title: 'Tested, not just claimed',
    text: 'On a 40-request test set: 0 invented facts, 98% of labels right, 99% of missing decisions caught. The scorecard is public.',
  },
  { title: 'Private by default', text: 'Phone numbers and emails are hidden before any AI sees the message.' },
]

const AUDIENCE = [
  {
    who: 'Freelancers',
    text: 'Stop guessing what “modern” or “quickly” means. Know exactly what to ask before you send a price.',
    soon: false,
  },
  {
    who: 'Small teams',
    text: 'Share client projects with your team. Everyone sees who edited last, and a teammate’s newer save is never overwritten.',
    soon: false,
  },
  {
    who: 'Clients',
    text: 'Answer a few simple questions on your phone, one at a time. No account, no long forms.',
    soon: false,
  },
]

export function Landing({ hasReview }: { hasReview: boolean }) {
  useTitle('ALIGNORA · turn a vague client request into a clear project brief')
  return (
    <div className="min-h-screen">
      <SiteHeader />

      <main>
        <div className="mx-auto max-w-6xl px-5 pt-6">
          <Link
            to="/guide"
            className="group flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm transition hover:border-brand-500"
          >
            <span className="rounded-full bg-brand-600 px-2.5 py-0.5 text-xs font-semibold text-white">
              CodeAstra judges
            </span>
            <span className="font-semibold text-ink">Hackathon Demo Guide</span>
            <span className="text-muted">A 5-minute quick demo or a full step-by-step walkthrough of the real app.</span>
            <span className="ml-auto inline-flex items-center gap-1 font-semibold text-brand-700">
              Open the guide <ArrowRightIcon width={14} height={14} className="transition group-hover:translate-x-0.5" />
            </span>
          </Link>
        </div>
        <section className="mx-auto grid max-w-6xl gap-12 px-5 pt-12 pb-16 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-20">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1 text-xs font-medium text-muted">
              <span className="size-1.5 rounded-full bg-ok" /> Free · no sign-up needed
            </span>
            <h1 className="mt-5 font-display text-4xl leading-[1.06] font-bold tracking-tight sm:text-[3.4rem]">
              Turn a vague client message into a brief you can quote from.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted">
              ALIGNORA reads the request, shows what is <b className="text-ok">clear</b>, what is{' '}
              <b className="text-warn">vague</b> and what is <b className="text-miss">missing</b>, quoting the client’s
              own words. Then it asks the client the right questions and turns the answers into a scope document, an
              SRS and a priced proposal the client accepts.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                to="/new"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-ink px-6 py-3.5 font-semibold text-white transition hover:bg-brand-700"
              >
                Paste a client message <ArrowRightIcon />
              </Link>
              <Link
                to="/new?sample=cafe"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-white px-6 py-3.5 font-semibold transition hover:border-ink"
              >
                Try an example
              </Link>
            </div>
            <Link to="/accuracy" className="mt-4 mr-5 inline-block text-sm font-semibold text-brand-700 hover:underline">
              How accurate is it? See the scorecard →
            </Link>
            {hasReview && (
              <Link to="/review" className="mt-4 inline-block text-sm font-semibold text-brand-600 hover:underline">
                Continue your last review →
              </Link>
            )}
          </div>
          <HeroDemo />
        </section>

        <section id="how" className="scroll-mt-20 border-y border-line bg-white py-16">
          <div className="mx-auto max-w-6xl px-5">
            <h2 className="font-display text-3xl font-bold tracking-tight">How it works</h2>
            <p className="mt-2 text-muted">About 10 seconds from message to questions. Minutes from answers to an agreed price.</p>
            <ol className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s) => (
                <li key={s.n} className="rounded-2xl border border-line bg-canvas/60 p-5">
                  <span className="flex size-8 items-center justify-center rounded-full bg-brand-600 font-display font-bold text-white">
                    {s.n}
                  </span>
                  <h3 className="mt-4 font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm text-muted">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="font-display text-3xl font-bold tracking-tight">Why you can trust the result</h2>
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {TRUST.map((t) => (
              <li key={t.title} className="rounded-2xl border border-line bg-white p-5">
                <ShieldIcon className="text-brand-600" />
                <h3 className="mt-3 font-semibold">{t.title}</h3>
                <p className="mt-1 text-sm text-muted">{t.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="who" className="scroll-mt-20 border-t border-line bg-white py-16">
          <div className="mx-auto max-w-6xl px-5">
            <h2 className="font-display text-3xl font-bold tracking-tight">Who it’s for</h2>
            <ul className="mt-8 grid gap-5 md:grid-cols-3">
              {AUDIENCE.map((a) => (
                <li key={a.who} className="rounded-2xl border border-line bg-canvas/60 p-5">
                  <h3 className="flex items-center gap-2 font-semibold">
                    {a.who}
                    {a.soon && (
                      <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">Soon</span>
                    )}
                  </h3>
                  <p className="mt-1 text-sm text-muted">{a.text}</p>
                </li>
              ))}
            </ul>
            <div className="mt-12 flex flex-col items-start gap-4 rounded-2xl bg-ink p-7 text-white sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-display text-2xl font-bold">Got a vague message from a client?</p>
                <p className="mt-1 text-white/70">Paste it now. No sign-up, nothing to install.</p>
              </div>
              <Link
                to="/new"
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-3 font-semibold text-ink hover:bg-brand-50"
              >
                Start a review <ArrowRightIcon />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
