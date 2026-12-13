// FR-41: Instant Proposal + Scope Lock. The freelancer sets a rate card once; code prices the agreed scope
// (the AI never sets a price); open points say "priced once decided". Signed in, the proposal is sent on a
// no-login link; when the client accepts, that version is locked, and a later client message is checked
// against it by the same pipeline: already included, a change (priced from the rate card) or a conflict.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReviewState } from '../types'
import type { Action } from '../state/reviewReducer'
import {
  buildChangeRequest,
  buildProposal,
  compareToLocked,
  daysText,
  EMPTY_RATES,
  EXAMPLE_RATES,
  hasRates,
  money,
  proposalToDoc,
  snapshotOf,
  UNIT_LABEL,
  type ProposalSnapshot,
  type RateCard,
  type RateKey,
  type ScopeChange,
} from '../lib/proposal'
import { proposalsApi, proposalUrl, rates as ratesApi, type ProposalVersion } from '../lib/proposalApi'
import { docToMarkdown } from '../lib/documents'
import { ApiError, reviewRequest } from '../lib/api'
import { shortDate } from '../lib/brief'
import { copyText } from '../lib/clipboard'
import { useAuth } from '../state/auth'
import { DocumentView } from './DocumentView'
import { usePrintDoc } from './PrintDoc'
import { AssumptionTag, EditableText } from './ui'
import { CopyIcon, PlusIcon, TrashIcon, UndoIcon } from './icons'

interface Props {
  state: ReviewState
  dispatch: (a: Action) => void
  onToast: (message: string) => void
  /** Set for a saved project (signed in): send for acceptance, lock, change requests. */
  projectId?: string
  preparedBy?: string | null
}

const input = 'w-full rounded-md border border-line bg-white px-2 py-1.5 text-sm tabular-nums'
const toNumber = (v: string) => (v.trim() === '' ? 0 : Math.max(0, Number(v) || 0))

