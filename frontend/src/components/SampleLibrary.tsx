// FR-11: the Sample Library on /new. Three featured cards stay on the page; "Browse all samples" opens a dialog with
// every sample, filtered by category. Picking a sample only fills the form (text + project type): nothing is sent
// until the user presses "Review request".
import { useRef, useState } from 'react'
import { PROJECT_TYPE_LABEL } from '../lib/categories'
import {
  DETAIL_LABEL,
  LIBRARY,
  SAMPLE_CATEGORIES,
  type DetailLevel,
  type LibrarySample,
  type SampleCategory,
} from '../lib/samples'
import { ArrowRightIcon, CheckIcon } from './icons'

interface Props {
  featured: LibrarySample[]
  selectedId: string | null
  edited: boolean // the selected sample's text was changed in the box
  onPick: (s: LibrarySample) => void
}

const LEVELS: DetailLevel[] = ['low', 'medium', 'high']

/** Three small bars, filled up to the level, plus the word: never colour alone (NFR-9). */
export function DetailTag({ level }: { level: DetailLevel }) {
  const n = LEVELS.indexOf(level) + 1
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2 py-0.5 text-[11px] font-semibold text-muted">
      <span aria-hidden="true" className="flex items-end gap-px">
        {[1, 2, 3].map((i) => (
          <span
            key={i}
            className={`w-[3px] rounded-sm ${i <= n ? 'bg-brand-600' : 'bg-line'}`}
            style={{ height: 4 + i * 2 }}
          />
        ))}
      </span>
      {DETAIL_LABEL[level]}
    </span>
  )
}

function TypeTag({ s }: { s: LibrarySample }) {
  return (
    <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
      {PROJECT_TYPE_LABEL[s.projectType]}
    </span>
  )
}

