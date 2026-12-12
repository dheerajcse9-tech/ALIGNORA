import { describe, expect, it } from 'vitest'
import type { Item, Review, ReviewState } from '../types'
import { initialState, reviewReducer, type Action } from '../state/reviewReducer'
import { computeReadiness } from './readiness'
import { buildSrs, docToMarkdown } from './documents'
import { buildPlan, planFacts, planToMarkdown, readDeadline, suggestMethod, workDaysBetween } from './plan'

let n = 0
function item(p: Partial<Item> & Pick<Item, 'category' | 'title'>): Item {
  return {
    id: `t${n++}`,
    label: 'confirmed',
    quote: p.title.toLowerCase(),
    sentence_ids: ['S1'],
    note: null,
    verification: 'agreed',
    options: [],
    selected_options: [],
    source: 'client',
    ...p,
  }
}

function review(items: Item[], extra: Partial<Review> = {}): Review {
  return {
    project_type: 'website',
    project_name: 'Shop website',
    summary: '',
    sentences: [{ id: 'S1', text: items.map((i) => i.quote ?? '').join('. ') }],
    items,
    questions: [],
    deliverables: [],
    mode: 'full',
    warnings: [],
    conflicts: [],
    ...extra,
  }
}

const missing = (category: Item['category']) => item({ category, title: category, label: 'missing', quote: null, sentence_ids: [] })
const deadline = (quote: string) => item({ category: 'deadline', title: 'Launch date', quote })

const STORE_ITEMS = () => [
  item({ category: 'deliverable', title: 'Online store', quote: 'online store' }),
  item({ category: 'platform', title: 'Website', quote: 'a website' }),
  item({ category: 'pages', title: 'Home page', quote: 'Home' }),
  item({ category: 'pages', title: 'Contact page', quote: 'Contact' }),
  item({ category: 'features', title: 'Razorpay integration', quote: 'Payments through Razorpay' }),
  item({ category: 'features', title: 'Add products', quote: 'add products' }),
  item({ category: 'features', title: 'Features: “easy checkout”', label: 'unclear', quote: 'easy checkout' }),
  item({ category: 'features', title: 'Not included: cash on delivery', quote: 'No cash on delivery' }),
  item({ category: 'budget', title: 'Total budget', quote: 'Budget is ₹85,000' }),
  item({ category: 'style', title: 'Style', label: 'missing', quote: null, sentence_ids: [] }),
]
const STORE = (extra: Item[] = [deadline('launch on 15 February 2027')], r: Partial<Review> = {}): ReviewState =>
  initialState(review([...STORE_ITEMS(), ...extra], r))
const TODAY = new Date(2026, 11, 12) // Sat 12 Dec 2026
const plan = (s: ReviewState) => buildPlan(s, { today: TODAY })
const apply = (s: ReviewState, ...actions: Action[]) => actions.reduce(reviewReducer, s)