// ---------- rate card ----------
function RateCardForm({ card, onSave, signedIn }: { card: RateCard; onSave: (c: RateCard) => Promise<void>; signedIn: boolean }) {
  const [draft, setDraft] = useState(card)
  const [busy, setBusy] = useState(false)
  // shown for as long as the saved prices are still the example's, so nobody sends example prices by mistake
  const example =
    hasRates(card) &&
    card.dayRate === EXAMPLE_RATES.dayRate &&
    (['base', 'page', 'feature', 'integration'] as const).every(
      (k) => card[k].price === EXAMPLE_RATES[k].price && card[k].days === EXAMPLE_RATES[k].days,
    )
  const rows: { key: RateKey; label: string }[] = [
    { key: 'base', label: 'Base fee (setup, testing, launch)' },
    { key: 'page', label: 'Each page or screen' },
    { key: 'feature', label: 'Each feature' },
    { key: 'integration', label: 'Each integration (payments, shipping, maps…)' },
  ]
  const save = async (c: RateCard) => {
    setBusy(true)
    try {
      await onSave(c)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section aria-label="Your rate card" className="rounded-xl border border-line bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-semibold">Your rate card</p>
        <p className="text-xs text-muted">{signedIn ? 'Saved to your account, used for every project' : 'Saved in this browser'}</p>
      </div>
      <div className="mt-3 grid gap-2">
        <div className="hidden grid-cols-[1fr_8rem_6rem] gap-2 text-xs font-semibold text-muted sm:grid">
          <span />
          <span>Price (₹)</span>
          <span>Days</span>
        </div>
        {rows.map((r) => (
          <div key={r.key} className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[1fr_8rem_6rem]">
            <span className="col-span-2 text-sm sm:col-span-1">{r.label}</span>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              aria-label={`${r.label}: price in rupees`}
              className={input}
              value={draft[r.key].price || ''}
              placeholder="0"
              onChange={(e) => setDraft({ ...draft, [r.key]: { ...draft[r.key], price: toNumber(e.target.value) } })}
            />
            <input
              type="number"
              min={0}
              step={0.5}
              inputMode="decimal"
              aria-label={`${r.label}: days`}
              className={input}
              value={draft[r.key].days || ''}
              placeholder="0"
              onChange={(e) => setDraft({ ...draft, [r.key]: { ...draft[r.key], days: toNumber(e.target.value) } })}
            />
          </div>
        ))}
        <div className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[1fr_8rem_6rem]">
          <span className="col-span-2 text-sm sm:col-span-1">Day rate (for lines you add by time)</span>
          <input
            type="number"
            min={0}
            aria-label="Day rate in rupees"
            className={input}
            value={draft.dayRate || ''}
            placeholder="0"
            onChange={(e) => setDraft({ ...draft, dayRate: toNumber(e.target.value) })}
          />
        </div>
      </div>
      {example && (
        <p className="mt-2 rounded-md bg-warn-bg px-2 py-1 text-xs text-warn">Example rates are in use. Change them to your own prices.</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => save(draft)}
          className="rounded-lg bg-ink px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
        >
          Save rates
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => save(EXAMPLE_RATES)}
          className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold hover:border-ink disabled:opacity-60"
        >
          Use example rates
        </button>
      </div>
    </section>
  )
}

// ---------- the scope check (after the client accepted) ----------
const CHANGE_STYLE: Record<ScopeChange['status'], { label: string; cls: string }> = {
  included: { label: 'Already included', cls: 'bg-ok-bg text-ok' },
  change: { label: 'Change', cls: 'bg-own-bg text-own' },
  conflict: { label: 'Conflict', cls: 'bg-miss-bg text-miss' },
}

function ScopeCheck({
  locked,
  card,
  projectType,
  onSend,
}: {
  locked: ProposalVersion
  card: RateCard
  projectType: ReviewState['review']['project_type']
  onSend: (s: ProposalSnapshot) => Promise<void>
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [changes, setChanges] = useState<ScopeChange[] | null>(null)
  const request = useMemo(() => (changes ? buildChangeRequest(changes, card, locked) : null), [changes, card, locked])

  const check = async () => {
    setBusy(true)
    setError(null)
    try {
      const review = await reviewRequest(text, projectType)
      setChanges(compareToLocked(locked.snapshot.scope, review))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not check the message. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Check a new client message" className="rounded-xl border border-line bg-white p-4">
      <p className="font-semibold">Check a new client message against the accepted scope</p>
      <p className="mt-1 text-sm text-muted">
        Paste what the client wrote. The same review runs on it, and code compares each point with v{locked.number}:
        already included, a change (priced from your rate card) or a conflict.
      </p>
      <label className="sr-only" htmlFor="scope-check-text">
        The client’s new message
      </label>
      <textarea
        id="scope-check-text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        placeholder="e.g. Can we also add a wishlist and a blog? And we'd like cash on delivery after all."
        className="mt-2 w-full rounded-lg border border-line p-3 text-sm"
      />
      <button
        type="button"
        onClick={check}
        disabled={busy || text.trim().length < 3}
        className="mt-2 rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
      >
        {busy ? 'Checking…' : 'Check against the accepted scope'}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-miss">
          {error}
        </p>
      )}
      {changes && (
        <div className="mt-4" aria-label="Scope check results">
          {changes.length === 0 ? (
            <p className="text-sm text-muted">No requirement found in this message.</p>
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {changes.map((c, n) => {
                // the change request has one line per "change", in the same order
                const k = changes.slice(0, n).filter((x) => x.status === 'change').length
                const line = c.status === 'change' ? request?.lines[k] : undefined
                return (
                  <li key={n} className="flex flex-wrap items-start gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${CHANGE_STYLE[c.status].cls}`}>
                      {CHANGE_STYLE[c.status].label}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{c.text}</span>
                      <span className="block text-xs text-muted">
                        {c.sentenceIds.join(', ')}: “{c.quote}” · {c.reason}
                      </span>
                    </span>
                    {line && line.price > 0 && (
                      <span className="font-semibold tabular-nums">
                        +{money(line.price)}, +{daysText(line.days)}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {request && request.lines.length > 0 && (
            <button
              type="button"
              onClick={() => onSend(request)}
              className="mt-3 rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Send change request ({request.total > 0 ? `+${money(request.total)}` : money(0)}, +{daysText(request.days)})
            </button>
          )}
        </div>
      )}
    </section>
  )
}

// ---------- the tab ----------
const STATUS_TEXT: Record<ProposalVersion['status'], string> = {
  waiting: 'Waiting for the client',
  accepted: 'Accepted · locked',
  cancelled: 'Replaced or cancelled',
  expired: 'Link expired',
}

export function ProposalTab({ state, dispatch, onToast, projectId, preparedBy }: Props) {
  const { user } = useAuth()
  const signedIn = Boolean(user)
  const [card, setCard] = useState<RateCard>(EMPTY_RATES)
  const [versions, setVersions] = useState<ProposalVersion[]>([])
  const [viewing, setViewing] = useState<ProposalVersion | null>(null)
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [newLine, setNewLine] = useState({ text: '', price: '', days: '' })
  const { print, portal } = usePrintDoc()

  useEffect(() => {
    ratesApi.load(signedIn).then(setCard).catch(() => setCard(EMPTY_RATES))
  }, [signedIn])

  const load = useCallback(() => {
    if (!projectId) return
    proposalsApi.list(projectId).then(setVersions).catch(() => {})
  }, [projectId])
  useEffect(load, [load])

  const proposal = useMemo(() => buildProposal(state, card), [state, card])
  const locked = versions.find((v) => v.status === 'accepted') ?? null // the list is newest first
  const waiting = versions.find((v) => v.status === 'waiting') ?? null
  const draftDoc = proposalToDoc(snapshotOf(proposal), { preparedBy })

  const run = async (job: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await job()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const saveRates = (c: RateCard) =>
    run(async () => {
      setCard(await ratesApi.save(signedIn, c))
      onToast('Rate card saved.')
    })

  const send = (snapshot: ProposalSnapshot) =>
    run(async () => {
      const v = await proposalsApi.send(projectId!, snapshot)
      load()
      const ok = await copyText(proposalUrl(v.token))
      onToast(
        ok
          ? `${v.kind === 'change' ? 'Change request' : 'Proposal'} v${v.number} sent: link copied. The client opens it without an account.`
          : `v${v.number} sent.`,
      )
    })

  const copyLink = async (v: ProposalVersion) => {
    const ok = await copyText(proposalUrl(v.token))
    onToast(ok ? 'Link copied.' : 'Copy failed: select the link and copy it manually.')
  }

  const copyMd = async () => {
    const ok = await copyText(docToMarkdown(viewing ? docOf(viewing) : draftDoc))
    onToast(ok ? 'Copied the proposal. Paste it into email or WhatsApp.' : 'Copy failed: select the text and copy it manually.')
  }

  const docOf = (v: ProposalVersion) =>
    proposalToDoc(v.snapshot, {
      preparedBy,
      version: v.number,
      date: new Date(v.created_at),
      accepted: v.accepted_at ? { name: v.accepted_name ?? '', at: v.accepted_at } : null,
    })

  const addLine = () => {
    const days = toNumber(newLine.days)
    const price = newLine.price.trim() === '' ? days * card.dayRate : toNumber(newLine.price)
    dispatch({ type: 'proposal_add_line', text: newLine.text, price, days })
    setNewLine({ text: '', price: '', days: '' })
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">
        Priced by code from what the client agreed, using your rate card. The AI never sets a price. Points that are
        not decided yet are listed without a price, never guessed.
      </p>

      <RateCardForm key={JSON.stringify(card)} card={card} onSave={saveRates} signedIn={signedIn} />

      {locked && (
        <p role="status" className="rounded-xl border border-ok-line bg-ok-bg px-4 py-3 text-sm text-ok">
          <span className="font-semibold">Scope locked:</span> v{locked.number} was accepted by {locked.accepted_name} on{' '}
          {shortDate(locked.accepted_at!)}. It can’t be changed. Any change is a change request.
        </p>
      )}

      {!locked && (
        <section aria-label="Proposal lines" className="rounded-xl border border-line bg-white">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-2.5">
            <p className="font-semibold">Proposal</p>
            {!hasRates(card) && <p className="text-xs font-semibold text-warn">Set your rates above to see prices.</p>}
          </div>
          {proposal.lines.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted">Nothing is agreed yet, so nothing can be priced.</p>
          ) : (
            <ul className="divide-y divide-line">
              {proposal.lines.map((l) => (
                <li key={l.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_7rem_5rem_auto] sm:items-start">
                  <div className="min-w-0">
                    <EditableText
                      value={l.text}
                      label={`line ${l.text}`}
                      onSave={(text) => dispatch({ type: 'proposal_edit_line', id: l.id, text })}
                    />
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span>{UNIT_LABEL[l.unit]}</span>
                      <span>· {l.source}</span>
                      {(l.status === 'assumption' || l.edited) && <AssumptionTag />}
                    </p>
                  </div>
                  <label className="text-xs text-muted">
                    <span className="sm:sr-only">Price (₹)</span>
                    <input
                      type="number"
                      min={0}
                      aria-label={`Price for ${l.text}`}
                      className={input}
                      value={l.price}
                      onChange={(e) => dispatch({ type: 'proposal_edit_line', id: l.id, price: toNumber(e.target.value) })}
                    />
                  </label>
                  <label className="text-xs text-muted">
                    <span className="sm:sr-only">Days</span>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      aria-label={`Days for ${l.text}`}
                      className={input}
                      value={l.days}
                      onChange={(e) => dispatch({ type: 'proposal_edit_line', id: l.id, days: toNumber(e.target.value) })}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'proposal_remove_line', id: l.id })}
                    aria-label={`Remove ${l.text}`}
                    className="justify-self-start rounded p-1.5 text-muted hover:text-miss"
                  >
                    <TrashIcon width={16} height={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {proposal.removed.length > 0 && (
            <p className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2 text-xs text-muted">
              Removed:
              {proposal.removed.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => dispatch({ type: 'proposal_restore_line', id: l.id })}
                  className="inline-flex items-center gap-1 rounded font-medium text-brand-600 hover:underline"
                >
                  <UndoIcon width={12} height={12} /> Put back “{l.text}”
                </button>
              ))}
            </p>
          )}
          <form
            className="grid gap-2 border-t border-line px-4 py-3 sm:grid-cols-[1fr_7rem_5rem_auto]"
            onSubmit={(e) => {
              e.preventDefault()
              addLine()
            }}
          >
            <input
              aria-label="New line"
              placeholder="Add a line, e.g. Product photo editing"
              className={input}
              value={newLine.text}
              onChange={(e) => setNewLine({ ...newLine, text: e.target.value })}
            />
            <input
              type="number"
              min={0}
              aria-label="New line price"
              placeholder={card.dayRate ? 'days × rate' : '₹'}
              className={input}
              value={newLine.price}
              onChange={(e) => setNewLine({ ...newLine, price: e.target.value })}
            />
            <input
              type="number"
              min={0}
              step={0.5}
              aria-label="New line days"
              placeholder="days"
              className={input}
              value={newLine.days}
              onChange={(e) => setNewLine({ ...newLine, days: e.target.value })}
            />
            <button
              type="submit"
              disabled={!newLine.text.trim()}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-line px-3 py-1.5 text-sm font-semibold hover:border-ink disabled:opacity-50"
            >
              <PlusIcon width={14} height={14} /> Add
            </button>
          </form>
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-line bg-canvas px-4 py-3">
            <p className="font-display text-xl font-bold" aria-live="polite">
              Total {money(proposal.total)}
              <span className="ml-2 text-sm font-medium text-muted">about {daysText(proposal.days)} of work</span>
            </p>
            {state.proposal && (
              <button
                type="button"
                onClick={() => dispatch({ type: 'proposal_reset' })}
                className="text-xs font-medium text-brand-600 hover:underline"
              >
                Undo all my changes
              </button>
            )}
          </div>
        </section>
      )}

      {!locked && proposal.included.length > 0 && (
        <section aria-label="Set up with the priced work" className="rounded-xl border border-line bg-white p-4">
          <p className="font-semibold">Set up with the work above, at no extra cost</p>
          <p className="mt-0.5 text-xs text-muted">
            The client’s shop rules and options (shipping fees, return windows, payment methods). They are part of work
            already priced, so they are not charged twice. Add a line if one needs real extra work.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {proposal.included.map((o) => (
              <li key={o.text}>
                {o.text} <span className="text-xs text-muted">· {o.source}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!locked && proposal.open.length > 0 && (
        <section aria-label="Priced once decided" className="rounded-xl border border-line bg-white p-4">
          <p className="font-semibold">Priced once decided</p>
          <p className="mt-0.5 text-xs text-muted">The client hasn’t settled these yet, so they have no price.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {proposal.open.map((o) => (
              <li key={o.text}>
                {o.text} <span className="text-xs text-muted">· {o.source}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={copyMd}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold hover:border-ink"
        >
          <CopyIcon width={14} height={14} /> Copy as Markdown
        </button>
        <button
          type="button"
          onClick={() => print(viewing ? docOf(viewing) : draftDoc)}
          className="rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold hover:border-ink"
        >
          Download PDF
        </button>
        {!locked && (
          <button
            type="button"
            onClick={() => setPreview(!preview)}
            aria-expanded={preview}
            className="rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold hover:border-ink"
          >
            {preview ? 'Hide preview' : 'Preview as the client sees it'}
          </button>
        )}
        {projectId && !locked && (
          <button
            type="button"
            disabled={busy || proposal.lines.length === 0}
            onClick={() => send(snapshotOf(proposal))}
            className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {waiting ? 'Send an updated version' : 'Send for acceptance'}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-miss">
          {error}
        </p>
      )}

      {!projectId && (
        <p className="rounded-xl border border-brand-100 bg-brand-50/60 px-4 py-3 text-sm">
          Want the client to accept it on a link and lock the scope? Use <span className="font-semibold">Save to my work</span>{' '}
          at the top of the page.
        </p>
      )}

      {projectId && locked && (
        <ScopeCheck locked={locked} card={card} projectType={state.review.project_type} onSend={(s) => send(s)} />
      )}

      {projectId && versions.length > 0 && (
        <section aria-label="Sent versions" className="rounded-xl border border-line bg-white">
          <p className="border-b border-line px-4 py-2.5 text-sm font-semibold">
            Sent versions <span className="font-normal text-muted">· an accepted version is locked for good</span>
          </p>
          <ul className="divide-y divide-line">
            {versions.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 text-sm">
                <span className="font-semibold">v{v.number}</span>
                <span>{v.kind === 'change' ? `Change request to v${v.snapshot.basedOn}` : 'Proposal'}</span>
                <span className="tabular-nums text-muted">
                  {v.kind === 'change' ? `+${money(v.snapshot.total)}` : money(v.snapshot.total)}
                </span>
                <span className={v.status === 'accepted' ? 'font-semibold text-ok' : 'text-muted'}>
                  {STATUS_TEXT[v.status]}
                  {v.accepted_name ? ` by ${v.accepted_name}, ${shortDate(v.accepted_at!)}` : ''}
                </span>
                <span className="ml-auto flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setViewing(viewing?.id === v.id ? null : v)}
                    className="font-medium text-brand-600 hover:underline"
                  >
                    {viewing?.id === v.id ? 'Hide' : 'View'}
                  </button>
                  {v.status === 'waiting' && (
                    <>
                      <button type="button" onClick={() => copyLink(v)} className="font-medium text-brand-600 hover:underline">
                        Copy link
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await proposalsApi.cancel(projectId, v.id)
                            load()
                            onToast('Link cancelled. It no longer opens.')
                          })
                        }
                        className="font-medium text-miss hover:underline"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {viewing ? <DocumentView doc={docOf(viewing)} /> : preview && !locked ? <DocumentView doc={draftDoc} /> : null}
      {portal}
    </div>
  )
}
