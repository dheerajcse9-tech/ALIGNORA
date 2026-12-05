// FR-2 + FR-12: the original request, numbered S1..Sn, always visible.
// Quotes are highlighted; the selected item's words get a strong outline (Evidence Lock).
import { useEffect, useRef } from 'react'
import type { Item, Sentence } from '../types'
import { segmentSentence } from '../lib/evidence'
import { ShieldIcon } from './icons'

const MARK: Record<string, string> = {
  confirmed: 'bg-ok-bg text-ok',
  unclear: 'bg-warn-bg text-warn',
}

interface Props {
  sentences: Sentence[]
  items: Item[]
  selectedId: string | null
  onSelect: (id: string) => void
  showEvidence: boolean
}

export function OriginalRequest({ sentences, items, selectedId, onSelect, showEvidence }: Props) {
  const selectedRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [selectedId])

  const selected = items.find((i) => i.id === selectedId)

  return (
    <section aria-labelledby="original-heading" className="flex h-full flex-col">
      <h2 id="original-heading" className="mb-4 text-xs font-semibold tracking-[0.14em] text-muted uppercase">
        Original request
      </h2>
      <ol className="space-y-3">
        {sentences.map((s) => {
          const isSource = selected?.sentence_ids.includes(s.id)
          return (
            <li key={s.id} className="flex gap-3">
              {showEvidence ? (
                <span
                  className={`mt-0.5 w-7 shrink-0 font-mono text-xs leading-6 ${isSource ? 'font-bold text-brand-600' : 'text-muted'}`}
                >
                  {s.id}
                </span>
              ) : (
                <span
                  aria-hidden
                  className={`w-0.5 shrink-0 rounded-full ${isSource ? 'bg-brand-600' : 'bg-transparent'}`}
                />
              )}
              <p className="min-w-0 text-[15px] leading-7 break-words">
                {segmentSentence(s.id, s.text, items).map((seg, n) => {
                  if (!seg.label) return <span key={n}>{seg.text}</span>
                  const isSel = selectedId !== null && seg.itemIds.includes(selectedId)
                  return (
                    <mark
                      key={n}
                      ref={isSel ? (el) => void (selectedRef.current = el) : undefined}
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelect(seg.itemIds[0])}
                      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(seg.itemIds[0]))}
                      aria-label={`${seg.label}: “${seg.text}”. Show this item`}
                      className={`cursor-pointer rounded px-0.5 py-0.5 transition ${MARK[seg.label]} ${
                        isSel ? 'ring-2 ring-brand-600 ring-offset-1' : 'hover:ring-1 hover:ring-current/40'
                      }`}
                    >
                      {seg.text}
                    </mark>
                  )
                })}
              </p>
            </li>
          )
        })}
      </ol>
      <p className="mt-6 flex items-center gap-1.5 border-t border-dashed border-line pt-3 text-xs text-muted">
        <ShieldIcon width={14} height={14} />
        Phone numbers and emails are masked before analysis
      </p>
    </section>
  )
}