export function SampleLibrary({ featured, selectedId, edited, onPick }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<SampleCategory | 'all'>('all')
  const selected = LIBRARY.find((s) => s.id === selectedId)

  const show = () => {
    setOpen(true)
    dialog.current?.showModal()
  }
  const close = () => dialog.current?.close() // the dialog's "close" event resets `open`
  const pickFromLibrary = (s: LibrarySample) => {
    close()
    onPick(s)
  }

  const shown = filter === 'all' ? LIBRARY : LIBRARY.filter((s) => s.category === filter)

  return (
    <section aria-labelledby="samples-heading" className="mt-5 rounded-xl border border-line bg-canvas/50 p-3.5 sm:p-4">
      <h2 id="samples-heading" className="font-display text-base font-bold">
        Explore with sample requests
      </h2>
      <p className="mt-0.5 text-xs leading-relaxed text-muted">
        Not sure what to enter? Choose a real-world client request and see how ALIGNORA turns it into clear,
        actionable requirements.
      </p>

      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {featured.map((s) => {
          const on = s.id === selectedId
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(s)}
              className={`group relative rounded-xl border bg-white px-3 py-2.5 text-left transition duration-150 hover:-translate-y-0.5 hover:border-brand-500 hover:shadow-[0_6px_16px_-10px_rgba(16,19,42,0.35)] motion-reduce:transform-none ${
                on ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-100' : 'border-line'
              }`}
            >
              {on && (
                <span className="absolute top-2 right-2 grid h-5 w-5 place-items-center rounded-full bg-brand-600 text-white">
                  <CheckIcon width={12} height={12} />
                </span>
              )}
              <span className="block pr-6 text-sm font-semibold">{s.title}</span>
              <span className="block text-xs text-muted">{s.hint}</span>
              <span className="mt-2 flex flex-wrap gap-1">
                <TypeTag s={s} />
                <DetailTag level={s.detail} />
              </span>
            </button>
          )
        })}
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted" aria-live="polite">
          {selected ? (
            <>
              <span className="font-semibold text-ink">Selected: {selected.title}</span>
              {edited ? ' (edited)' : ''} · edit the text if you like, then press Review request.
            </>
          ) : (
            'Detailed, vague, SaaS, college, multilingual and change-of-mind requests.'
          )}
        </p>
        <button
          type="button"
          onClick={show}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-semibold text-brand-700 transition hover:border-brand-500 hover:bg-brand-50"
        >
          Browse all {LIBRARY.length} samples <ArrowRightIcon width={14} height={14} />
        </button>
      </div>

      <dialog
        ref={dialog}
        aria-labelledby="library-title"
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === e.currentTarget && close()} // a click on the dark backdrop closes it
        className="mx-auto my-auto max-h-[calc(100dvh-1.5rem)] sm:mt-[6vh] sm:mb-auto sm:max-h-[88vh] w-[min(64rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-line bg-canvas p-0 text-ink shadow-2xl backdrop:bg-ink/50 backdrop:backdrop-blur-[2px]"
      >
        {open && (
          <div className="animate-rise flex max-h-[calc(100dvh-1.5rem)] flex-col sm:max-h-[88vh]">
            <header className="border-b border-line bg-white px-4 pt-4 pb-3 sm:px-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="library-title" className="font-display text-lg font-bold sm:text-xl">
                    Explore with sample requests
                  </h2>
                  <p className="mt-0.5 hidden max-w-2xl text-sm text-muted sm:block">
                    Real-world client messages, from nearly complete to very vague. Pick one, read it in the box, edit
                    it if you like, then review it.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={close}
                  aria-label="Close sample library"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-xl leading-none text-muted transition hover:bg-canvas hover:text-ink"
                >
                  ×
                </button>
              </div>
              <div role="group" aria-label="Filter by category" className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
                {[{ id: 'all' as const, label: 'All' }, ...SAMPLE_CATEGORIES].map((c) => {
                  const n = c.id === 'all' ? LIBRARY.length : LIBRARY.filter((s) => s.category === c.id).length
                  const on = filter === c.id
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setFilter(c.id)}
                      className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold whitespace-nowrap transition ${
                        on ? 'border-ink bg-ink text-white' : 'border-line bg-white text-muted hover:border-brand-500 hover:text-ink'
                      }`}
                    >
                      {c.label} <span className={on ? 'text-white/70' : 'text-muted/70'}>{n}</span>
                    </button>
                  )
                })}
              </div>
            </header>

            <ul className="grid gap-3 overflow-y-auto p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3" aria-label="Sample requests">
              {shown.map((s) => {
                const on = s.id === selectedId
                return (
                  <li
                    key={s.id}
                    className={`flex flex-col rounded-xl border bg-white p-3.5 transition duration-150 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_-12px_rgba(16,19,42,0.35)] motion-reduce:transform-none ${
                      on ? 'border-brand-500 ring-2 ring-brand-100' : 'border-line hover:border-brand-500'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[15px] leading-snug font-semibold">{s.title}</h3>
                      {on && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                          <CheckIcon width={11} height={11} /> Selected
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      <TypeTag s={s} />
                      <DetailTag level={s.detail} />
                      {s.original && (
                        <span className="rounded-full border border-line px-2 py-0.5 text-[11px] font-semibold text-muted">Classic</span>
                      )}
                    </div>
                    <p className="mt-2 text-[13px] leading-snug text-muted">{s.summary}</p>
                    <p className="mt-2 line-clamp-2 border-l-2 border-line pl-2 text-xs text-muted/90 italic">“{s.text}”</p>
                    <details className="group/d mt-2 text-xs">
                      <summary className="cursor-pointer font-semibold text-brand-700 select-none">What this sample tests</summary>
                      <p className="mt-1 leading-relaxed text-muted">{s.tests}</p>
                    </details>
                    <div className="mt-auto pt-3">
                    <button
                      type="button"
                      onClick={() => pickFromLibrary(s)}
                      aria-label={`Use this sample: ${s.title}`}
                      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                        on ? 'border border-brand-500 bg-brand-50 text-brand-700 hover:bg-brand-100' : 'bg-ink text-white hover:bg-brand-700'
                      }`}
                    >
                      {on ? (edited ? 'Use the original text again' : 'Use this sample again') : 'Use this sample'}
                    </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </dialog>
    </section>
  )
}
