// FR-40: Dual Documents. Two documents built BY CODE from the same review records (never by the AI):
//  - a plain-language Project Scope Document for the client,
//  - a Software Requirements Specification (SRS) for the developer.
// Same rule as the brief (deck slide 30): they are views of the items, so they can't contradict each other or
// slip in an invented fact. Only the client's own words (a quote or an accepted answer) are written as agreed;
// the freelancer's choices are marked as assumptions; everything else is "to be confirmed".
// A document is plain data (headings, paragraphs, lists, tables), so the same JSON is shown in the app, saved as
// a version, shown on the no-login share page, printed to PDF and copied as Markdown.
import type { Branding } from './billing'
import type { Category, Conflict, Item, ReviewState, SectionKey } from '../types'
import { buildBrief, shortDate, TBC, type BriefSection } from './brief'
import { categoryLabel, PROJECT_TYPE_LABEL, SECTIONS } from './categories'
import { computeReadiness } from './readiness'
import { splitForReview } from './questions'
import { apiCall } from './api'
import { buildPlan, planToBlocks } from './plan'

export type DocKind = 'client' | 'srs'
export type LineStatus = 'agreed' | 'assumption' | 'open'

export interface DocLine {
  text: string
  status?: LineStatus
  source?: string // "S3: “…”", "Client answer, 6 Dec: “…”", "Freelancer assumption"
}

export type DocBlock =
  | { type: 'heading'; text: string; level?: 3 } // level 3 = a sub-heading inside a numbered section
  | { type: 'paragraph'; text: string }
  | { type: 'list'; lines: DocLine[] }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'note'; text: string }

export interface DocModel {
  kind: DocKind
  title: string
  projectName: string
  meta: [string, string][] // ["Prepared by", "Asha"], ["Date", "11 Dec 2026"] …
  blocks: DocBlock[]
}

export interface DocOptions {
  preparedBy?: string | null
  date?: Date
  version?: number | null
}

export const DOC_TITLE: Record<DocKind, string> = {
  client: 'Project Scope Document',
  srs: 'Software Requirements Specification',
}

export const STATUS_TEXT: Record<LineStatus, string> = {
  agreed: 'Agreed',
  assumption: 'Our suggestion: please confirm',
  open: 'To be confirmed',
}

const SRS_STATUS: Record<LineStatus, string> = {
  agreed: 'Confirmed by client',
  assumption: 'Freelancer assumption',
  open: 'Needs clarification',
}

// ---------- shared helpers ----------
const NOT_INCLUDED = /^not included:\s*/i

/** Where a point comes from, in words a reader can check. */
export function sourceOf(i: Item): string {
  if (i.answer) return `Client answer, ${shortDate(i.answer.answered_at)}: “${i.answer.text}”`
  if (i.source === 'freelancer') return 'Freelancer assumption'
  if (i.quote) return `${i.sentence_ids.join(', ')}: “${i.quote}”`
  return 'Not stated by the client'
}

export function statusOf(i: Item): LineStatus {
  if (i.label === 'confirmed' && i.source === 'client') return 'agreed'
  if (i.source === 'freelancer' && i.label !== 'missing') return 'assumption'
  return 'open'
}

/** A point's value in plain words: the Meaning Picker choice if there is one, else its title. */
export function valueOf(i: Item): string {
  const picked = i.selected_options.length > 0 ? i.selected_options.join(', ') : null
  const title = i.title.replace(NOT_INCLUDED, '')
  return picked ?? title
}

export const isExcluded = (i: Item) => NOT_INCLUDED.test(i.title)
const inCats = (i: Item, cats: Category[]) => cats.includes(i.category)

/** Points that can be written as part of the scope: agreed or assumed, never open ones, never follow-ups. */
function scopeItems(items: Item[], cats: Category[]): Item[] {
  return items.filter((i) => inCats(i, cats) && !isExcluded(i) && !i.decision && statusOf(i) !== 'open')
}

/** The client's words behind a brief section: "S15: “launch on 15 February”" or "Client answer, 6 Dec: “…”". */
function sectionSource(s: BriefSection): string | undefined {
  if (s.status !== 'confirmed') return undefined
  const parts = s.evidence.map((e) =>
    e.answeredAt ? `Client answer, ${shortDate(e.answeredAt)}: “${e.quote}”` : `${e.sentenceIds.join(', ')}: “${e.quote}”`,
  )
  return parts.length > 0 ? parts.join('; ') : undefined
}

const lineOf = (i: Item): DocLine => ({ text: valueOf(i), status: statusOf(i), source: sourceOf(i) })