describe('Way of working: chosen by code rules from the review’s own numbers (FR-42)', () => {
  it('a settled, small scope gets fixed phases, and the reasons quote the real numbers', () => {
    const s = STORE()
    expect(planFacts(s.review)).toMatchObject({ open: 2, mustKnow: [], conflicts: 0, pages: 2, features: 2 })
    const m = suggestMethod(s.review)
    expect(m.method).toBe('fixed')
    expect(m.reasons).toEqual([
      'Only 2 decisions still open and no conflicts: the scope is settled enough to plan in one go.',
      '2 pages and 2 features: small enough for fixed phases.',
    ])
  })

  it('many open decisions → 1-week Agile sprints, saying how many are open', () => {
    const s = STORE([missing('deadline'), missing('users'), missing('done'), missing('content'), missing('hosting'), missing('responsibilities')])
    const m = suggestMethod(s.review)
    expect(m.method).toBe('agile')
    expect(m.reasons[0]).toBe('8 decisions still open (1 must-know): guessing them up front risks rework, so settle them sprint by sprint.')
  })

  it('two open conflicts, or an app with many features, also mean sprints', () => {
    const conflict = (id: string) => ({
      id,
      type: 'budget' as const,
      status: 'open' as const,
      certainty: 'verified' as const,
      found_by: 'code' as const,
      item_ids: [],
      evidence: [
        { quote: '₹40,000', sentence_id: 'S1' },
        { quote: '₹60,000', sentence_id: 'S2' },
      ],
      explanation: '',
      question: '',
      options: [],
      resolution: null,
      resolved_by: null,
      resolved_at: null,
      history: [],
    })
    expect(suggestMethod(STORE(undefined, { conflicts: [conflict('c1'), conflict('c2')] }).review).reasons).toContain(
      '2 conflicts still open: the client is still changing their mind.',
    )
    const features = Array.from({ length: 8 }, (_, k) => item({ category: 'features', title: `Feature ${k}`, quote: `feature ${k}` }))
    const app = suggestMethod(STORE(features, { project_type: 'app' }).review)
    expect(app.method).toBe('agile')
    expect(app.reasons.at(-1)).toBe('An app with 10 features: deliver the most important ones first and show them early.')
  })

  it('a big scope is never called small: 15 or more pages and features also mean sprints (found in the browser check)', () => {
    const pages = Array.from({ length: 6 }, (_, k) => item({ category: 'pages', title: `Page ${k}`, quote: `page ${k}` }))
    const features = Array.from({ length: 7 }, (_, k) => item({ category: 'features', title: `Feature ${k}`, quote: `feature ${k}` }))
    const m = suggestMethod(STORE([...pages, ...features]).review)
    expect(m.method).toBe('agile')
    expect(m.reasons).toEqual(['8 pages and 9 features: a big scope, so deliver it in parts and show each part early.'])
    // one point below the line is still small
    expect(suggestMethod(STORE([...pages.slice(3), ...features]).review).method).toBe('fixed') // 5 + 9 = 14
  })

  it('a design job gets the design loop: draft → feedback → final', () => {
    const s = initialState(review([item({ category: 'deliverable', title: 'Logo', quote: 'a new logo' })], { project_type: 'design' }))
    const p = plan(s)
    expect(p.method).toBe('design')
    expect(p.phases.map((x) => x.id)).toEqual(['clarify', 'draft', 'feedback', 'final', 'handover'])
    expect(p.phases[1].tasks[0]).toMatchObject({ text: 'Draft: Logo', source: 'S1: “a new logo”' })
  })
})

describe('Phases and milestones', () => {
  it('clarify → design → build → test → launch, each with a milestone; open points come first, never built', () => {
    const p = plan(STORE())
    expect(p.phases.map((x) => x.title)).toEqual(['Clarify', 'Design', 'Build', 'Test', 'Launch'])
    expect(p.phases.every((x) => x.milestone.length > 0)).toBe(true)
    const clarify = p.phases[0].tasks.map((t) => t.text)
    expect(clarify).toEqual(['Settle features: the client said “easy checkout”', 'Decide style with the client'])
    const build = p.phases[2].tasks
    // pages first, integrations last; every built point rests on the client's words; ruled-out points are never built
    expect(build.map((t) => t.text)).toEqual(['Build: Home page', 'Build: Contact page', 'Build: Add products', 'Build: Razorpay integration'])
    expect(build.every((t) => t.source?.startsWith('S1: “'))).toBe(true)
    expect(JSON.stringify(p.phases)).not.toMatch(/cash on delivery/)
  })

  it('durations are estimated from the points (page 1 day, feature 2, integration 3) and run in order', () => {
    const p = plan(STORE())
    expect(p.phases.map((x) => x.days)).toEqual([2, 2, 7, 1, 1])
    expect(p.phases.map((x) => [x.start, x.end])).toEqual([
      [1, 2],
      [3, 4],
      [5, 11],
      [12, 12],
      [13, 13],
    ])
    expect(p.totalDays).toBe(13)
  })

  it('sprints hold at most a week (5 days) of points each, in order, with a demo at the end', () => {
    const features = Array.from({ length: 4 }, (_, k) => item({ category: 'features', title: `Feature ${k}`, quote: `feature ${k}` }))
    const s = apply(STORE(features), { type: 'plan_set_method', method: 'agile' })
    const p = plan(s)
    const sprints = p.phases.filter((x) => x.id.startsWith('sprint-'))
    expect(sprints.map((x) => x.tasks.length)).toEqual([3, 2, 2, 1]) // 1+1+2 | 2+2 | 2+2 | 3 (the integration doesn't fit week 3)
    expect(sprints.every((x) => x.days === 5 && /demo to the client/.test(x.milestone))).toBe(true)
  })
})

