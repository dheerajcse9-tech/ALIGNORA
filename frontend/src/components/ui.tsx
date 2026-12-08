// Shared building blocks used across the screens.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Item, Label } from '../types'
import { AlertIcon, CheckIcon, MinusIcon, PencilIcon, QuestionIcon, UserIcon } from './icons'

export function Logo({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const big = size === 'lg'
  return (
    <span className="inline-flex items-center gap-2 select-none" aria-label="ALIGNORA">
      <svg width={big ? 40 : 28} height={big ? 26 : 18} viewBox="0 0 40 26" aria-hidden>
        <path
          d="M2 3c8 0 12 10 20 10M2 23c8 0 12-10 20-10h11"
          fill="none"
          stroke="var(--color-brand-600)"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <circle cx="35" cy="13" r="3.4" fill="var(--color-brand-600)" />
      </svg>
      <span className={`font-display font-bold tracking-tight ${big ? 'text-3xl' : 'text-lg'}`}>ALIGNORA</span>
    </span>
  )
}

const LABEL_STYLE: Record<Label, { text: string; cls: string; Icon: typeof CheckIcon }> = {
  confirmed: { text: 'Confirmed', cls: 'bg-ok-bg text-ok', Icon: CheckIcon },
  unclear: { text: 'Unclear', cls: 'bg-warn-bg text-warn', Icon: QuestionIcon },
  missing: { text: 'Missing', cls: 'bg-miss-bg text-miss', Icon: MinusIcon },
}

/** A label always shows a word and an icon, never colour alone (NFR-9). */
export function LabelBadge({ label }: { label: Label }) {
  const { text, cls, Icon } = LABEL_STYLE[label]
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>
      <Icon width={12} height={12} strokeWidth={3} />
      {text}
    </span>
  )
}

/** FR-20: anything the user decided is visibly theirs. */
export function AssumptionTag() {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-own-bg px-2 py-0.5 text-xs font-medium text-own"
      title="You set this. It is not confirmed by the client."
    >
      <UserIcon width={12} height={12} />
      Freelancer assumption
    </span>
  )
}

/** FR-13: result of the second-model check. */
export function VerificationBadge({ item }: { item: Item }) {
  if (item.source === 'freelancer') return null
  if (item.verification === 'agreed')
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-ok" title="A second AI, from a different company, agreed">
        <CheckIcon width={12} height={12} strokeWidth={3} />
        Verified by 2 models
      </span>
    )
  if (item.verification === 'disagreed')
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-warn">
        <AlertIcon width={12} height={12} />
        Models disagreed
      </span>
    )
  return null
}

interface EditableProps {
  value: string
  onSave: (value: string) => void
  label: string // for screen readers: "Edit <label>"
  multiline?: boolean
  className?: string
  children?: ReactNode // optional custom display
}

/**
 * Click (or press Enter) to edit in place. Enter saves, Shift+Enter adds a new line,
 * Escape cancels, clicking away saves. (FR-9)
 */
export function EditableText({ value, onSave, label, multiline = false, className = '', children }: EditableProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (editing && ref.current) {
      const el = ref.current
      el.focus()
      el.setSelectionRange(el.value.length, el.value.length)
    }
  }, [editing])

  const resize = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }
  useEffect(() => {
    if (editing && ref.current) resize(ref.current)
  }, [editing, draft])

  const save = () => {
    setEditing(false)
    if (draft.trim() !== value.trim()) onSave(draft)
  }

  if (editing) {
    return (
      <textarea
        ref={ref}
        value={draft}
        aria-label={`Edit ${label}`}
        rows={1}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setDraft(value)
            setEditing(false)
          } else if (e.key === 'Enter' && !(multiline && e.shiftKey)) {
            e.preventDefault()
            save()
          }
        }}
        className={`w-full resize-none rounded-md border border-brand-500 bg-white px-2 py-1 outline-none ring-4 ring-brand-100 ${className}`}
      />
    )
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        setDraft(value)
        setEditing(true)
      }}
      aria-label={`Edit ${label}: ${value}`}
      className={`group -mx-1 inline-flex max-w-full items-start gap-1.5 rounded-md px-1 text-left hover:bg-brand-50 ${className}`}
    >
      <span className="min-w-0">{children ?? value}</span>
      <PencilIcon
        width={13}
        height={13}
        className="mt-[0.3em] shrink-0 text-muted opacity-40 transition group-hover:opacity-100 group-focus-visible:opacity-100"
      />
    </button>
  )
}

/** Small "✓ Copied" message (FR-10). */
export function Toast({ message }: { message: string | null }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
      {message && (
        <div className="animate-rise flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white shadow-lg">
          <CheckIcon width={15} height={15} className="text-ok-line" strokeWidth={3} />
          {message}
        </div>
      )}
    </div>
  )
}

/** FR-15: readiness as a ring. Orange below 50%, amber below 80%, green from 80%. */
export function ReadinessRing({ percent, size, label }: { percent: number; size: number; label: string }) {
  const stroke = size >= 40 ? 6 : 3
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const tone = percent >= 80 ? 'text-ok' : percent >= 50 ? 'text-[#c98a0b]' : 'text-[#c2580e]'
  return (
    <span
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={`relative inline-flex shrink-0 items-center justify-center ${tone}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(percent, 2) / 100)}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      {size >= 40 && (
        <span className="absolute font-display text-base font-bold text-ink tabular-nums">{percent}%</span>
      )}
    </span>
  )
}

