// FR-18 Hinglish mode: send the questions in the client's language. The AI translates them on the server and
// code checks each one there (same questions and options, the client's quoted words kept); a question that fails
// stays in English. The freelancer sees the English under every translation before copying.
import { useState } from 'react'
import type { ReviewState } from '../types'
import type { Action } from '../state/reviewReducer'
import { LANGUAGES, translateApi, type ChatLanguage, type TranslatedQuestion } from '../lib/chat'
import { questionsToMarkdownIn } from '../lib/markdown'
import { splitForReview } from '../lib/questions'
import { copyText } from '../lib/clipboard'
import { ApiError } from '../lib/api'
import { CopyIcon } from './icons'

export function ClientLanguageCopy({ state, dispatch }: { state: ReviewState; dispatch: (a: Action) => void }) {
  const language: ChatLanguage = state.clientLanguage ?? 'en'
  const [shown, setShown] = useState<{ key: string; questions: TranslatedQuestion[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const shortlist = splitForReview(state.review).shortlist
  const key = `${language}\n${JSON.stringify(shortlist.map((q) => [q.id, q.text, q.options]))}`
  const name = LANGUAGES.find((l) => l.id === language)?.english ?? 'English'

  const copy = async () => {
    if (language === 'en') return
    setBusy(true)
    setNote(null)
    try {
      const out =
        shown?.key === key
          ? shown.questions
          : (await translateApi.copy(language, shortlist.map((q) => ({ id: q.id, text: q.text, options: q.options })))).questions
      setShown({ key, questions: out })
      const ok = await copyText(questionsToMarkdownIn(state, language, out))
      const kept = out.filter((q) => !q.translated).length
      setNote(
        (ok ? `Copied in ${name}.` : 'Copy failed: select the text below instead.') +
          (kept ? ` ${kept} question${kept > 1 ? 's' : ''} stayed in English (the translation didn’t pass the checks).` : ''),
      )
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : 'The translation isn’t available right now. Copy them in English.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-line bg-white p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">Client’s language:</span>
        <div role="group" aria-label="Client’s language" className="flex flex-wrap gap-1.5">
          {LANGUAGES.map((l) => (
            <button
              key={l.id}
              type="button"
              aria-pressed={language === l.id}
              onClick={() => {
                dispatch({ type: 'set_client_language', language: l.id })
                setNote(null)
              }}
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                language === l.id ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line text-muted hover:text-ink'
              }`}
            >
              {l.name}
            </button>
          ))}
        </div>
        {language !== 'en' && (
          <button
            type="button"
            onClick={copy}
            disabled={busy || shortlist.length === 0}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-brand-600 px-3 py-1.5 text-sm font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-60"
          >
            <CopyIcon width={14} height={14} /> {busy ? 'Translating…' : `Copy in ${name}`}
          </button>
        )}
      </div>
      {language !== 'en' && (
        <p className="mt-1.5 text-xs text-muted">
          Translated by AI and checked by code: the same questions and options, the client’s own words kept. Your client
          link and form open in {name} too. The brief stays in English.
        </p>
      )}
      {note && (
        <p role="status" className="mt-2 text-sm">
          {note}
        </p>
      )}
      {shown?.key === key && (
        <ol className="mt-3 space-y-2 text-sm" aria-label={`Questions in ${name}`}>
          {shown.questions.map((q, n) => (
            <li key={q.id} className="rounded-lg bg-canvas/60 px-3 py-2">
              <p lang={language === 'hinglish' ? 'en' : language}>
                {n + 1}. {q.text}
              </p>
              {q.options.length > 0 && <p className="text-xs text-muted">{q.options.join(' / ')}</p>}
              {q.translated && (
                <p lang="en" className="mt-0.5 text-xs text-muted">
                  English: {q.original}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
