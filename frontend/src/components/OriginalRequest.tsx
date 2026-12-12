// FR-2 + FR-12: the original request, numbered S1..Sn, always visible.
// Quotes are highlighted; the selected item's words get a strong outline (Evidence Lock).
import { Fragment, useEffect, useRef } from 'react'
import type { Conflict, DesignRef, Item, ReadingAid, Sentence } from '../types'
import { DesignCard } from './ImageIntake'
import { ReadingAidList } from './SpellingHelp'
import { segmentSentence } from '../lib/evidence'
import { CHAT_LABEL, sourceGroups } from '../lib/intake'
import { ArrowLeftIcon, ChatIcon, ImageIcon, ShieldIcon } from './icons'

// A soft coloured underline, not a solid highlighter, so the message stays easy to read.
const MARK: Record<string, string> = {
  confirmed: 'decoration-[#4fb874] hover:bg-ok-bg',
  unclear: 'decoration-[#e0a526] hover:bg-warn-bg',
}

interface Props {
  sentences: Sentence[]
  items: Item[]
  selectedId: string | null
  onSelect: (id: string) => void
  showEvidence: boolean
  onNew?: () => void
  conflicts?: Conflict[]
  aids?: ReadingAid[]
  references?: DesignRef[] // FR-37: design examples the client shared, as the AI described them
}

export function OriginalRequest({ sentences, items, selectedId, onSelect, showEvidence, onNew, conflicts = [], aids = [], references = [] }: Props) {
  const selectedRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [selectedId])

  const selected = items.find((i) => i.id === selectedId)
  // FR-28: a follow-up decision has no quote of its own; show the sentence that made it relevant.
  // M1c: a conflict shows both of its sentences.
  const conflict = conflicts.find((c) => c.id === selectedId)
  const sourceIds = conflict
    ? conflict.evidence.map((e) => e.sentence_id)
    : selected?.sentence_ids.length
      ? selected.sentence_ids
      : (selected?.because?.sentence_ids ?? [])
  const byBecause = (!!conflict || (!!selected && selected.sentence_ids.length === 0)) && sourceIds.length > 0
  // FR-37: when some of the message was read from images, a small heading shows where each part came from.
  const groups = sentences.some((s) => s.origin) ? sourceGroups(sentences) : []
  const headingBefore = new Map(groups.map((g) => [g.ids[0], g]))

  return (
    <section aria-labelledby="original-heading" className="flex h-full flex-col">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 id="original-heading" className="font-display text-lg font-bold">
            Client’s message
          </h2>
          <p className="mt-0.5 text-sm text-muted">Exactly as sent. Tap an underlined part to see its point.</p>
        </div>
        {onNew && (
          <button
            type="button"
            onClick={onNew}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-muted hover:bg-canvas hover:text-ink"
          >
            <ArrowLeftIcon width={14} height={14} /> New request
          </button>
        )}
      </div>
      <p className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-hidden>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full bg-[#4fb874]" /> Clearly said
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full bg-[#e0a526]" /> Too vague
        </span>
      </p>
      <ol className="space-y-2.5">
        {sentences.map((s) => {
          const isSource = sourceIds.includes(s.id)
          const lead = byBecause && s.id === sourceIds[0]
          const group = headingBefore.get(s.id)
          return (
            <Fragment key={s.id}>
            {group && (
              <li className="flex items-center gap-1.5 pt-2 text-xs font-semibold text-muted first:pt-0">
                {group.origin === CHAT_LABEL ? (
                  <ChatIcon width={13} height={13} />
                ) : group.origin ? (
                  <ImageIcon width={13} height={13} />
                ) : null}
                {group.label}
              </li>
            )}
            <li
              ref={lead ? (el) => void (selectedRef.current = el) : undefined}
              className={`flex gap-3 ${byBecause && isSource ? 'rounded-md bg-brand-50 ring-2 ring-brand-500 ring-offset-2' : ''}`}
            >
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
              <p className="min-w-0 text-base leading-[1.8] break-words text-ink/90">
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
                      className={`cursor-pointer rounded-sm text-inherit underline decoration-2 underline-offset-[5px] transition ${MARK[seg.label]} ${
                        isSel ? 'bg-brand-50 ring-2 ring-brand-500 ring-offset-1' : 'bg-transparent'
                      }`}
                    >
                      {seg.text}
                    </mark>
                  )
                })}
              </p>
            </li>
            </Fragment>
          )
        })}
      </ol>
      {references.length > 0 && (
        <section aria-labelledby="examples-heading" className="mt-5 border-t border-line pt-4">
          <h3 id="examples-heading" className="flex items-center gap-1.5 text-sm font-semibold">
            <ImageIcon width={15} height={15} className="text-muted" /> Examples the client shared
          </h3>
          {references.map((r) => (
            <DesignCard key={r.label} label={r.label} design={r} compact />
          ))}
        </section>
      )}
      <ReadingAidList aids={aids} />
      <p className="mt-6 flex items-center gap-1.5 border-t border-line pt-4 text-xs text-muted">
        <ShieldIcon width={14} height={14} />
        Phone numbers and emails were hidden before any AI read this
      </p>
    </section>
  )
}
