// FR-39 Clarify Chat: the client's link opened as a chat. One question at a time, most important first, in the
// language the client picks. Each reply is saved on the server straight away, word for word; the server decides
// whether to ask one follow-up. If the chat can't start (the AI is down), the client gets the normal form.
import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../lib/api'
import {
  afterReply,
  beginChat,
  chatApi,
  LANGUAGES,
  optionsNow,
  replyText,
  say,
  type ChatLanguage,
  type ChatStart,
  type ChatState,
} from '../lib/chat'
import { ArrowRightIcon, CheckIcon } from '../components/icons'

interface Props {
  token: string
  /** Switch to the normal form, with a message saying why. */
  onForm: (notice: string) => void
  /** FR-18: the link asked for this language (`lang=`): the chat starts in it straight away. */
  initial?: ChatLanguage
}

export function ClientChat({ token, onForm, initial }: Props) {
  const [start, setStart] = useState<ChatStart | null>(null)
  const [state, setState] = useState<ChatState | null>(null)
  const [starting, setStarting] = useState<ChatLanguage | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stale, setStale] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' })
    if (state && !state.done) box.current?.focus()
  }, [state])

  const choose = async (language: ChatLanguage) => {
    setStarting(language)
    setError(null)
    try {
      const s = await chatApi.start(token, language)
      setStart(s)
      setState(beginChat(s))
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 410)) setError(e.message)
      else onForm(e instanceof ApiError && e.status === 503 ? e.message : 'The chat couldn’t start. Here are the questions as a form.')
    } finally {
      setStarting(null)
    }
  }

  // FR-18: a link made in the client's language starts the chat in it straight away
  const autoStarted = useRef(false)
  useEffect(() => {
    if (!initial || autoStarted.current) return
    autoStarted.current = true
    void choose(initial)
  })

  if (!start || !state)
    return (
      <div className="mt-4">
        <h1 className="font-display text-2xl leading-snug font-bold">Choose your language</h1>
        <p className="mt-1 text-muted" lang="hi">
          अपनी भाषा चुनें · <span lang="te">మీ భాష ఎంచుకోండి</span>
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          {LANGUAGES.map((l) => (
            <button
              key={l.id}
              type="button"
              disabled={starting !== null}
              onClick={() => choose(l.id)}
              aria-label={`Chat in ${l.english}`}
              className="rounded-2xl border-2 border-line bg-white px-4 py-5 text-lg font-semibold hover:border-brand-500 disabled:opacity-60"
            >
              {starting === l.id ? 'Starting…' : l.name}
            </button>
          ))}
        </div>
        {error && (
          <p role="alert" className="mt-4 text-miss">
            {error}
          </p>
        )}
        <button type="button" onClick={() => onForm('')} className="mt-6 text-sm font-medium text-brand-600 hover:underline">
          Use the form instead
        </button>
      </div>
    )

  const language = start.language
  const q = start.questions[state.index]
  const options = optionsNow(state, start)
  const labelOf = (value: string) => options.find((o) => o.value === value)?.label ?? value

  const send = async (notSure = false, skip = false) => {
    if (!q || busy) return
    const reply = skip || notSure ? '' : typed.trim()
    const choices = skip || notSure ? [] : picked
    setBusy(true)
    setError(null)
    try {
      let followUp = null
      if (!skip && (reply || choices.length || notSure)) {
        const r = await chatApi.reply(token, {
          version: start.version,
          question_id: q.id,
          reply,
          choices,
          not_sure: notSure,
          follow_up: Boolean(state.followUp),
          language,
        })
        followUp = r.follow_up
      }
      const shown = replyText(choices.map(labelOf), reply, notSure, language)
      const next = afterReply(state, start, shown, followUp)
      setState(next)
      setPicked([])
      setTyped('')
      if (next.done) chatApi.finish(token, start.version).catch(() => {}) // the summary is only a suggestion
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setStale(true)
      setError(e instanceof ApiError ? e.message : 'Could not send. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-2 flex flex-1 flex-col">
      {!state.done && (
        <p className="text-sm font-medium text-muted" aria-live="polite">
          {say('progress', language, { n: state.index + 1, total: start.questions.length })}
        </p>
      )}
      <div role="log" aria-label="Chat" aria-live="polite" className="mt-3 flex flex-col gap-2.5" lang={language === 'hinglish' ? 'en' : language}>
        {state.bubbles.map((b, n) =>
          b.from === 'bot' ? (
            <div key={n} className="max-w-[88%] self-start rounded-2xl rounded-bl-md border border-line bg-white px-4 py-2.5 text-[17px]">
              {b.note && <p className="mb-1 text-sm text-muted">{b.note}</p>}
              <p>{b.text}</p>
              {b.english && (
                <p className="mt-1 text-sm text-muted" lang="en">
                  {b.english}
                </p>
              )}
            </div>
          ) : (
            <p key={n} className="max-w-[88%] self-end rounded-2xl rounded-br-md bg-brand-600 px-4 py-2.5 text-[17px] text-white">
              {b.text}
            </p>
          ),
        )}
      </div>

      {state.done ? (
        <div className="mt-8 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-ok-bg text-ok">
            <CheckIcon width={28} height={28} strokeWidth={3} />
          </span>
        </div>
      ) : (
        <form
          className="mt-auto space-y-2.5 pt-4 pb-2"
          onSubmit={(e) => {
            e.preventDefault()
            send()
          }}
        >
          {options.length > 0 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Answers to tap">
              {options.map((o) => {
                const on = picked.includes(o.value)
                return (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setPicked(on ? picked.filter((p) => p !== o.value) : [...picked, o.value])}
                    className={`rounded-full border-2 px-3.5 py-1.5 text-[15px] font-medium ${
                      on ? 'border-brand-600 bg-brand-50' : 'border-line bg-white hover:border-brand-100'
                    }`}
                  >
                    {on && '✓ '}
                    {o.label}
                  </button>
                )
              })}
            </div>
          )}
          <label className="block">
            <span className="sr-only">Your answer</span>
            <textarea
              ref={box}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  send()
                }
              }}
              rows={2}
              maxLength={1000}
              placeholder={say('placeholder', language)}
              className="w-full resize-none rounded-2xl border-2 border-line bg-white px-4 py-3 text-[17px] outline-none focus:border-brand-500"
            />
          </label>
          {error && (
            <div role="alert" className="text-sm text-miss">
              <p>{error}</p>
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
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => send(true)}
              className="rounded-2xl border-2 border-dashed border-line bg-white px-3 py-3 text-[15px] font-medium text-muted hover:text-ink"
            >
              {say('notSure', language)}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => send(false, true)}
              className="rounded-2xl px-3 py-3 text-[15px] font-medium text-muted hover:text-ink"
            >
              {say('skip', language)}
            </button>
            <button
              type="submit"
              disabled={busy || (!typed.trim() && picked.length === 0)}
              className="ml-auto inline-flex items-center gap-2 rounded-2xl bg-ink px-5 py-3 text-lg font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {busy ? '…' : say('send', language)} <ArrowRightIcon />
            </button>
          </div>
        </form>
      )}
      {/* scrolled into view after each step: the newest message and the answer box are both on screen */}
      <div ref={end} />
    </div>
  )
}