describe('Timing: the client’s deadline when confirmed, otherwise an estimate marked as one', () => {
  it('reads clear dates and periods, never vague ones', () => {
    const iso = (d: Date | null) => d && `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
    expect(iso(readDeadline('live by 20 January', TODAY))).toBe('2027-1-20')
    expect(iso(readDeadline('January 20th please', TODAY))).toBe('2027-1-20')
    expect(iso(readDeadline('on 24 December', TODAY))).toBe('2026-12-24')
    expect(iso(readDeadline('in 6 weeks', TODAY))).toBe('2027-1-23')
    expect(iso(readDeadline('within a month', TODAY))).toBe('2027-1-12')
    for (const vague of ['ASAP', 'before Diwali', 'quickly', 'soon', 'next season']) expect(readDeadline(vague, TODAY)).toBeNull()
    expect(workDaysBetween(TODAY, new Date(2026, 11, 19))).toBe(5)
  })

  it('a deadline that leaves enough time: the plan says it fits, quoting the client', () => {
    const t = plan(STORE()).timing
    expect(t.kind).toBe('deadline')
    expect(t.text).toMatch(/^Fits the client’s deadline “launch on 15 February 2027” \(S1, 15 Feb 2027\): about 13 working days of work, \d+ available\.$/)
    expect(t.warning).toBeNull()
  })

  it('a deadline that is too close: phases are shortened to fit, with a clear warning', () => {
    const p = plan(STORE([deadline('live in 1 week')]))
    expect(p.timing.available).toBe(5)
    expect(p.totalDays).toBe(5)
    expect(p.phases.every((x) => x.days >= 1)).toBe(true)
    expect(p.timing.warning).toMatch(/^Tight: the work is about 13 working days, but only 5 are left/)
  })

  it('with sprints, a close deadline never shrinks a week: the sprints that won’t fit are marked instead', () => {
    const features = Array.from({ length: 6 }, (_, k) => item({ category: 'features', title: `Feature ${k}`, quote: `feature ${k}` }))
    const p = plan(apply(STORE([...features, deadline('live in 4 weeks')]), { type: 'plan_set_method', method: 'agile' }))
    expect(p.timing.available).toBe(20)
    expect(p.phases.filter((x) => x.id.startsWith('sprint-')).every((x) => x.days === 5)).toBe(true)
    expect(p.phases.filter((x) => x.late).map((x) => x.id)).toEqual(['sprint-3', 'sprint-4', 'sprint-5', 'test', 'launch'])
    expect(p.phases.filter((x) => !x.late).every((x) => x.end <= 20)).toBe(true)
    expect(p.timing.text).toMatch(/^Planned against the client’s deadline “live in 4 weeks”/)
    expect(p.timing.warning).toMatch(/Phases marked “After the deadline” won’t fit: agree with the client what can wait/)
    expect(planToMarkdown(p, 'Shop')).toMatch(/## \d+\. Sprint 3 \(days \d+–\d+, 5 days, after the deadline\)/)
  })

  it('a vague or missing deadline stays an estimate, and says why', () => {
    expect(plan(STORE([deadline('before Diwali')])).timing).toMatchObject({ kind: 'estimate', available: null })
    expect(plan(STORE([deadline('before Diwali')])).timing.text).toMatch(/The client said “before Diwali” \(S1\), which code can’t turn into a date/)
    expect(plan(STORE([])).timing.text).toMatch(/^Estimate: about 13 working days .* The client hasn’t confirmed a deadline yet\.$/)
    // an unclear deadline is not the client's confirmed date either
    expect(plan(STORE([{ ...deadline('by 20 January'), label: 'unclear' }])).timing.kind).toBe('estimate')
  })
})

describe('Every part is editable, and the edits are the freelancer’s', () => {
  it('pick another method: the plan follows it and says it was your choice', () => {
    const p = plan(apply(STORE(), { type: 'plan_set_method', method: 'agile' }))
    expect(p).toMatchObject({ suggested: 'fixed', method: 'agile', chosen: true, edited: true })
    expect(p.reasons.at(-1)).toBe('You chose “Short Agile sprints (1 week each)” instead.')
    expect(plan(apply(STORE(), { type: 'plan_set_method', method: 'agile' }, { type: 'plan_set_method', method: null })).chosen).toBe(false)
  })

  it('rename, re-time, reorder, delete, restore and add phases', () => {
    const order = plan(STORE()).phases.map((x) => x.id)
    let s = apply(
      STORE(),
      { type: 'plan_edit_phase', id: 'design', title: '  Wireframes  and look ', days: 4, milestone: 'Look approved' },
      { type: 'plan_move_phase', id: 'test', by: -1, order },
      { type: 'plan_remove_phase', id: 'launch' },
      { type: 'plan_add_phase', title: 'Training', days: 2 },
    )
    let p = plan(s)
    expect(p.phases.map((x) => x.title)).toEqual(['Clarify', 'Wireframes and look', 'Test', 'Build', 'Training'])
    expect(p.phases[1]).toMatchObject({ days: 4, milestone: 'Look approved', edited: true })
    expect(p.removedPhases).toEqual([{ id: 'launch', title: 'Launch' }])
    s = apply(s, { type: 'plan_restore_phase', id: 'launch' }, { type: 'plan_edit_phase', id: p.phases[4].id, days: -3 })
    p = plan(s)
    expect(p.phases.map((x) => x.id)).toContain('launch')
    expect(p.phases.find((x) => x.title === 'Training')?.days).toBe(0) // a negative number is cleaned, never stored
  })

  it('edit, delete, restore and add tasks; reset puts the suggestion back (and keeps the SRS choice)', () => {
    const s0 = STORE()
    const [first, second] = plan(s0).phases[2].tasks.map((t) => t.id)
    let s = apply(
      s0,
      { type: 'plan_edit_task', id: first, text: 'Build the home page with a banner' },
      { type: 'plan_remove_task', id: second },
      { type: 'plan_add_task', phaseId: 'test', text: 'Check on an old Android phone' },
      { type: 'plan_add_task', phaseId: 'test', text: '   ' },
      { type: 'plan_toggle_srs' },
    )
    const build = plan(s).phases[2]
    expect(build.tasks[0]).toMatchObject({ text: 'Build the home page with a banner', edited: true })
    expect(build.removedTasks.map((t) => t.text)).toEqual(['Build: Contact page'])
    expect(plan(s).phases[3].tasks.at(-1)).toMatchObject({ text: 'Check on an old Android phone', source: null, edited: true })
    expect(plan(s).phases[3].tasks.map((t) => t.id)).toEqual(['q-devices', 'q-round', expect.stringMatching(/^pt-/)])
    s = apply(s, { type: 'plan_restore_task', id: build.removedTasks[0].id })
    expect(plan(s).phases[2].tasks).toHaveLength(4)
    s = apply(s, { type: 'plan_reset' })
    expect(plan(s)).toMatchObject({ edited: false, inSrs: true })
  })

  it('never changes the review or Readiness: the plan is not the client’s words', () => {
    const before = STORE()
    const after = apply(
      before,
      { type: 'plan_set_method', method: 'design' },
      { type: 'plan_edit_task', id: 't-x', text: 'Client agreed to pay extra' },
      { type: 'plan_add_phase', title: 'Deadline 1 March', days: 3 },
    )
    expect(after.review).toBe(before.review)
    expect(computeReadiness(after.review.items)).toEqual(computeReadiness(before.review.items))
  })

  it('an older saved project (no plan, no conflicts list) still opens', () => {
    const old = { review: { ...review(STORE_ITEMS()), conflicts: undefined }, edits: STORE().edits } as unknown as ReviewState
    expect(() => plan(old)).not.toThrow()
    expect(plan(old).method).toBe('fixed')
  })
})

describe('Copy and SRS', () => {
  it('copies as Markdown, marked as an ALIGNORA suggestion, with tasks as tick boxes', () => {
    const md = planToMarkdown(plan(STORE()), 'Shop website')
    expect(md).toMatch(/^# Delivery plan: Shop website\n\n_ALIGNORA suggestion/)
    expect(md).toContain('**Way of working:** Fixed-scope phases.')
    expect(md).toContain('## 3. Build (days 5–11, 7 days)')
    expect(md).toContain('- [ ] Build: Home page (S1: “Home”)')
    expect(md).toContain('**Milestone:** Everything agreed is built')
  })

  it('the SRS gets the plan only when the freelancer adds it, marked as a suggestion', () => {
    const without = docToMarkdown(buildSrs(STORE(), { date: TODAY }))
    expect(without).not.toMatch(/Delivery plan/)
    const withPlan = docToMarkdown(buildSrs(apply(STORE(), { type: 'plan_toggle_srs' }), { date: TODAY }))
    expect(withPlan).toContain('## 8. Delivery plan (ALIGNORA suggestion)')
    expect(withPlan).toMatch(/ALIGNORA suggestion, worked out by code from this review: not the client’s words/)
    expect(withPlan.indexOf('8. Delivery plan')).toBeLessThan(withPlan.indexOf('Appendix'))
  })
})
