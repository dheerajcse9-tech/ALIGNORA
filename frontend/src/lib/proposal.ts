// FR-41: Instant Proposal + Scope Lock. Everything here is plain code (the AI never sets a price):
//  - a rate card (base fee + price and days per page, feature and integration, and a day rate),
//  - a proposal built from the review: one priced line per point the client agreed (with their words),
//    open points listed as "priced once decided" (never guessed), the freelancer's edits marked as theirs,
//  - the "scope" that gets locked when the client accepts,
//  - a check of a later client message against that locked scope: already included, a change, or a conflict,
//  - a change request priced from the same rate card.
import type { Category, Item, ProjectType, Review, ReviewState } from '../types'
import { categoryLabel, PROJECT_TYPE_LABEL } from './categories'
import { buildBrief, shortDate } from './brief'
import { isExcluded, sourceOf, statusOf, valueOf, type DocBlock, type DocLine, type DocModel } from './documents'

// ---------- rate card ----------
export interface RateUnit {
  price: number
  days: number
}
export interface RateCard {
  base: RateUnit
  page: RateUnit
  feature: RateUnit
  integration: RateUnit
  dayRate: number // for lines the freelancer adds by time
}
export type RateKey = 'base' | 'page' | 'feature' | 'integration'

export const EMPTY_RATES: RateCard = {
  base: { price: 0, days: 0 },
  page: { price: 0, days: 0 },
  feature: { price: 0, days: 0 },
  integration: { price: 0, days: 0 },
  dayRate: 0,
}

/** Shown only when the user clicks “Use example rates”, and labelled as an example. */
export const EXAMPLE_RATES: RateCard = {
  base: { price: 8000, days: 3 },
  page: { price: 2500, days: 1 },
  feature: { price: 4000, days: 2 },
  integration: { price: 6000, days: 3 },
  dayRate: 3000,
}

const MAX_PRICE = 100_000_000
const MAX_DAYS = 3650
const num = (x: unknown, max: number) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= max ? x : null)

/** A rate card from storage or the server; anything broken falls back to zero (never crashes the page). */
export function readRates(x: unknown): RateCard {
  const r = (x ?? {}) as Record<string, unknown>
  const unit = (u: unknown): RateUnit => {
    const o = (u ?? {}) as Record<string, unknown>
    return { price: num(o.price, MAX_PRICE) ?? 0, days: num(o.days, MAX_DAYS) ?? 0 }
  }
  return {
    base: unit(r.base),
    page: unit(r.page),
    feature: unit(r.feature),
    integration: unit(r.integration),
    dayRate: num(r.dayRate, MAX_PRICE) ?? 0,
  }
}

export const hasRates = (r: RateCard) => [r.base, r.page, r.feature, r.integration].some((u) => u.price > 0) || r.dayRate > 0