function conflictLine(c: Conflict): string {
  return c.evidence.map((e) => `“${e.quote}” (${e.sentence_id})`).join(' and ')
}

function metaFor(state: ReviewState, kind: DocKind, opts: DocOptions): [string, string][] {
  const date = (opts.date ?? new Date()).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  const meta: [string, string][] = [
    ['Project type', PROJECT_TYPE_LABEL[state.review.project_type]],
    ['Date', date],
  ]
  if (opts.version) meta.push(['Version', `v${opts.version}`])
  if (opts.preparedBy) meta.push(['Prepared by', opts.preparedBy])
  if (kind === 'srs') {
    const r = computeReadiness(state.review.items)
    meta.push(['Readiness', `${r.settled} of ${r.total} key decisions confirmed by the client (${r.percent}%)`])
  }
  return meta
}

// ---------- the client's Project Scope Document ----------
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** A short overview in plain words (the review's summary lists every point, which section 2 already does). */
function overview(state: ReviewState, name: string): string {
  const { items, project_type: pt } = state.review
  const agreed = (cats: Category[]) => items.filter((i) => inCats(i, cats) && !isExcluded(i) && !i.decision && statusOf(i) === 'agreed').length
  const parts = [
    plural(agreed(['pages']), pt === 'app' ? 'screen' : 'page'),
    plural(agreed(['features']), 'feature'),
  ].filter((x) => !x.startsWith('0 '))
  const open = splitForReview(state.review)
  const openCount = open.shortlist.length + open.others.length
  const what = `This document describes the ${PROJECT_TYPE_LABEL[pt].toLowerCase()} project “${name}”: what will be built, what is not included, and what is still to decide.`
  const agreedText = parts.length > 0 ? ` So far ${parts.join(' and ')} are agreed in your own words.` : ''
  const openText = openCount > 0 ? ` ${plural(openCount, 'question')} still need${openCount === 1 ? 's' : ''} your answer before work starts.` : ''
  return what + agreedText + openText
}
export function buildClientDoc(state: ReviewState, opts: DocOptions = {}): DocModel {
  const { review } = state
  const brief = buildBrief(state)
  const pt = review.project_type
  const items = review.items
  const blocks: DocBlock[] = []
  const list = (lines: DocLine[], empty: string) =>
    blocks.push(lines.length > 0 ? { type: 'list', lines } : { type: 'paragraph', text: empty })
  // The freelancer rewrote a brief section: it replaces that section's points, marked as their suggestion.
  const edited = (key: SectionKey, label?: string): DocLine[] | null => {
    const v = state.edits.sections[key]
    return v === undefined ? null : [{ text: label ? `${label}: ${v}` : v, status: 'assumption', source: 'Freelancer assumption' }]
  }

  blocks.push({ type: 'heading', text: '1. Overview' })
  blocks.push({ type: 'paragraph', text: state.edits.summary ?? overview(state, brief.projectName) })
  blocks.push({
    type: 'note',
    text:
      'Everything marked “Agreed” uses your own words, from your message or your answers. Anything marked ' +
      '“Our suggestion” or “To be confirmed” is not agreed yet: please tell us if it is right.',
  })

  blocks.push({ type: 'heading', text: '2. What will be built' })
  const deliverables: DocLine[] = [
    ...scopeItems(items, ['deliverable']).map(lineOf),
    ...review.deliverables
      .filter((d) => !items.some((i) => i.category === 'deliverable' && valueOf(i).toLowerCase() === d.text.toLowerCase()))
      // A checklist line is a to-do, not an agreement: only the freelancer's own lines are marked (as theirs).
      .map((d) => ({ text: d.text, status: (d.source === 'freelancer' ? 'assumption' : 'open') as LineStatus })),
  ]
  blocks.push({ type: 'heading', text: 'Deliverables', level: 3 })
  const scopeEdit = edited('scope')
  list(scopeEdit ?? deliverables, TBC)
  if (!scopeEdit) {
    blocks.push({ type: 'heading', text: categoryLabel('pages', pt), level: 3 })
    list(scopeItems(items, ['pages']).map(lineOf), TBC)
  }
  blocks.push({ type: 'heading', text: 'Features', level: 3 })
  list(edited('features') ?? scopeItems(items, ['features']).map(lineOf), TBC)
  const more: DocLine[] = []
  for (const sec of SECTIONS.filter((x) => ['platform', 'users', 'style', 'constraints', 'done'].includes(x.key))) {
    const mine = edited(sec.key, sec.title)
    if (mine) more.push(...mine)
    else
      more.push(
        ...scopeItems(items, sec.categories).map((i) => ({ ...lineOf(i), text: `${categoryLabel(i.category, pt)}: ${valueOf(i)}` })),
      )
  }
  if (more.length > 0) {
    blocks.push({ type: 'heading', text: 'Other details', level: 3 })
    list(more, '')
  }

  blocks.push({ type: 'heading', text: '3. Not included' })
  list(
    items.filter(isExcluded).map((i) => ({ text: valueOf(i), status: statusOf(i), source: sourceOf(i) })),
    'Nothing has been ruled out yet. Anything not listed in section 2 is not part of this project until we agree it.',
  )

  blocks.push({ type: 'heading', text: '4. What you will provide' })
  list(
    edited('content') ?? scopeItems(items, ['content', 'responsibilities']).map(lineOf),
    `${TBC}: who provides the text, photos, logo and accounts.`,
  )

  blocks.push({ type: 'heading', text: '5. Timeline and budget' })
  const timeline = brief.sections.find((s) => s.key === 'timeline')!
  const budget = brief.sections.find((s) => s.key === 'budget')!
  const fromSection = (label: string, s: typeof timeline): DocLine => ({
    text: `${label}: ${s.value}`,
    status: s.status === 'confirmed' ? 'agreed' : s.status,
    source: s.status === 'assumption' ? 'Freelancer assumption' : sectionSource(s),
  })
  blocks.push({ type: 'list', lines: [fromSection('Timeline', timeline), fromSection('Budget and payment', budget)] })

  blocks.push({ type: 'heading', text: '6. Still to decide' })
  const { shortlist, others } = splitForReview(review)
  const open: DocLine[] = [
    ...(review.conflicts ?? [])
      .filter((c) => c.status === 'open')
      .map((c) => ({ text: `You mentioned ${conflictLine(c)}. Which one is right?` })),
    ...[...shortlist, ...others].filter((q) => !q.conflict_id).map((q) => ({ text: q.text })),
  ]
  list(open, 'Nothing: every key decision is settled.')

  blocks.push({
    type: 'note',
    text: 'Please reply with any corrections. Once you agree, this scope is the basis for the price and the plan.',
  })

  return { kind: 'client', title: DOC_TITLE.client, projectName: brief.projectName, meta: metaFor(state, 'client', opts), blocks }
}

// ---------- the developer's SRS ----------
const FUNCTIONAL: Category[] = ['features', 'pages']
const NON_FUNCTIONAL: Category[] = ['platform', 'hosting', 'users', 'style', 'constraints', 'done']

function acceptance(i: Item, platform: string | null): string {
  const where = platform ? ` on ${platform}` : ''
  const v = valueOf(i)
  if (statusOf(i) === 'open') return 'To be written once the client confirms this point.'
  if (i.category === 'platform' || i.category === 'hosting') return `The delivered work runs on ${v} and passes the agreed checks there.`
  if (i.category === 'users') return `Each user group (${v}) can complete its main tasks.`
  if (i.category === 'style') return `The client approves the design as matching “${v}”.`
  if (i.category === 'constraints') return `The delivered work respects this constraint: ${v}.`
  if (i.category === 'done') return `The client confirms: ${v}.`
  if (i.category === 'pages') return `“${valueOf(i)}” exists, can be reached from the navigation and shows the agreed content${where}.`
  return `A tester can use “${valueOf(i)}” end to end${where}, exactly as described in the source, with no errors.`
}

function priorityOf(i: Item): string {
  if (statusOf(i) === 'agreed') return 'Must'
  if (statusOf(i) === 'assumption') return 'Should'
  return 'To be decided'
}

export function buildSrs(state: ReviewState, opts: DocOptions = {}): DocModel {
  const { review } = state
  const brief = buildBrief(state)
  const pt = review.project_type
  const items = review.items
  const blocks: DocBlock[] = []
  const platformItem = scopeItems(items, ['platform']).find((i) => statusOf(i) === 'agreed')
  const platform = platformItem ? valueOf(platformItem) : null

  blocks.push({ type: 'heading', text: '1. Introduction' })
  blocks.push({
    type: 'paragraph',
    text:
      `Purpose: this SRS describes what the ${PROJECT_TYPE_LABEL[pt].toLowerCase()} “${brief.projectName}” must do, ` +
      'so it can be built, tested and accepted. It was generated by ALIGNORA from the client’s own message and answers.',
  })
  const scope = brief.sections.find((s) => s.key === 'scope')!
  blocks.push({ type: 'paragraph', text: `Scope: ${scope.value}.` })
  blocks.push({
    type: 'note',
    text:
      'Conventions: FR = functional requirement, NFR = non-functional requirement. Each requirement names its source: ' +
      'a sentence of the client’s message (S1, S2…), a client answer with its date, or a freelancer assumption. ' +
      'Only “Confirmed by client” requirements are agreed; the rest must be confirmed before work starts.',
  })

  blocks.push({ type: 'heading', text: '2. Overall description' })
  const describe = (key: string, label: string): DocLine => {
    const s = brief.sections.find((x) => x.key === key)!
    return {
      text: `${label}: ${s.value}`,
      status: s.status === 'confirmed' ? 'agreed' : s.status,
      source: s.status === 'assumption' ? 'Freelancer assumption' : sectionSource(s),
    }
  }
  blocks.push({
    type: 'list',
    lines: [
      describe('users', 'Users'),
      describe('platform', 'Platform and hosting'),
      describe('style', 'Style'),
      describe('content', 'Content and responsibilities'),
      describe('timeline', 'Timeline'),
      describe('budget', 'Budget and payment'),
      describe('constraints', 'Constraints'),
    ],
  })

  // Requirements: every point the client stated (or the freelancer assumed) gets an id, in a stable order.
  const fr = items.filter((i) => inCats(i, FUNCTIONAL) && !isExcluded(i) && !i.decision && i.label !== 'missing')
  const nfr = items.filter((i) => inCats(i, NON_FUNCTIONAL) && !isExcluded(i) && !i.decision && i.label !== 'missing')
  const ids = new Map<string, string>()
  fr.forEach((i, n) => ids.set(i.id, `FR-${String(n + 1).padStart(3, '0')}`))
  nfr.forEach((i, n) => ids.set(i.id, `NFR-${String(n + 1).padStart(3, '0')}`))
  const row = (i: Item) => [
    ids.get(i.id)!,
    `${categoryLabel(i.category, pt)}: ${statusOf(i) === 'open' ? `“${i.quote}” (meaning not clear yet)` : valueOf(i)}`,
    priorityOf(i),
    sourceOf(i),
    acceptance(i, platform),
    SRS_STATUS[statusOf(i)],
  ]
  const head = ['ID', 'Requirement', 'Priority', 'Source', 'Acceptance criteria', 'Status']

  blocks.push({ type: 'heading', text: '3. Functional requirements' })
  if (fr.length > 0) blocks.push({ type: 'table', head, rows: fr.map(row) })
  else blocks.push({ type: 'paragraph', text: `${TBC}: the client has not described any feature or page yet.` })

  blocks.push({ type: 'heading', text: '4. Non-functional requirements' })
  if (nfr.length > 0) blocks.push({ type: 'table', head, rows: nfr.map(row) })
  else blocks.push({ type: 'paragraph', text: `${TBC}: platform, users, style and quality needs are not stated yet.` })

  blocks.push({ type: 'heading', text: '5. Out of scope' })
  const excluded = items.filter(isExcluded)
  if (excluded.length > 0) blocks.push({ type: 'list', lines: excluded.map(lineOf) })
  else blocks.push({ type: 'paragraph', text: 'Nothing has been ruled out by the client yet.' })

  blocks.push({ type: 'heading', text: '6. Open issues' })
  const issues: DocLine[] = []
  for (const c of (review.conflicts ?? []).filter((x) => x.status === 'open')) {
    issues.push({ text: `Conflict: ${conflictLine(c)}. ${c.explanation}` })
  }
  const missing = items.filter((i) => i.label === 'missing' && !i.decision)
  for (const i of missing) issues.push({ text: `${categoryLabel(i.category, pt)}: not stated by the client` })
  for (const i of items.filter((x) => x.decision && x.label !== 'confirmed')) {
    issues.push({
      text: `${i.title}${i.because ? ` (needed because the client wrote “${i.because.quote}”)` : ''}`,
    })
  }
  if (issues.length > 0) blocks.push({ type: 'list', lines: issues })
  else blocks.push({ type: 'paragraph', text: 'None.' })

  const decided = (review.conflicts ?? []).filter((c) => c.status === 'resolved' && c.resolution)
  if (decided.length > 0) {
    blocks.push({ type: 'heading', text: 'Decisions on conflicting statements' })
    blocks.push({
      type: 'list',
      lines: decided.map((c) => ({
        text: `${conflictLine(c)} → ${c.resolution}`,
        status: c.resolved_by === 'client' ? 'agreed' : 'assumption',
        source: c.resolved_by === 'client' ? 'Settled by the client' : 'Freelancer decision',
      })),
    })
  }

  blocks.push({ type: 'heading', text: '7. Traceability' })
  const questionFor = (i: Item) => review.questions.find((q) => q.item_id === i.id)?.id ?? '—'
  const trace = [...fr, ...nfr].map((i) => [
    ids.get(i.id)!,
    i.answer ? `Client answer (${shortDate(i.answer.answered_at)})` : i.sentence_ids.join(', ') || '—',
    i.source === 'freelancer' ? 'Freelancer' : 'Client',
    questionFor(i),
  ])
  if (trace.length > 0) blocks.push({ type: 'table', head: ['Requirement', 'Evidence', 'Said by', 'Open question'], rows: trace })
  else blocks.push({ type: 'paragraph', text: 'No requirements yet.' })

  // FR-42: the freelancer chose to add the suggested delivery plan (clearly marked as a suggestion)
  if (state.plan?.inSrs) {
    blocks.push({ type: 'heading', text: '8. Delivery plan (ALIGNORA suggestion)' })
    blocks.push(...planToBlocks(buildPlan(state, { today: opts.date })))
  }

  blocks.push({ type: 'heading', text: 'Appendix: the client’s original message' })
  blocks.push({ type: 'list', lines: review.sentences.map((s) => ({ text: `${s.id}: ${s.text}` })) })

  return { kind: 'srs', title: DOC_TITLE.srs, projectName: brief.projectName, meta: metaFor(state, 'srs', opts), blocks }
}

export const buildDoc = (kind: DocKind, state: ReviewState, opts: DocOptions = {}) =>
  kind === 'client' ? buildClientDoc(state, opts) : buildSrs(state, opts)

// ---------- Markdown (copy) ----------
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ')

export function docToMarkdown(doc: DocModel): string {
  const out = [`# ${doc.title}: ${doc.projectName}`, '', ...doc.meta.map(([k, v]) => `**${k}:** ${v}  `), '']
  for (const b of doc.blocks) {
    if (b.type === 'heading') out.push(`${b.level === 3 ? '###' : '##'} ${b.text}`)
    else if (b.type === 'paragraph') out.push(b.text)
    else if (b.type === 'note') out.push(`> ${b.text}`)
    else if (b.type === 'list') {
      for (const l of b.lines) {
        // "To be confirmed (client said …)" already says its status
        const status = l.status && !l.text.includes(TBC) ? ` _(${STATUS_TEXT[l.status]})_` : ''
        const source = l.source && l.source !== 'Freelancer assumption' ? ` · ${l.source}` : ''
        out.push(`- ${l.text}${status}${source}`)
      }
    } else {
      out.push(`| ${b.head.map(cell).join(' | ')} |`, `|${b.head.map(() => '---').join('|')}|`)
      for (const r of b.rows) out.push(`| ${r.map(cell).join(' | ')} |`)
    }
    out.push('')
  }
  out.push('_Built by ALIGNORA from the client’s own words._')
  return out.join('\n')
}

// ---------- saved versions and share links (signed-in users; mirrors backend/app/documents.py) ----------

export interface DocShareLink {
  id: string
  kind: DocKind
  token: string
  created_at: string
  expires_at: string
  active: boolean
}

export interface DocVersionSummary {
  id: string
  number: number
  created_at: string
  links: DocShareLink[]
}

export interface DocVersion extends DocVersionSummary {
  client: DocModel
  srs: DocModel
}

export interface SharedDoc {
  document: DocModel
  version: number
  saved_at: string
  expires_at: string
  branding?: Branding | null // FR-43: the freelancer's business name and logo (Pro)
}

const docsBase = (projectId: string) => `/api/projects/${encodeURIComponent(projectId)}/documents`

export const documentsApi = {
  list: (projectId: string) => apiCall<DocVersionSummary[]>(docsBase(projectId)),
  get: (projectId: string, versionId: string) => apiCall<DocVersion>(`${docsBase(projectId)}/${encodeURIComponent(versionId)}`),
  save: (projectId: string, client: DocModel, srs: DocModel) =>
    apiCall<DocVersion>(docsBase(projectId), { method: 'POST', body: JSON.stringify({ client, srs }) }),
  share: (projectId: string, versionId: string, kind: DocKind) =>
    apiCall<DocShareLink>(`${docsBase(projectId)}/${encodeURIComponent(versionId)}/links`, {
      method: 'POST',
      body: JSON.stringify({ kind }),
    }),
  cancel: (projectId: string, versionId: string, linkId: string) =>
    apiCall<void>(`${docsBase(projectId)}/${encodeURIComponent(versionId)}/links/${encodeURIComponent(linkId)}`, {
      method: 'DELETE',
    }),
  open: (token: string) => apiCall<SharedDoc>(`/api/d/${encodeURIComponent(token)}`),
}

/** The address a client or developer opens (no login). */
export const documentUrl = (token: string) => `${window.location.origin}/d/${token}`
