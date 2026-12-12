// FR-38 spelling help: hints found by code, like “webiste → website”. Only a reading aid for the AI: the client's
// words, quotes and sentence numbers never change. On /new each hint can be switched off; after the review the
// hints that were used are listed beside the client's message.
import type { ReadingAid } from '../types'

const KIND: Record<ReadingAid['kind'], string> = { spelling: 'spelling', short: 'short form', hinglish: 'Hinglish' }

export function SpellingHelp({ aids, off, onToggle }: { aids: ReadingAid[]; off: string[]; onToggle: (word: string) => void }) {
  if (!aids.length) return null
  return (
    <section aria-labelledby="spelling-heading" className="mt-3 rounded-xl border border-line bg-canvas/40 p-3">
      <h3 id="spelling-heading" className="text-xs font-semibold">
        Spelling help for the AI
      </h3>
      <p className="text-xs text-muted">
        Found by code. The client’s words are never changed: quotes stay exactly as written. Tap one to switch it off.
      </p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {aids.map((a) => {
          const on = !off.includes(a.word.toLowerCase())
          return (
            <li key={a.word}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={`${a.word} means ${a.suggestion} (${KIND[a.kind]}): ${on ? 'on' : 'off'}`}
                onClick={() => onToggle(a.word)}
                className={`rounded-full border px-2.5 py-1 text-xs transition ${
                  on ? 'border-brand-100 bg-white text-ink hover:border-brand-500' : 'border-line bg-transparent text-muted line-through'
                }`}
              >
                {a.word} → {a.suggestion}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** After the review: the hints the AI was given, read-only, beside the client's message. */
export function ReadingAidList({ aids }: { aids: ReadingAid[] }) {
  if (!aids.length) return null
  return (
    <div className="mt-5 rounded-lg bg-canvas/60 p-3 text-xs" aria-label="Reading aid">
      <p className="font-semibold text-ink">Reading aid given to the AI</p>
      <p className="mt-0.5 text-muted">Spelling help found by code. The message above and every quote stay exactly as written.</p>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-ink/80">
        {aids.map((a) => (
          <li key={a.word}>
            {a.word} → {a.suggestion}
          </li>
        ))}
      </ul>
    </div>
  )
}
