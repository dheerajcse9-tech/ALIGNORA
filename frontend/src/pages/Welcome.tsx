// FR-27: three quick questions after sign-up, one per screen, each skippable. The answers shape the dashboard.
// Also used later to change the answers (/welcome?next=/dashboard). Guests never see it.
import { useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { account, type Profile } from '../lib/account'
import { ApiError, LIVE } from '../lib/api'
import { EMPTY_PROFILE, WELCOME_QUESTIONS } from '../lib/profile'
import { useTitle } from '../lib/useTitle'
import { useAuth } from '../state/auth'
import { Logo } from '../components/ui'
import { ArrowRightIcon, CheckIcon } from '../components/icons'

const safeNext = (n: string | null) => (n && n.startsWith('/') && !n.startsWith('//') ? n : '/dashboard')

export function Welcome() {
  useTitle('Welcome · ALIGNORA')
  const { user, ready, setUser } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const editing = user?.profile != null
  const [answers, setAnswers] = useState<Profile>(() => user?.profile ?? EMPTY_PROFILE)
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!LIVE) return <Navigate to="/" replace />
  if (ready && !user) return <Navigate to="/login?mode=signup" replace />
  if (!user) return null

  const total = WELCOME_QUESTIONS.length
  const q = WELCOME_QUESTIONS[step]
  const last = step === total - 1
  const picked = (v: string) => (q.multi ? (answers[q.key] as string[]).includes(v) : answers[q.key] === v)
  const answered = q.multi ? (answers[q.key] as string[]).length > 0 : answers[q.key] !== null

  const finish = async (profile: Profile) => {
    setSaving(true)
    setError(null)
    try {
      setUser(await account.saveProfile(profile))
      navigate(next, { replace: true })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save your answers. You can try again or skip.')
      setSaving(false)
    }
  }

  const forward = (profile: Profile) => (last ? finish(profile) : setStep(step + 1))

  const choose = (v: string) => {
    if (q.multi) {
      const list = answers[q.key] as string[]
      setAnswers({ ...answers, [q.key]: list.includes(v) ? list.filter((x) => x !== v) : [...list, v] })
    } else {
      const updated = { ...answers, [q.key]: answers[q.key] === v ? null : v }
      setAnswers(updated)
      if (updated[q.key] !== null) setTimeout(() => forward(updated), 250) // one answer: move on by itself
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="flex items-center justify-between px-5 pt-5">
        <Logo />
        <button
          type="button"
          disabled={saving}
          onClick={() => (editing ? navigate(next) : finish(answers))}
          className="text-sm font-medium text-muted hover:text-ink"
        >
          {editing ? 'Cancel' : 'Skip all'}
        </button>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pt-8 pb-10">
        <p className="text-sm font-semibold text-brand-600">
          {editing ? 'Change your answers' : `Welcome, ${user.name.split(' ')[0]}! 3 quick questions`}
        </p>
        <p className="text-sm text-muted">So your dashboard fits how you work. Skip anything you like.</p>

        <div className="mt-6" aria-live="polite">
          <div className="flex items-center justify-between text-sm font-medium text-muted">
            <span>
              Question {step + 1} of {total}
            </span>
            {step > 0 && (
              <button type="button" onClick={() => setStep(step - 1)} className="hover:text-ink">
                ← Back
              </button>
            )}
          </div>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-line"
            role="progressbar"
            aria-valuenow={step + 1}
            aria-valuemin={1}
            aria-valuemax={total}
            aria-label="Progress"
          >
            <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${((step + 1) / total) * 100}%` }} />
          </div>

          <h1 key={q.key} className="anim-rise mt-8 font-display text-3xl leading-tight font-bold">
            {q.title}
          </h1>
          <p className="mt-1 text-muted">{q.help}</p>
        </div>

        <div key={`opts-${q.key}`} className="anim-rise mt-6 grid gap-3 sm:grid-cols-2" role="group" aria-label={q.title}>
          {q.options.map((o) => {
            const on = picked(o.value)
            return (
              <button
                key={o.value}
                type="button"
                aria-pressed={on}
                onClick={() => choose(o.value)}
                className={`relative flex items-center gap-3 rounded-2xl border-2 p-4 text-left transition ${
                  on
                    ? 'border-brand-600 bg-brand-50 shadow-[0_8px_24px_-14px_rgba(79,70,229,0.6)]'
                    : 'border-line bg-white hover:border-brand-100 hover:shadow-sm'
                }`}
              >
                <span
                  className={`flex size-12 shrink-0 items-center justify-center rounded-xl text-2xl ${on ? 'bg-white' : 'bg-canvas'}`}
                  aria-hidden
                >
                  {o.emoji}
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold">{o.label}</span>
                  <span className="block text-sm text-muted">{o.hint}</span>
                </span>
                {on && (
                  <span className="absolute top-2.5 right-2.5 flex size-5 items-center justify-center rounded-full bg-brand-600 text-white">
                    <CheckIcon width={12} height={12} strokeWidth={3.5} />
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {error && (
          <p role="alert" className="mt-4 text-sm text-miss">
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={saving}
          onClick={() => forward(answers)}
          className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-ink py-4 text-lg font-semibold text-white hover:bg-brand-700 disabled:opacity-60 sm:mt-10"
        >
          {saving ? 'Saving…' : last ? (editing ? 'Save answers' : 'Show my dashboard') : answered ? 'Next' : 'Skip'}
          {!saving && <ArrowRightIcon />}
        </button>
        <p className="mt-3 text-center text-xs text-muted">You can change these any time from My work.</p>
      </main>
    </div>
  )
}