// ---------- money and days in plain words ----------
export const money = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`
export const daysText = (n: number) => {
  const d = Math.round(n * 10) / 10
  return `${d} ${d === 1 ? 'day' : 'days'}`
}

// ---------- the proposal ----------
export type Unit = RateKey | 'custom'

/** Features that connect to someone else's service cost more: payments, shipping, maps, messages, sign-in… */
export const INTEGRATION =
  /\b(payments?|razorpay|stripe|paytm|phonepe|gpay|upi|gateway|shiprocket|delhivery|courier|integrat\w*|api|apis|google maps|maps?|whatsapp|sms|otp|login with|sign in with|google (sign|login)|zoom|calendar|erp|crm|tally)\b/i

/**
 * Rules of the client's shop, not work of their own: a shipping fee or free-shipping threshold, a return or refund
 * window, where refunds go. They are set up inside work that is already priced (shipping, checkout, the returns page),
 * so pricing them again would charge twice. Narrow on purpose: “customers can request a return from their account”
 * is a feature to build and stays priced.
 */
export const STORE_RULE = new RegExp(
  [
    String.raw`\b(free (above|over|for orders|delivery|shipping)|(shipping|delivery|courier) (charges?|fees?|costs?|rates?)|otherwise ₹)`,
    String.raw`\b(returns?|refunds?|exchanges?|replacements?|cancell?ations?)\b[^.]*?\b(within|in|after|before)\s+\d+\s*(hours?|days?|weeks?)\b`,
    String.raw`\b(return|refund|exchange|replacement|cancell?ation) (window|period|policy rules?|time)\b`,
    String.raw`\brefunds? (go(es)? )?(back )?(to|into|via|through) (the )?(original|same|source|bank|wallet|upi|card)`,
  ].join('|'),
  'i',
)
/** Building something (a request form, tracking, a button) is work even when a rule is mentioned beside it. */
const BUILD_WORDS = /\b(request|track|tracking|form|button|apply|upload|dashboard|screen|page)\b/i

export function isStoreRule(i: Pick<Item, 'category' | 'title' | 'quote'>): boolean {
  if (i.category !== 'features') return false
  const t = `${i.title} ${i.quote ?? ''}`
  return STORE_RULE.test(t) && !BUILD_WORDS.test(t)
}

/** “Payment methods: UPI, cards and net banking” are options of the payment integration, not a second one. */
const PAYMENT_OPTIONS = /\bpayment (methods?|options?|modes?|types?)\b/i
const PAYMENT_WORK = /\b(payments?|razorpay|stripe|paytm|phonepe|gateway)\b/i

export function unitOf(i: Pick<Item, 'category' | 'title' | 'quote'>): RateKey | null {
  if (i.category === 'pages') return 'page'
  if (i.category !== 'features' || isStoreRule(i)) return null
  return INTEGRATION.test(`${i.title} ${i.quote ?? ''}`) ? 'integration' : 'feature'
}

export const UNIT_LABEL: Record<Unit, string> = {
  base: 'Base fee',
  page: 'Page / screen',
  feature: 'Feature',
  integration: 'Integration',
  custom: 'Added by you',
}

export interface ProposalLine {
  id: string
  unit: Unit
  text: string
  source: string // the client's words ("S2: “Home”"), a client answer, or who added it
  status: 'agreed' | 'assumption' | null // null = the freelancer's own fee line (base)
  price: number
  days: number
  edited: boolean // the freelancer changed the code's price, days or wording
}

export interface OpenPoint {
  text: string
  source: string
}

/** One point of the scope that gets locked: what the client agreed to, or ruled out. */
export interface ScopePoint {
  category: Category
  title: string
  quote: string | null
  status: 'included' | 'excluded'
}

/** What is sent to the client and frozen when they accept (mirrors backend ProposalSnapshot). */
export interface ProposalSnapshot {
  kind: 'proposal' | 'change'
  projectName: string
  projectType: ProjectType
  lines: ProposalLine[]
  open: OpenPoint[] // priced once decided (or, in a change request, conflicts to settle)
  excluded: OpenPoint[]
  included: OpenPoint[] // change request only: asked again but already in the accepted scope (no extra cost)
  scope: ScopePoint[]
  total: number
  days: number
  basedOn: number | null // change request: the accepted version it changes
}

export interface Proposal extends ProposalSnapshot {
  removed: ProposalLine[] // lines the freelancer took out (can be put back)
}

const PRICED: Category[] = ['pages', 'features']

function rateLine(id: string, unit: RateKey, text: string, source: string, status: ProposalLine['status'], rates: RateCard): ProposalLine {
  return { id, unit, text, source, status, price: rates[unit].price, days: rates[unit].days, edited: false }
}

const totals = (lines: ProposalLine[]) => ({
  total: lines.reduce((s, l) => s + l.price, 0),
  days: Math.round(lines.reduce((s, l) => s + l.days, 0) * 10) / 10,
})

/** The scope as it stands: every point the client agreed to (or the freelancer assumed), and what is ruled out. */
export function scopeOf(items: Item[]): ScopePoint[] {
  return items
    .filter((i) => isExcluded(i) || statusOf(i) !== 'open')
    .map((i) => ({ category: i.category, title: valueOf(i), quote: i.answer?.text ?? i.quote, status: isExcluded(i) ? 'excluded' : 'included' }))
}

export function buildProposal(state: ReviewState, rates: RateCard): Proposal {
  const { review } = state
  const pt = review.project_type
  const edits = state.proposal ?? { lines: {}, removed: [], extra: [] }
  const items = review.items

  const code: ProposalLine[] = []
  const settings: OpenPoint[] = [] // agreed store rules and options: set up inside priced work, never priced twice
  if (rates.base.price > 0 || rates.base.days > 0)
    code.push(rateLine('base', 'base', 'Project setup, testing and launch', 'Fixed fee for every project', null, rates))
  const agreed = items.filter((i) => PRICED.includes(i.category) && !isExcluded(i) && !i.decision && statusOf(i) !== 'open')
  const paymentPriced = agreed.some(
    (i) => unitOf(i) === 'integration' && !PAYMENT_OPTIONS.test(i.title) && PAYMENT_WORK.test(`${i.title} ${i.quote ?? ''}`),
  )
  for (const i of agreed) {
    if (isStoreRule(i) || (paymentPriced && PAYMENT_OPTIONS.test(i.title))) {
      settings.push({ text: valueOf(i), source: sourceOf(i) })
      continue
    }
    const status = statusOf(i)
    const unit = unitOf(i)
    if (status === 'open' || !unit) continue // only what the client agreed (or you assumed) gets a price
    code.push(rateLine(`i-${i.id}`, unit, valueOf(i), sourceOf(i), status, rates))
  }

  // Apply the freelancer's changes: each one is marked as theirs.
  const withEdits = code.map((l) => {
    const e = edits.lines[l.id]
    if (!e) return l
    return { ...l, text: e.text ?? l.text, price: e.price ?? l.price, days: e.days ?? l.days, edited: true }
  })
  const removed = withEdits.filter((l) => edits.removed.includes(l.id))
  const lines: ProposalLine[] = [
    ...withEdits.filter((l) => !edits.removed.includes(l.id)),
    ...edits.extra.map((x) => ({ ...x, unit: 'custom' as const, source: 'Added by you', status: 'assumption' as const, edited: true })),
  ]

  // Never guessed: anything the client hasn't settled is listed without a price.
  const open: OpenPoint[] = []
  for (const i of items) {
    if (!PRICED.includes(i.category) && !i.decision) continue
    if (isExcluded(i) || statusOf(i) !== 'open') continue
    if (i.decision) open.push({ text: i.title, source: i.because ? `Because the client wrote “${i.because.quote}”` : 'Needed for what the client asked' })
    else if (i.label === 'unclear') open.push({ text: `${categoryLabel(i.category, pt)}: “${i.quote}”`, source: 'The client’s words are not clear yet' })
    else open.push({ text: `${categoryLabel(i.category, pt)}: not decided yet`, source: 'Not stated by the client' })
  }

  return {
    kind: 'proposal',
    projectName: buildBrief(state).projectName,
    projectType: pt,
    lines,
    removed,
    open,
    excluded: items.filter(isExcluded).map((i) => ({ text: valueOf(i), source: sourceOf(i) })),
    included: settings, // in a proposal: store rules set up with the priced work (in a change request: asked again)
    scope: scopeOf(items),
    basedOn: null,
    ...totals(lines),
  }
}

/** What is sent to the server: the proposal without the editor-only parts. */
export function snapshotOf(p: Proposal | ProposalSnapshot): ProposalSnapshot {
  const { kind, projectName, projectType, lines, open, excluded, included, scope, total, days, basedOn } = p
  return { kind, projectName, projectType, lines, open, excluded, included, scope, total, days, basedOn }
}

// ---------- checking a later message against the locked scope ----------
export interface ScopeChange {
  status: 'included' | 'change' | 'conflict'
  category: Category
  text: string
  quote: string
  sentenceIds: string[]
  unit: RateKey | null // how a change is priced (null: not priced by the rate card)
  removal: boolean // the client takes something out ("no blog after all")
  reason: string
}

const STOP = new Set(
  ('a an the and or of for to in on with our my we i you your be should can will want need needs page pages screen ' +
    'screens feature features section option have has it is are also from by at as this that able customers users ' +
    'people please would like some all any new add adding also just no not without dont skip after instead').split(' '),
)

/** Content words, singular, numbers without commas ("₹85,000" → "85000"). */
export function words(text: string): Set<string> {
  const plain = text.toLowerCase().replace(/(\d)[,.](?=\d{2,3}\b)/g, '$1')
  return new Set(
    plain
      .split(/[^\p{L}\p{N}\p{M}]+/u)
      .filter((w) => w && !STOP.has(w))
      .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)),
  )
}

const numbers = (s: Set<string>) => new Set([...s].filter((w) => /^\d+$/.test(w)))

function overlap(a: Set<string>, b: Set<string>): boolean {
  const shared = [...a].filter((w) => b.has(w)).length
  return shared > 0 && shared / Math.min(a.size, b.size) >= 0.5
}

const sameArea = (a: Category, b: Category) => a === b || (PRICED.includes(a) && PRICED.includes(b))

function matches(p: ScopePoint, i: Item): boolean {
  if (!sameArea(p.category, i.category)) return false
  return overlap(words(`${p.title} ${p.quote ?? ''}`), words(`${valueOf(i)} ${i.quote ?? ''}`))
}

/** Same money or date? Both must name numbers, and one set of numbers must hold the other. */
function sameNumbers(p: ScopePoint, i: Item): boolean | null {
  const a = numbers(words(`${p.title} ${p.quote ?? ''}`))
  const b = numbers(words(i.quote ?? ''))
  if (a.size === 0 || b.size === 0) return null
  return [...b].every((n) => a.has(n)) || [...a].every((n) => b.has(n))
}

/** Every point of the new message, compared with the locked scope by code (nothing is guessed). */
export function compareToLocked(scope: ScopePoint[], review: Review): ScopeChange[] {
  const out: ScopeChange[] = []
  const seen = new Set<string>()
  const pt = review.project_type
  const said = (i: Item) => (i.quote ?? '').toLowerCase().replace(/\s+/g, ' ').trim()
  // the same words filed under two topics (a page and a deliverable) are one point: the priced filing wins
  const priced = new Set(review.items.filter((i) => i.quote && !i.decision && unitOf(i)).map(said))
  for (const i of review.items) {
    if (i.label === 'missing' || i.decision || !i.quote) continue
    const unit = unitOf(i)
    if (!unit && priced.has(said(i))) continue
    const key = unit ? `priced|${said(i)}` : `${i.category}|${said(i)}`
    if (seen.has(key)) continue
    seen.add(key)
    const base = { category: i.category, text: valueOf(i), quote: i.quote, sentenceIds: i.sentence_ids, unit: null, removal: false }
    const included = scope.filter((p) => p.status === 'included' && matches(p, i))
    const excluded = scope.filter((p) => p.status === 'excluded' && matches(p, i))

    if (isExcluded(i)) {
      if (included.length > 0)
        out.push({ ...base, status: 'conflict', reason: `The accepted scope includes “${included[0].title}”, but now the client rules it out.` })
      else if (excluded.length > 0) out.push({ ...base, status: 'included', reason: 'Already not included in the accepted scope.' })
      else out.push({ ...base, status: 'change', removal: true, reason: 'The client takes this out. Decide whether the price goes down.' })
      continue
    }
    if (excluded.length > 0) {
      out.push({ ...base, status: 'conflict', reason: `The accepted scope says “${excluded[0].title}” is not included.` })
      continue
    }
    if (i.category === 'budget' || i.category === 'deadline') {
      const locked = scope.filter((p) => p.status === 'included' && p.category === i.category)
      const verdicts = locked.map((p) => sameNumbers(p, i))
      if (locked.length > 0 && verdicts.some((v) => v === false) && !verdicts.some((v) => v === true)) {
        const was = locked[0].quote ?? locked[0].title
        out.push({ ...base, status: 'conflict', reason: `The accepted ${categoryLabel(i.category, pt).toLowerCase()} was “${was}”.` })
        continue
      }
    }
    if (included.length > 0) {
      out.push({ ...base, status: 'included', reason: `Already in the accepted scope: “${included[0].title}”.` })
      continue
    }
    out.push({
      ...base,
      status: 'change',
      unit,
      reason: unit ? `New ${UNIT_LABEL[unit].toLowerCase()}: not in the accepted scope.` : 'Not in the accepted scope, and not priced by your rate card.',
    })
  }
  return out
}

/** A change request, priced from the rate card. Conflicts are listed to settle first, never priced. */
export function buildChangeRequest(
  changes: ScopeChange[],
  rates: RateCard,
  locked: { number: number; snapshot: ProposalSnapshot },
): ProposalSnapshot {
  const lines: ProposalLine[] = changes
    .filter((c) => c.status === 'change')
    .map((c, n) => {
      const src = `${c.sentenceIds.join(', ')}: “${c.quote}”`
      if (c.removal) return { id: `c${n}`, unit: 'custom', text: `Remove: ${c.text}`, source: src, status: 'agreed', price: 0, days: 0, edited: false }
      if (c.unit) return { ...rateLine(`c${n}`, c.unit, c.text, src, 'agreed', rates) }
      return { id: `c${n}`, unit: 'custom', text: c.text, source: src, status: 'agreed', price: 0, days: 0, edited: false }
    })
  const point = (c: ScopeChange): OpenPoint => ({ text: `${c.text} (“${c.quote}”)`, source: c.reason })
  const added: ScopePoint[] = changes
    .filter((c) => c.status === 'change')
    .map((c) => ({ category: c.category, title: c.text, quote: c.quote, status: c.removal ? 'excluded' : 'included' }))
  const removedTitles = new Set(added.filter((a) => a.status === 'excluded').map((a) => a.title.toLowerCase()))
  return {
    kind: 'change',
    projectName: locked.snapshot.projectName,
    projectType: locked.snapshot.projectType,
    lines,
    open: changes.filter((c) => c.status === 'conflict').map(point),
    excluded: [],
    included: changes.filter((c) => c.status === 'included').map(point),
    // the scope that will be locked if the client accepts: the accepted one plus these changes
    scope: [...locked.snapshot.scope.filter((p) => !removedTitles.has(p.title.toLowerCase())), ...added],
    basedOn: locked.number,
    ...totals(lines),
  }
}

// ---------- shown as a document (same renderer, copy and PDF as the Documents tab) ----------
export interface ProposalDocOptions {
  preparedBy?: string | null
  date?: Date
  version?: number | null
  accepted?: { name: string; at: string } | null
}

const signed = (n: number, f: (x: number) => string) => (n > 0 ? `+${f(n)}` : f(n))

export function proposalToDoc(p: ProposalSnapshot, opts: ProposalDocOptions = {}): DocModel {
  const change = p.kind === 'change'
  const date = (opts.date ?? new Date()).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  const meta: [string, string][] = [
    ['Project type', PROJECT_TYPE_LABEL[p.projectType]],
    ['Date', date],
  ]
  if (opts.version) meta.push(['Version', `v${opts.version}`])
  if (change && p.basedOn) meta.push(['Changes to', `v${p.basedOn} (accepted)`])
  if (opts.preparedBy) meta.push(['Prepared by', opts.preparedBy])
  meta.push(['Status', opts.accepted ? `Accepted by ${opts.accepted.name} on ${shortDate(opts.accepted.at)} · locked` : 'Waiting for the client'])

  const blocks: DocBlock[] = []
  const rows = p.lines.map((l) => [
    l.text + (l.edited && l.unit !== 'custom' ? ' (adjusted by us)' : ''),
    l.source,
    l.price > 0 ? (change ? signed(l.price, money) : money(l.price)) : l.unit === 'custom' && l.price === 0 && !l.days ? 'To agree' : money(0),
    l.days > 0 ? daysText(l.days) : '—',
  ])
  blocks.push({ type: 'heading', text: change ? '1. What changes' : '1. What you get' })
  if (rows.length > 0) blocks.push({ type: 'table', head: ['Item', 'Based on', 'Price', 'Time'], rows })
  else blocks.push({ type: 'paragraph', text: change ? 'Nothing new to price.' : 'Nothing is agreed yet, so nothing can be priced.' })
  blocks.push({
    type: 'paragraph',
    text: change
      ? `Effect of this change: ${signed(p.total, money)}, ${signed(p.days, daysText)}.`
      : `Total: ${money(p.total)}, about ${daysText(p.days)} of work.`,
  })
  if (!change && p.included.length > 0) {
    blocks.push({ type: 'paragraph', text: 'Set up with the work above, at no extra cost:' })
    blocks.push({ type: 'list', lines: p.included.map((x): DocLine => ({ text: x.text, source: x.source })) })
  }

  const list = (title: string, points: OpenPoint[], empty: string | null) => {
    if (points.length === 0 && empty === null) return
    blocks.push({ type: 'heading', text: title })
    if (points.length === 0) blocks.push({ type: 'paragraph', text: empty! })
    else blocks.push({ type: 'list', lines: points.map((x): DocLine => ({ text: x.text, source: x.source })) })
  }
  if (change) {
    list('2. To settle first', p.open, null)
    list(`${p.open.length ? 3 : 2}. Already included (no extra cost)`, p.included, null)
  } else {
    list('2. Priced once decided', p.open, 'Nothing: every point is decided.')
    if (p.open.length > 0)
      blocks.push({ type: 'note', text: 'These points have no price yet. They will be priced once you decide; nothing here is guessed.' })
    list('3. Not included', p.excluded, 'Anything not listed above is not part of this proposal.')
  }
  blocks.push({
    type: 'note',
    text: opts.accepted
      ? 'This version was accepted and is locked: it can no longer be changed. Any change is a new change request.'
      : 'To accept, open the link, type your name and click “I accept this scope”. The accepted version is then locked.',
  })
  return { kind: 'client', title: change ? 'Change request' : 'Proposal', projectName: p.projectName, meta, blocks }
}
