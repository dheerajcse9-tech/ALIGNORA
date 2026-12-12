// FR-17: the page the CLIENT opens from a link (WhatsApp etc.). No account, phone first, one question at a time.
// The client sees only the questions: never the request, the brief or the freelancer's notes.
// M2: questions already accepted are not asked again; a follow-up shows the earlier answer it follows up;
// the page sends the question version it shows, and if the freelancer changed the questions meanwhile, the
// answers are NOT saved: the client is asked to reload, so an answer never lands on a different question.
// FR-39: the same link can open as a chat instead (the client picks, or the link ends in ?chat=1).
// FR-18: the questions can be read in Hinglish, Hindi or Telugu (the link's `lang=` or the client's pick), translated
// by the AI and checked by code on the server; the English stays under each, and the answers saved are the same.
import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { clientForm, type ClientAnswer, type ClientFormData } from '../lib/clientForm'
import { ApiError } from '../lib/api'
import { shortDate } from '../lib/brief'
import { useTitle } from '../lib/useTitle'
import { Logo } from '../components/ui'
import { AlertIcon, ArrowRightIcon, CheckIcon, ShieldIcon } from '../components/icons'
import { ClientChat } from './ClientChat'
import { isLanguage, LANGUAGES, say, translateApi, type ChatLanguage, type TranslatedQuestion } from '../lib/chat'

type Step = 'intro' | number | 'done'

const blank = (question_id: string): ClientAnswer => ({ question_id, choices: [], other: '', not_sure: false })
const hasAnswer = (a: ClientAnswer) => a.choices.length > 0 || a.other.trim() !== '' || a.not_sure

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="px-5 pt-5">
        <Logo />
      </header>
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-5 pt-6 pb-10">{children}</main>
    </div>
  )
}

