// FR-42: the Plan tab. A suggested way of working and a delivery plan, chosen by CODE RULES from the review's own
// numbers (no AI). It is the freelancer's tool: marked "ALIGNORA suggestion", fully editable, never written as the
// client's words, and never counted in Readiness (Readiness reads only the review's items, which the plan never changes).
import type { Category, Item, PlanEdits, PlanMethod, Review, ReviewState } from '../types'
import type { DocBlock } from './documents'
import { isExcluded, statusOf, valueOf } from './documents'
import { unitOf } from './proposal'
import { BLOCKING_CATEGORIES, categoryLabel } from './categories'
import { isSettled } from './readiness'

export type Method = PlanMethod
export type { PlanEdits }

export const METHOD_LABEL: Record<Method, string> = {
  fixed: 'Fixed-scope phases',
  agile: 'Short Agile sprints (1 week each)',
  design: 'Design loop: draft → feedback → final',
}

export const METHOD_HOW: Record<Method, string> = {
  fixed: 'Agree the whole scope first, then deliver it in one pass: clarify → design → build → test → launch.',
  agile:
    'Work in 1-week sprints. Each sprint ends with a short demo to the client, so open decisions are settled along the way instead of guessed up front.',
  design: 'Show a first draft early, collect the client’s feedback in one agreed round, then finalise and hand over.',
}

/** The numbers the rules look at. All of them come from the review. */
export interface PlanFacts {
  open: number // unclear + missing points, follow-ups included
  mustKnow: Category[] // must-know (blocking) decisions the client hasn't settled
  conflicts: number // open conflicts
  pages: number
  features: number
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Points that are part of the scope (agreed by the client, or set by the freelancer), never open ones or follow-ups. */
const inScope = (i: Item, cats: Category[]) => cats.includes(i.category) && !isExcluded(i) && !i.decision && statusOf(i) !== 'open'

export function planFacts(review: Review): PlanFacts {
  return {
    open: review.items.filter((i) => i.label !== 'confirmed').length,
    mustKnow: BLOCKING_CATEGORIES.filter((c) => !isSettled(c, review.items)),
    conflicts: (review.conflicts ?? []).filter((c) => c.status === 'open').length,
    pages: review.items.filter((i) => inScope(i, ['pages'])).length,
    features: review.items.filter((i) => inScope(i, ['features'])).length,
  }
}

export const AGILE_RULES = { open: 8, mustKnow: 2, conflicts: 2, appFeatures: 8, bigScope: 15 }

/** The rules, in order. Each reason quotes the review's own numbers. */
export function suggestMethod(review: Review): { method: Method; reasons: string[] } {
  const f = planFacts(review)
  const pt = review.project_type
  const openText = `${plural(f.open, 'decision')} still open${f.mustKnow.length ? ` (${f.mustKnow.length} must-know)` : ''}`
  if (pt === 'design')
    return {
      method: 'design',
      reasons: [
        'This is a design job: a design is judged by eye, so the client should see a draft early and give feedback in one agreed round.',
        `${openText}${f.conflicts ? `, ${plural(f.conflicts, 'conflict')}` : ''}: settle them in the brief before the first draft.`,
      ],
    }
  const reasons: string[] = []
  if (f.open >= AGILE_RULES.open || f.mustKnow.length >= AGILE_RULES.mustKnow)
    reasons.push(`${openText}: guessing them up front risks rework, so settle them sprint by sprint.`)
  if (f.conflicts >= AGILE_RULES.conflicts) reasons.push(`${plural(f.conflicts, 'conflict')} still open: the client is still changing their mind.`)
  if (pt === 'app' && f.features >= AGILE_RULES.appFeatures)
    reasons.push(`An app with ${plural(f.features, 'feature')}: deliver the most important ones first and show them early.`)
  else if (f.pages + f.features >= AGILE_RULES.bigScope)
    reasons.push(
      `${plural(f.pages, pt === 'app' ? 'screen' : 'page')} and ${plural(f.features, 'feature')}: a big scope, so deliver it in parts and show each part early.`,
    )
  if (reasons.length > 0) return { method: 'agile', reasons }
  return {
    method: 'fixed',
    reasons: [
      `Only ${openText}${f.conflicts ? ` and ${plural(f.conflicts, 'conflict')}` : ' and no conflicts'}: the scope is settled enough to plan in one go.`,
      `${plural(f.pages, pt === 'app' ? 'screen' : 'page')} and ${plural(f.features, 'feature')}: small enough for fixed phases.`,
    ],
  }
}

// ---------- reading the client's deadline (code, narrow on purpose) ----------
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10, twelve: 12 }

