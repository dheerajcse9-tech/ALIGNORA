// FR-17: the freelancer's side of the client question form: make a link, share it, see if the client answered.
import { useState } from 'react'
import type { Question } from '../types'
import { clientLinks, clientUrl, type ClientLink } from '../lib/clientForm'
import { ApiError } from '../lib/api'
import { shortDate } from '../lib/brief'
import { copyText } from '../lib/clipboard'
import { shareOrder } from '../lib/profile'
import { useAuth } from '../state/auth'
import { CheckIcon, CopyIcon } from './icons'
import { LANGUAGES, type ChatLanguage } from '../lib/chat'

interface Props {
  projectId: string
  projectName: string
  /** The questions a new link sends: the open shortlist (answered ones are not sent again). */
  toSend: Question[]
  links: ClientLink[]
  onChange: () => void // reload links (and status) after a change
  language?: ChatLanguage // FR-18: the client's language chosen on the Questions tab
}

export function ClientLinkPanel({ projectId, projectName, toSend, links, onChange, language = 'en' }: Props) {
  const sendCount = toSend.length // FR-29: the client gets the shortlist only
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [asChat, setAsChat] = useState(false) // FR-39: the link opens straight as a chat
  // FR-18: the language the link opens in: the Questions tab's choice, unless changed here
  const [langPick, setLang] = useState<ChatLanguage | null>(null)
  const lang = langPick ?? language
  const live = links.find((l) => l.active)

  const run = async (job: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await job()
      onChange()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const create = () => run(() => clientLinks.create(projectId, toSend))

  if (!live)
    return (
      <section className="rounded-xl border border-brand-100 bg-brand-50/60 p-4" aria-label="Send questions to your client">
        <p className="font-semibold">Let your client answer in a simple form or a short chat</p>
        <p className="mt-1 text-sm text-muted">
          They open a link on their phone and tap their answers, in a form or a chat in English, Hindi, Telugu or
          Hinglish. No account needed. Their answers come back here, and you
          choose which ones go into the brief. They see only these questions, nothing else.
        </p>
        {links.length > 0 && <p className="mt-2 text-xs text-muted">Your previous link has expired or was cancelled.</p>}
        <button
          type="button"
          onClick={create}
          disabled={busy || sendCount === 0}
          className="mt-3 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {busy ? 'Creating…' : `Create a link for ${sendCount} question${sendCount === 1 ? '' : 's'}`}
        </button>
        {error && <p role="alert" className="mt-2 text-sm text-miss">{error}</p>}
      </section>
    )

  const url = clientUrl(live.token, asChat, lang)
  const message = `Hi! A few quick questions about your ${projectName}, so I can plan the work and give you an accurate price. Takes about a minute, no sign-up: ${url}`

  return (
    <section className="rounded-xl border border-brand-100 bg-brand-50/60 p-4" aria-label="Your client link">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">Client link</p>
        {live.answered_at ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-ok-bg px-2.5 py-0.5 text-xs font-semibold text-ok">
            <CheckIcon width={12} height={12} strokeWidth={3} /> Client answered on {shortDate(live.answered_at)}
          </span>
        ) : (
          <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-muted">Waiting for answers…</span>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="How the link opens">
        <span className="text-muted">Opens as:</span>
        {[
          [false, 'Form or chat (client chooses)'],
          [true, 'Chat'],
        ].map(([value, text]) => (
          <button
            key={String(value)}
            type="button"
            aria-pressed={asChat === value}
            onClick={() => setAsChat(value as boolean)}
            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
              asChat === value ? 'border-brand-600 bg-white text-brand-700' : 'border-line text-muted hover:text-ink'
            }`}
          >
            {text}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Language the link opens in">
        <span className="text-muted">Language:</span>
        {LANGUAGES.map((l) => (
          <button
            key={l.id}
            type="button"
            aria-pressed={lang === l.id}
            onClick={() => setLang(l.id)}
            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
              lang === l.id ? 'border-brand-600 bg-white text-brand-700' : 'border-line text-muted hover:text-ink'
            }`}
          >
            {l.name}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          readOnly
          value={url}
          aria-label="Link for your client"
          onFocus={(e) => e.target.select()}
          className="min-w-0 flex-1 rounded-lg border border-line bg-white px-3 py-2 font-mono text-xs"
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={async () => {
              setCopied(await copyText(url))
              setTimeout(() => setCopied(false), 2000)
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold hover:border-ink"
          >
            <CopyIcon width={14} height={14} /> {copied ? 'Copied' : 'Copy link'}
          </button>
          {shareOrder(user?.profile).map((how, n) =>
            how === 'whatsapp' ? (
              <a
                key={how}
                href={`https://wa.me/?text=${encodeURIComponent(message)}`}
                target="_blank"
                rel="noreferrer"
                className={`rounded-lg px-3 py-2 text-sm font-semibold ${n === 0 ? 'bg-[#1f8a4c] text-white hover:opacity-90' : 'border border-line bg-white hover:border-ink'}`}
              >
                Share on WhatsApp
              </a>
            ) : (
              <a
                key={how}
                href={`mailto:?subject=${encodeURIComponent('A few questions about your project')}&body=${encodeURIComponent(message)}`}
                className={`rounded-lg px-3 py-2 text-sm font-semibold ${n === 0 ? 'bg-ink text-white hover:bg-brand-700' : 'border border-line bg-white hover:border-ink'}`}
              >
                Email it
              </a>
            ),
          )}
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">
        {live.questions.filter((q) => !q.closed).length} questions
        {(live.version ?? 1) > 1 && <> · version {live.version} (you added follow-ups)</>} · works until {shortDate(live.expires_at)} ·{' '}
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => clientLinks.cancel(projectId, live.id))}
          className="font-medium text-miss hover:underline"
        >
          Cancel link
        </button>{' '}
        ·{' '}
        <button type="button" disabled={busy} onClick={create} className="font-medium text-brand-600 hover:underline">
          Make a new link with the current questions
        </button>
      </p>
      {error && <p role="alert" className="mt-2 text-sm text-miss">{error}</p>}
    </section>
  )
}