export function ClientForm() {
  const { token = '' } = useParams()
  const [form, setForm] = useState<ClientFormData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Record<string, ClientAnswer>>({})
  const [step, setStep] = useState<Step>('intro')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [stale, setStale] = useState(false)
  const [search] = useSearchParams()
  const [chat, setChat] = useState(search.get('chat') === '1')
  const [notice, setNotice] = useState<string | null>(null)
  const asked = search.get('lang')
  const [lang, setLang] = useState<ChatLanguage>(isLanguage(asked) ? asked : 'en')
  const [words, setWords] = useState<Record<string, TranslatedQuestion>>({})
  const [loaded, setLoaded] = useState<ChatLanguage>('en') // the language `words` are in
  useTitle(form ? `Questions from ${form.freelancer}` : 'Questions from your freelancer')

  useEffect(() => {
    clientForm
      .open(token)
      .then((f) => {
        setForm(f)
        setAnswers(Object.fromEntries((f.answers ?? []).map((a) => [a.question_id, a])))
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not open the questions. Please try again.'))
  }, [token])

  // FR-18: the questions in the client's language (English needs no AI). If it fails, the form stays in English.
  useEffect(() => {
    if (lang === 'en' || !form) return
    let current = true
    translateApi
      .form(token, lang)
      .then((out) => {
        if (!current) return
        setWords(Object.fromEntries(out.questions.map((q) => [q.id, q])))
        setLoaded(lang)
      })
      .catch((e) => {
        if (!current) return
        setLang('en')
        setNotice(e instanceof ApiError ? e.message : 'The translation isn’t available right now. The questions are shown in English.')
      })
    return () => {
      current = false
    }
  }, [lang, token, form])
  const shownLang: ChatLanguage = lang !== 'en' && loaded === lang ? lang : 'en'
  const translating = lang !== 'en' && loaded !== lang

  if (error)
    return (
      <Shell>
        <div role="alert" className="mt-10 rounded-2xl border border-line bg-white p-6">
          <AlertIcon className="text-miss" />
          <p className="mt-3 font-display text-xl font-bold">This link can’t be used</p>
          <p className="mt-1 text-muted">{error}</p>
        </div>
      </Shell>
    )
  if (!form)
    return (
      <Shell>
        <p role="status" className="mt-10 text-muted">
          Opening your questions…
        </p>
      </Shell>
    )

  const todo = form.questions.filter((q) => !q.done) // already accepted: nothing to do
  const total = todo.length
  const get = (id: string) => answers[id] ?? blank(id)
  const set = (a: ClientAnswer) => setAnswers((all) => ({ ...all, [a.question_id]: a }))

  const send = async () => {
    setSending(true)
    setSendError(null)
    try {
      const open = new Set(todo.map((q) => q.id))
      await clientForm.send(
        token,
        Object.values(answers).filter((a) => open.has(a.question_id) && hasAnswer(a)),
        form.version,
      )
      setStep('done')
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setStale(true)
      setSendError(e instanceof ApiError ? e.message : 'Could not send. Please try again.')
    } finally {
      setSending(false)
    }
  }

  if (total === 0)
    return (
      <Shell>
        <div className="mt-10 text-center">
          <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-ok-bg text-ok">
            <CheckIcon width={32} height={32} strokeWidth={3} />
          </span>
          <h1 className="mt-5 font-display text-3xl font-bold">All done</h1>
          <p className="mt-2 text-lg text-muted">{form.freelancer} has everything needed from these questions. Thank you!</p>
        </div>
      </Shell>
    )

  if (chat)
    return (
      <Shell>
        <ClientChat
          token={token}
          initial={isLanguage(asked) && asked !== 'en' ? asked : undefined}
          onForm={(why) => {
            setChat(false)
            setNotice(why || null)
            if (why) setStep(0)
          }}
        />
      </Shell>
    )

  if (step === 'intro')
    return (
      <Shell>
        <div className="mt-6">
          <p className="text-4xl" aria-hidden>
            👋
          </p>
          <h1 className="mt-3 font-display text-3xl leading-tight font-bold">
            {form.freelancer} has {total} quick question{total > 1 ? 's' : ''} about your {form.project_name}
          </h1>
          {form.updated && (
            <p className="mt-3 rounded-xl border border-brand-100 bg-brand-50 px-3 py-2 text-[15px]">
              {form.freelancer} added a follow-up to one of your answers.
            </p>
          )}
          <p className="mt-3 text-lg text-muted">
            Your answers help {form.freelancer} plan the work and give you an accurate price. It takes about a minute.
            No sign-up.
          </p>
          <ul className="mt-6 space-y-2 text-[15px] text-muted">
            <li className="flex items-center gap-2">
              <CheckIcon className="text-ok" /> Tap an answer, or type your own
            </li>
            <li className="flex items-center gap-2">
              <CheckIcon className="text-ok" /> “Not sure yet” is a fine answer
            </li>
            <li className="flex items-center gap-2">
              <ShieldIcon className="text-ok" /> Only {form.freelancer} sees your answers
            </li>
          </ul>
        </div>
        <button
          type="button"
          onClick={() => setStep(0)}
          className="mt-auto inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-ink py-4 text-lg font-semibold text-white hover:bg-brand-700"
        >
          {Object.keys(answers).length ? 'Change my answers' : 'Start'} <ArrowRightIcon />
        </button>
        <button
          type="button"
          onClick={() => setChat(true)}
          className="mt-3 w-full rounded-2xl border-2 border-line bg-white py-3.5 text-[17px] font-semibold hover:border-ink"
        >
          Answer in a chat instead
          <span className="block text-sm font-normal text-muted">English · हिन्दी · తెలుగు · Hinglish</span>
        </button>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm" role="group" aria-label="Language of the questions">
          <span className="text-muted">Questions in:</span>
          {LANGUAGES.map((l) => (
            <button
              key={l.id}
              type="button"
              aria-pressed={lang === l.id}
              onClick={() => {
                setNotice(null)
                setLang(l.id)
              }}
              className={`rounded-full border px-3 py-1 font-semibold ${
                lang === l.id ? 'border-brand-600 bg-white text-brand-700' : 'border-line text-muted hover:text-ink'
              }`}
            >
              {l.name}
            </button>
          ))}
        </div>
        {translating && (
          <p role="status" className="mt-2 text-center text-sm text-muted">
            Translating the questions…
          </p>
        )}
        {notice && (
          <p role="status" className="mt-2 text-center text-sm text-warn">
            {notice}
          </p>
        )}
      </Shell>
    )

  if (step === 'done')
    return (
      <Shell>
        <div className="mt-10 text-center">
          <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-ok-bg text-ok">
            <CheckIcon width={32} height={32} strokeWidth={3} />
          </span>
          <h1 className="mt-5 font-display text-3xl font-bold">Thank you!</h1>
          <p className="mt-2 text-lg text-muted">Your answers were sent to {form.freelancer}.</p>
          <p className="mt-6 text-sm text-muted">
            Want to change something? You can, until {shortDate(form.expires_at)}.
          </p>
          <button
            type="button"
            onClick={() => setStep(0)}
            className="mt-3 rounded-xl border border-line bg-white px-5 py-2.5 font-semibold hover:border-ink"
          >
            Change my answers
          </button>
        </div>
      </Shell>
    )

  const q = todo[step]
  const a = get(q.id)
  const t = shownLang !== 'en' ? words[q.id] : undefined
  const tr = t?.translated ? t : undefined // the question in the client's language, when it passed the checks
  const labelOf = (opt: string) => (tr && tr.options.length === q.options.length ? tr.options[q.options.indexOf(opt)] : opt)
  const last = step === total - 1
  const next = () => (last ? send() : setStep(step + 1))

  return (
    <Shell>
      {notice && (
        <p role="status" className="mb-4 rounded-xl border border-warn-line bg-warn-bg px-3 py-2 text-sm text-warn">
          {notice}
        </p>
      )}
      <div aria-live="polite">
        <div className="flex items-center justify-between text-sm font-medium text-muted">
          <span>{say('progress', shownLang, { n: step + 1, total })}</span>
          <button type="button" onClick={() => setStep(step === 0 ? 'intro' : step - 1)} className="hover:text-ink">
            ← Back
          </button>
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

        {q.follow_up_to && (
          <div className="mt-6 rounded-xl border border-line bg-white px-3 py-2 text-sm text-muted">
            <p>
              Follow-up to: <span className="text-ink">{q.follow_up_to.question}</span>
            </p>
            {q.follow_up_to.your_answer && (
              <p>
                You said: <span className="text-ink">“{q.follow_up_to.your_answer}”</span>
              </p>
            )}
          </div>
        )}
        <h1
          lang={tr ? (shownLang === 'hinglish' ? 'en' : shownLang) : 'en'}
          className={`${q.follow_up_to ? 'mt-4' : 'mt-8'} font-display text-2xl leading-snug font-bold`}
        >
          {tr ? tr.text : q.text}
        </h1>
        {tr && (
          <p lang="en" className="mt-1 text-sm text-muted">
            {say('inEnglish', shownLang)} {q.text}
          </p>
        )}
        {q.options.length > 0 && <p className="mt-1 text-sm text-muted">{say('tapMany', shownLang)}</p>}
      </div>

      <div className="mt-5 space-y-2.5">
        {q.options.map((opt) => {
          const on = a.choices.includes(opt)
          return (
            <button
              key={opt}
              type="button"
              aria-pressed={on}
              onClick={() =>
                set({
                  ...a,
                  not_sure: false,
                  choices: on ? a.choices.filter((c) => c !== opt) : [...a.choices, opt],
                })
              }
              className={`flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-3.5 text-left text-[17px] font-medium transition ${
                on ? 'border-brand-600 bg-brand-50' : 'border-line bg-white hover:border-brand-100'
              }`}
            >
              <span
                className={`flex size-6 shrink-0 items-center justify-center rounded-md border-2 ${
                  on ? 'border-brand-600 bg-brand-600 text-white' : 'border-line'
                }`}
              >
                {on && <CheckIcon width={14} height={14} strokeWidth={3} />}
              </span>
              {labelOf(opt)}
            </button>
          )
        })}
        <label className="block">
          <span className="sr-only">Your own answer</span>
          <textarea
            value={a.other}
            onChange={(e) => set({ ...a, not_sure: false, other: e.target.value })}
            placeholder={q.options.length ? say('other', shownLang) : say('placeholder', shownLang)}
            rows={q.options.length ? 2 : 3}
            maxLength={1000}
            className="w-full resize-none rounded-2xl border-2 border-line bg-white px-4 py-3 text-[17px] outline-none focus:border-brand-500"
          />
        </label>
        <button
          type="button"
          aria-pressed={a.not_sure}
          onClick={() => {
            set({ ...blank(q.id), not_sure: !a.not_sure })
            if (!a.not_sure && !last) setStep(step + 1)
          }}
          className={`w-full rounded-2xl border-2 px-4 py-3 text-[17px] font-medium transition ${
            a.not_sure ? 'border-warn-line bg-warn-bg text-warn' : 'border-dashed border-line bg-white text-muted hover:text-ink'
          }`}
        >
          {say('notSure', shownLang)}
        </button>
      </div>

      {sendError && (
        <div role="alert" className="mt-4 text-sm text-miss">
          <p>{sendError}</p>
          {stale && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-2 rounded-xl border border-line bg-white px-4 py-2 font-semibold text-ink hover:border-ink"
            >
              Reload the questions
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={next}
        disabled={sending}
        className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-ink py-4 text-lg font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
      >
        {sending ? 'Sending…' : last ? say('sendAll', shownLang) : hasAnswer(a) ? say('next', shownLang) : say('skip', shownLang)}
        {!sending && <ArrowRightIcon />}
      </button>
    </Shell>
  )
}