/** "by 20 January", "January 20", "in 6 weeks", "within a month" → a date. Anything vaguer → null (never guessed). */
export function readDeadline(text: string, today: Date): Date | null {
  const t = text.toLowerCase()
  const rel = t.match(/\b(?:in|within|next)\s+(\d{1,3}|an?|one|two|three|four|five|six|eight|ten|twelve)\s+(day|week|month)s?\b/)
  if (rel) {
    const n = /^\d+$/.test(rel[1]) ? Number(rel[1]) : NUM[rel[1]]
    const d = new Date(today)
    if (rel[2] === 'day') d.setDate(d.getDate() + n)
    else if (rel[2] === 'week') d.setDate(d.getDate() + 7 * n)
    else d.setMonth(d.getMonth() + n)
    return d
  }
  const m = `(${MONTHS.join('|')})[a-z]*\\.?`
  const dayFirst = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${m}`))
  const monthFirst = t.match(new RegExp(`\\b${m}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`))
  const day = dayFirst ? Number(dayFirst[1]) : monthFirst ? Number(monthFirst[2]) : NaN
  const month = MONTHS.indexOf((dayFirst ? dayFirst[2] : monthFirst?.[1]) ?? '')
  if (!day || day > 31 || month < 0) return null
  const d = new Date(today.getFullYear(), month, day)
  if (d < new Date(today.getFullYear(), today.getMonth(), today.getDate())) d.setFullYear(d.getFullYear() + 1)
  return d
}

/** Monday–Friday days after `from`, up to and including `to`. */
export function workDaysBetween(from: Date, to: Date): number {
  let n = 0
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate())
  while (d < end && n < 2000) {
    d.setDate(d.getDate() + 1)
    if (d.getDay() !== 0 && d.getDay() !== 6) n++
  }
  return n
}

/** The date after `days` working days from `from`. */
export function addWorkDays(from: Date, days: number): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  let left = Math.ceil(days)
  while (left > 0) {
    d.setDate(d.getDate() + 1)
    if (d.getDay() !== 0 && d.getDay() !== 6) left--
  }
  return d
}

// ---------- the plan ----------
export interface PlanTask {
  id: string
  text: string
  source: string | null // the client's words it rests on; null = an ALIGNORA suggestion
  edited: boolean // changed or added by the freelancer
}

export interface PlanPhase {
  id: string
  title: string
  days: number
  milestone: string
  tasks: PlanTask[]
  removedTasks: PlanTask[]
  start: number // first working day (1-based)
  end: number // last working day
  late: boolean // ends after the client's deadline
  edited: boolean
}

export interface Timing {
  kind: 'deadline' | 'estimate'
  text: string
  warning: string | null
  workDays: number // the estimate of the work, before fitting
  available: number | null // working days to the client's deadline
  deadline: Date | null
}

export interface Plan {
  suggested: Method
  method: Method
  chosen: boolean // the freelancer picked another method than the suggestion
  reasons: string[]
  phases: PlanPhase[]
  removedPhases: { id: string; title: string }[]
  totalDays: number
  timing: Timing
  inSrs: boolean
  edited: boolean
}

export const NO_PLAN_EDITS: PlanEdits = {
  phases: {},
  tasks: {},
  removedTasks: [],
  removedPhases: [],
  order: [],
  extraTasks: [],
  extraPhases: [],
  inSrs: false,
}

/** Days of work per agreed point: the same defaults as the example rate card (page 1, feature 2, integration 3). */
export const UNIT_DAYS = { page: 1, feature: 2, integration: 3 } as const

type Draft = Omit<PlanPhase, 'removedTasks' | 'start' | 'end' | 'late' | 'edited'>

const sourceOf = (i: Item): string | null => {
  if (i.answer) return `Client answer: “${i.answer.text}”`
  if (i.source === 'freelancer') return 'Freelancer assumption'
  if (i.quote) return `${i.sentence_ids.join(', ')}: “${i.quote}”`
  return null
}

function openTasks(review: Review): { tasks: PlanTask[]; count: number } {
  const pt = review.project_type
  const open = review.items.filter((i) => i.label !== 'confirmed')
  const must = (i: Item) => (BLOCKING_CATEGORIES.includes(i.category) && !i.decision ? 0 : 1)
  const sorted = [...open].sort((a, b) => must(a) - must(b))
  const tasks: PlanTask[] = (review.conflicts ?? [])
    .filter((c) => c.status === 'open')
    .map((c) => ({
      id: `t-c-${c.id}`,
      text: `Settle the conflict: ${c.evidence.map((e) => `“${e.quote}”`).join(' or ')}`,
      source: c.evidence.map((e) => e.sentence_id).join(', ') || null,
      edited: false,
    }))
  for (const i of sorted) {
    const label = categoryLabel(i.category, pt)
    const text = i.decision
      ? `Decide: ${i.title}`
      : i.label === 'unclear' && i.quote
        ? `Settle ${label.toLowerCase()}: the client said “${i.quote}”`
        : `Decide ${label.toLowerCase()} with the client`
    const source = i.decision
      ? i.because
        ? `Because the client wrote “${i.because.quote}”`
        : null
      : i.quote
        ? `${i.sentence_ids.join(', ')}: “${i.quote}”`
        : 'Not stated by the client'
    tasks.push({ id: `t-${i.id}`, text, source, edited: false })
  }
  return { tasks, count: open.length + (review.conflicts ?? []).filter((c) => c.status === 'open').length }
}

function buildPhases(review: Review, method: Method): Draft[] {
  const pt = review.project_type
  const items = review.items
  const { tasks: clarifyTasks, count: openCount } = openTasks(review)
  const clarifyDays = Math.min(5, 1 + Math.ceil(openCount / 4))
  const agreedOf = (cats: Category[]) => items.filter((i) => inScope(i, cats))
  const agreed = (c: Category) => agreedOf([c])[0] ?? null
  const style = agreed('style')
  const done = agreed('done')
  const hosting = agreed('hosting')
  const task = (id: string, text: string, source: string | null = null): PlanTask => ({ id, text, source, edited: false })

  if (method === 'design') {
    const work = agreedOf(['deliverable', 'pages', 'features'])
    const draftDays = Math.max(3, 2 + work.length)
    return [
      {
        id: 'clarify',
        title: 'Brief and references',
        days: clarifyDays,
        milestone: 'Brief agreed with the client',
        tasks: [...clarifyTasks, task('d-refs', 'Collect references, brand colours and assets from the client')],
      },
      {
        id: 'draft',
        title: 'First draft',
        days: draftDays,
        milestone: 'First draft shared with the client',
        tasks: work.length
          ? work.map((i) => task(`t-${i.id}`, `Draft: ${valueOf(i)}`, sourceOf(i)))
          : [task('d-draft', 'Draft the agreed designs')],
      },
      {
        id: 'feedback',
        title: 'Client feedback round',
        days: 2,
        milestone: 'Feedback received (one round)',
        tasks: [task('d-share', 'Share the drafts and explain the choices'), task('d-collect', 'Collect all feedback in one list')],
      },
      {
        id: 'final',
        title: 'Final designs',
        days: Math.max(2, Math.round(draftDays / 2)),
        milestone: 'Final designs approved',
        tasks: [task('d-apply', 'Apply the feedback'), task('d-export', 'Export in the agreed formats and sizes')],
      },
      { id: 'handover', title: 'Hand-over', days: 1, milestone: 'Files handed over', tasks: [task('d-send', 'Send the final files and source files')] },
    ]
  }

  // websites, apps, other: pages first, then features, then integrations (they depend on the rest)
  const kindOf = (i: Item): keyof typeof UNIT_DAYS => (unitOf(i) === 'page' ? 'page' : unitOf(i) === 'integration' ? 'integration' : 'feature')
  const weight = (i: Item) => ({ page: 0, feature: 1, integration: 2 })[kindOf(i)]
  const build = agreedOf(['pages', 'features']).sort((a, b) => weight(a) - weight(b))
  const daysOf = (i: Item) => UNIT_DAYS[kindOf(i)]
  const buildDays = Math.max(2, build.reduce((n, i) => n + daysOf(i), 0))
  const buildTasks = build.map((i) => task(`t-${i.id}`, `Build: ${valueOf(i)}`, sourceOf(i)))
  const screens = pt === 'app' ? 'screens' : 'pages'
  const pagesCount = agreedOf(['pages']).length

  const clarify: Draft = { id: 'clarify', title: 'Clarify', days: clarifyDays, milestone: 'Every must-know decision settled with the client', tasks: clarifyTasks }
  if (clarifyTasks.length === 0) clarify.tasks = [task('c-confirm', 'Confirm the scope with the client in writing')]
  const design: Draft = {
    id: 'design',
    title: 'Design',
    days: Math.max(2, Math.round(buildDays * 0.3)),
    milestone: 'Design approved by the client',
    tasks: [
      task('d-wire', pagesCount ? `Wireframes for the ${plural(pagesCount, screens.slice(0, -1))}` : `Wireframes for the main ${screens}`),
      task('d-visual', style ? `Visual design: ${valueOf(style)}` : 'Visual design', style ? sourceOf(style) : null),
      task('d-approve', 'Client approves the design'),
    ],
  }
  const test: Draft = {
    id: 'test',
    title: 'Test',
    days: Math.max(1, Math.round(buildDays * 0.2)),
    milestone: 'Tested and fixed',
    tasks: [
      task('q-devices', 'Test every feature on a phone and a computer'),
      ...(done ? [task('q-done', `Check the client’s definition of done: ${valueOf(done)}`, sourceOf(done))] : []),
      task('q-round', 'One review round with the client, then fix what they find'),
    ],
  }
  const launch: Draft = {
    id: 'launch',
    title: 'Launch',
    days: 1,
    milestone: 'Live and handed over',
    tasks: [
      task('l-live', hosting ? `Go live: ${valueOf(hosting)}` : 'Go live', hosting ? sourceOf(hosting) : null),
      task('l-hand', 'Hand over logins and a short how-to guide'),
    ],
  }
  if (method === 'fixed') {
    const b: Draft = { id: 'build', title: 'Build', days: buildDays, milestone: 'Everything agreed is built', tasks: buildTasks.length ? buildTasks : [task('b-none', 'Build what the client agrees in the Clarify phase')] }
    return [clarify, design, b, test, launch]
  }
  // agile: fill 1-week sprints (5 working days) in order; a point bigger than a week gets its own sprint
  const sprints: Draft[] = []
  let current: PlanTask[] = []
  let used = 0
  const close = () => {
    if (current.length === 0) return
    const n = sprints.length + 1
    sprints.push({ id: `sprint-${n}`, title: `Sprint ${n}`, days: 5, milestone: `Sprint ${n} demo to the client`, tasks: current })
    current = []
    used = 0
  }
  build.forEach((i, k) => {
    const d = daysOf(i)
    if (used + d > 5) close()
    current.push(buildTasks[k])
    used += d
  })
  close()
  if (sprints.length === 0)
    sprints.push({ id: 'sprint-1', title: 'Sprint 1', days: 5, milestone: 'Sprint 1 demo to the client', tasks: [task('b-none', 'Build what the client agrees in the Clarify phase')] })
  return [{ ...clarify, title: 'Clarify (sprint 0)' }, design, ...sprints, test, launch]
}

function timingOf(review: Review, workDays: number, today: Date, sprints: boolean): Timing {
  const pt = review.project_type
  const label = categoryLabel('deadline', pt).toLowerCase()
  const item = review.items.find((i) => i.category === 'deadline' && i.label === 'confirmed' && i.source === 'client' && !i.decision)
  const words = item?.answer?.text ?? item?.quote ?? null
  const where = item?.answer ? 'a client answer' : item?.sentence_ids.join(', ')
  const deadline = words ? readDeadline(words, today) : null
  const estimate = `Estimate: about ${plural(workDays, 'working day')} of work, from the agreed points (page 1 day, feature 2, integration 3).`
  if (!words)
    return { kind: 'estimate', text: `${estimate} The client hasn’t confirmed a ${label} yet.`, warning: null, workDays, available: null, deadline: null }
  if (!deadline)
    return {
      kind: 'estimate',
      text: `${estimate} The client said “${words}” (${where}), which code can’t turn into a date: check the plan fits.`,
      warning: null,
      workDays,
      available: null,
      deadline: null,
    }
  const available = workDaysBetween(today, deadline)
  const when = deadline.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  if (workDays <= available)
    return {
      kind: 'deadline',
      text: `Fits the client’s deadline “${words}” (${where}, ${when}): about ${plural(workDays, 'working day')} of work, ${available} available.`,
      warning: null,
      workDays,
      available,
      deadline,
    }
  return {
    kind: 'deadline',
    text: sprints
      ? `Planned against the client’s deadline “${words}” (${where}, ${when}): ${plural(available, 'working day')} available.`
      : `Fitted to the client’s deadline “${words}” (${where}, ${when}): ${plural(available, 'working day')} available.`,
    // a sprint keeps its real week: the work doesn't shrink, so the phases that won't fit are marked instead
    warning: sprints
      ? `Tight: the work is about ${plural(workDays, 'working day')}, but only ${available} are left before the deadline. Phases marked “After the deadline” won’t fit: agree with the client what can wait for a later version.`
      : `Tight: the work is about ${plural(workDays, 'working day')}, but only ${available} are left before the deadline. The phases were shortened to fit: agree a smaller first version or a later date with the client.`,
    workDays,
    available,
    deadline,
  }
}

/** Shorten phases in proportion so they fit `available` days (each keeps at least 1 day). */
function fit(drafts: Draft[], available: number): Draft[] {
  const total = drafts.reduce((n, p) => n + p.days, 0)
  if (available >= total || available <= 0) return drafts
  const scale = available / total
  const out = drafts.map((p) => ({ ...p, days: Math.max(1, Math.floor(p.days * scale)) }))
  // keeping 1 day per phase can still overshoot: take days off the longest phase until it fits (or all are at 1)
  let over = out.reduce((n, p) => n + p.days, 0) - available
  while (over > 0) {
    const longest = out.reduce((a, b) => (b.days > a.days ? b : a))
    if (longest.days <= 1) break
    longest.days--
    over--
  }
  return out
}

export interface PlanOptions {
  today?: Date
}

export function buildPlan(state: ReviewState, opts: PlanOptions = {}): Plan {
  const { review } = state
  const today = opts.today ?? new Date()
  const edits = state.plan ?? NO_PLAN_EDITS
  const { method: suggested, reasons } = suggestMethod(review)
  const method = edits.method ?? suggested
  const chosen = method !== suggested

  let drafts = buildPhases(review, method)
  const workDays = drafts.reduce((n, p) => n + p.days, 0)
  const timing = timingOf(review, workDays, today, method === 'agile')
  if (timing.available !== null && method !== 'agile') drafts = fit(drafts, timing.available)
  drafts = [...drafts, ...edits.extraPhases.map((x) => ({ id: x.id, title: x.title, days: x.days, milestone: 'Done', tasks: [] }))]

  const removedPhases = drafts.filter((p) => edits.removedPhases.includes(p.id)).map((p) => ({ id: p.id, title: edits.phases[p.id]?.title ?? p.title }))
  let kept = drafts.filter((p) => !edits.removedPhases.includes(p.id))
  if (edits.order.length > 0) {
    const pos = (id: string) => {
      const k = edits.order.indexOf(id)
      return k === -1 ? edits.order.length + kept.findIndex((p) => p.id === id) : k
    }
    kept = [...kept].sort((a, b) => pos(a.id) - pos(b.id))
  }

  let day = 0
  const phases: PlanPhase[] = kept.map((p) => {
    const o = edits.phases[p.id] ?? {}
    const extra = edits.extraTasks.filter((t) => t.phaseId === p.id).map((t) => ({ id: t.id, text: t.text, source: null, edited: true }))
    const all = [...p.tasks.map((t) => (edits.tasks[t.id] ? { ...t, text: edits.tasks[t.id], edited: true } : t)), ...extra]
    const days = o.days ?? p.days
    const start = day + 1
    day += days
    return {
      id: p.id,
      title: o.title ?? p.title,
      days,
      milestone: o.milestone ?? p.milestone,
      tasks: all.filter((t) => !edits.removedTasks.includes(t.id)),
      removedTasks: all.filter((t) => edits.removedTasks.includes(t.id)),
      start: days > 0 ? start : day,
      end: day,
      late: timing.available !== null && day > timing.available,
      edited: Boolean(o.title || o.days !== undefined || o.milestone) || edits.extraPhases.some((x) => x.id === p.id),
    }
  })
  const edited =
    chosen ||
    Object.keys(edits.phases).length > 0 ||
    Object.keys(edits.tasks).length > 0 ||
    edits.removedTasks.length > 0 ||
    edits.removedPhases.length > 0 ||
    edits.order.length > 0 ||
    edits.extraTasks.length > 0 ||
    edits.extraPhases.length > 0
  return {
    suggested,
    method,
    chosen,
    reasons: chosen ? [...reasons, `You chose “${METHOD_LABEL[method]}” instead.`] : reasons,
    phases,
    removedPhases,
    totalDays: day,
    timing,
    inSrs: edits.inSrs,
    edited,
  }
}

const range = (p: PlanPhase) => (p.days <= 0 ? '—' : p.start === p.end ? `day ${p.start}` : `days ${p.start}–${p.end}`)
export const phaseRange = range

export const SUGGESTION_NOTE =
  'ALIGNORA suggestion, worked out by code from this review: not the client’s words, and not a promise. Edit it to fit how you work.'

/** The plan as document blocks (for the SRS, when the freelancer adds it). */
export function planToBlocks(plan: Plan): DocBlock[] {
  return [
    { type: 'note', text: SUGGESTION_NOTE },
    { type: 'paragraph', text: `Way of working: ${METHOD_LABEL[plan.method]}. ${METHOD_HOW[plan.method]}` },
    { type: 'list', lines: plan.reasons.map((r) => ({ text: r })) },
    {
      type: 'table',
      head: ['Phase', 'When', 'Main tasks', 'Milestone'],
      rows: plan.phases.map((p) => [
        p.title,
        `${range(p)} (${plural(p.days, 'day')})${p.late ? ', after the deadline' : ''}`,
        p.tasks.map((t) => t.text).join('; ') || '—',
        p.milestone,
      ]),
    },
    { type: 'paragraph', text: `Timing: ${plan.timing.text}` },
    ...(plan.timing.warning ? [{ type: 'note' as const, text: plan.timing.warning }] : []),
  ]
}

export function planToMarkdown(plan: Plan, projectName: string): string {
  const out = [
    `# Delivery plan: ${projectName}`,
    '',
    `_${SUGGESTION_NOTE}_`,
    '',
    `**Way of working:** ${METHOD_LABEL[plan.method]}. ${METHOD_HOW[plan.method]}`,
    '',
    '**Why:**',
    ...plan.reasons.map((r) => `- ${r}`),
    '',
    `**Timing:** ${plan.timing.text}`,
  ]
  if (plan.timing.warning) out.push('', `> ${plan.timing.warning}`)
  plan.phases.forEach((p, n) => {
    out.push('', `## ${n + 1}. ${p.title} (${range(p)}, ${plural(p.days, 'day')}${p.late ? ', after the deadline' : ''})`)
    for (const t of p.tasks) out.push(`- [ ] ${t.text}${t.source ? ` (${t.source})` : ''}`)
    out.push('', `**Milestone:** ${p.milestone}`)
  })
  out.push('', `**Total:** about ${plural(plan.totalDays, 'working day')}.`)
  return out.join('\n') + '\n'
}
