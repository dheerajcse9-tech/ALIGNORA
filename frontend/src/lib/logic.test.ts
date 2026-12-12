import { describe, expect, it } from 'vitest'
import { findQuoteRange, segmentSentence } from './evidence'
import { computeReadiness } from './readiness'
import { buildBrief, TBC } from './brief'
import { briefToMarkdown, questionsToMarkdown } from './markdown'
import { maskContacts, mockReview, splitSentences } from './mockReview'
import { validateRequest, MAX_CHARS } from './api'
import { SAMPLES } from './samples'
import { initialState, reviewReducer } from '../state/reviewReducer'
import { byRank, splitQuestions, SHORTLIST } from './questions'
import type { Conflict, Item } from '../types'

const cafe = () => initialState(mockReview(SAMPLES[0].text))
const fest = () => initialState(mockReview(SAMPLES[1].text))

describe('Evidence Lock: findQuoteRange (FR-12)', () => {
  it('finds an exact quote', () => {
    const s = 'Hi! Need a modern website for my café'
    const r = findQuoteRange(s, 'website for my café')!
    expect(s.slice(r.start, r.end)).toBe('website for my café')
  })
  it('ignores case and extra spaces, but returns the original text', () => {
    const s = 'Need  a   MODERN website'
    const r = findQuoteRange(s, 'a modern')!
    expect(s.slice(r.start, r.end)).toBe('a   MODERN')
  })
  it('returns null for words that are not in the sentence', () => {
    expect(findQuoteRange('Need a website', '5 pages')).toBeNull()
    expect(findQuoteRange('Need a website', '   ')).toBeNull()
  })
})

describe('segmentSentence', () => {
  it('splits a sentence into plain and highlighted parts that join back to the original', () => {
    const { review } = cafe()
    const s1 = review.sentences[0]
    const segs = segmentSentence(s1.id, s1.text, review.items)
    expect(segs.map((s) => s.text).join('')).toBe(s1.text)
    expect(segs.find((s) => s.text === 'modern')?.label).toBe('unclear')
    const site = segs.find((s) => s.text === 'website for my café')!
    expect(site.label).toBe('confirmed')
    expect(site.itemIds).toEqual(['c1', 'c2']) // two items quote the same words
  })
})

describe('Readiness (FR-15, FR-20)', () => {
  it('counts only client-confirmed key decisions', () => {
    const r = computeReadiness(cafe().review.items)
    expect(r).toMatchObject({ settled: 3, total: 10, percent: 30 })
    expect(r.blocking).toEqual(['deadline', 'pages', 'features', 'budget'])
  })
  it('a freelancer relabel does not settle a decision', () => {
    const s = reviewReducer(cafe(), { type: 'set_label', itemId: 'u2', label: 'confirmed' })
    expect(computeReadiness(s.review.items).settled).toBe(3)
    expect(computeReadiness(s.review.items).assumptions).toBe(1)
  })
})

describe('Brief is a view of the items (FR-8, FR-20)', () => {
  it('fills confirmed sections and says To be confirmed for the rest', () => {
    const brief = buildBrief(cafe())
    const get = (k: string) => brief.sections.find((s) => s.key === k)!
    expect(get('scope').status).toBe('confirmed')
    expect(get('scope').value).toBe('Café website')
    expect(get('budget').value).toBe(TBC)
    expect(get('style').value).toBe(`${TBC} (client said “modern”)`)
  })
  it('a Meaning Picker choice updates the brief as a freelancer assumption', () => {
    const s = reviewReducer(cafe(), { type: 'toggle_option', itemId: 'u1', option: 'Minimal' })
    const style = buildBrief(s).sections.find((x) => x.key === 'style')!
    expect(style.status).toBe('assumption')
    expect(style.value).toContain('Minimal')
    const back = reviewReducer(s, { type: 'toggle_option', itemId: 'u1', option: 'Minimal' })
    expect(buildBrief(back).sections.find((x) => x.key === 'style')!.status).toBe('open')
  })
  it('a direct edit overrides a section, and undo restores it', () => {
    let s = reviewReducer(cafe(), { type: 'edit_section', key: 'budget', value: '₹15,000' })
    expect(buildBrief(s).sections.find((x) => x.key === 'budget')).toMatchObject({ value: '₹15,000', status: 'assumption' })
    s = reviewReducer(s, { type: 'edit_section', key: 'budget', value: null })
    expect(buildBrief(s).sections.find((x) => x.key === 'budget')!.value).toBe(TBC)
  })
})

describe('Editing (FR-9)', () => {
  it('reorders, edits, adds and removes questions with clean ranks', () => {
    let s = fest()
    s = reviewReducer(s, { type: 'move_question', id: 'q2', by: -1 })
    expect([...s.review.questions].sort((a, b) => a.rank - b.rank)[0].id).toBe('q2')
    s = reviewReducer(s, { type: 'remove_question', id: 'q1' })
    s = reviewReducer(s, { type: 'add_question', text: 'Do you need a certificate download?' })
    const added = s.review.questions.find((q) => q.text === 'Do you need a certificate download?')
    expect([added?.basis, added?.trace]).toEqual(['freelancer', 'Added by you']) // FR-33: traced to the freelancer
    const ranks = s.review.questions.map((q) => q.rank).sort((a, b) => a - b)
    expect(ranks).toEqual([1, 2, 3, 4, 5, 6, 7])
    s = reviewReducer(s, { type: 'edit_question', id: 'q3', text: '' }) // empty = delete
    expect(s.review.questions.find((q) => q.id === 'q3')).toBeUndefined()
  })
  it('edits the checklist', () => {
    let s = cafe()
    s = reviewReducer(s, { type: 'toggle_check', id: 'd1' })
    s = reviewReducer(s, { type: 'add_check', text: 'Contact form' })
    s = reviewReducer(s, { type: 'add_check', text: '   ' }) // ignored
    expect(s.review.deliverables).toHaveLength(3)
    expect(s.review.deliverables[0].done).toBe(true)
    expect(s.review.deliverables[2]).toMatchObject({ text: 'Contact form', source: 'freelancer' })
  })
})

describe('Copy as Markdown (FR-10)', () => {
  it('brief markdown has sections, quotes, open points and the original', () => {
    const md = briefToMarkdown(cafe())
    expect(md).toContain('# Project brief: Café website')
    expect(md).toContain('## Scope\nCafé website\n> “website for my café” (S1)')
    expect(md).toContain('## Budget and payment\nTo be confirmed')
    expect(md).toContain('- Style: unclear (“modern”)')
    expect(md).toContain('> S4: Call me on [phone]')
    expect(md).not.toContain('98765')
  })
  it('marks freelancer assumptions in the copied brief', () => {
    const s = reviewReducer(cafe(), { type: 'edit_section', key: 'budget', value: '₹15,000' })
    expect(briefToMarkdown(s)).toContain('₹15,000 _(freelancer assumption, not yet confirmed by the client)_')
  })
  it('questions markdown is a numbered, ranked message', () => {
    const md = questionsToMarkdown(cafe())
    expect(md.split('\n')[2]).toBe('1. What date do you need the website live by?')
    expect(md).toContain('   Options: Minimal / Animations / Dark mode / Other')
  })
})

describe('Input checks and privacy (FR-1, FR-2, NFR-4)', () => {
  it('rejects empty and too-long input', () => {
    expect(validateRequest('   ')).toMatch(/Paste a client request/)
    expect(validateRequest('a'.repeat(MAX_CHARS + 1))).toMatch(/limit is 15,000/)
    expect(validateRequest('Need a website')).toBeNull()
  })
  it('masks Indian phone numbers and emails', () => {
    expect(maskContacts('Call 98765 43210 or +91-98765-43210, mail a.b@x.co.in')).toBe(
      'Call [phone] or [phone], mail [email]',
    )
  })
  it('splits lines and sentences, dropping emoji-only bits', () => {
    expect(splitSentences('Hi! Need a site.\nquickly pls 🙏\n🙏')).toEqual(['Hi!', 'Need a site.', 'quickly pls 🙏'])
  })
  it('any other text gets an honest partial preview with masked sentences', () => {
    const r = mockReview('Need app. Call 9876543210')
    expect(r.mode).toBe('partial')
    expect(r.sentences.map((s) => s.text)).toEqual(['Need app.', 'Call [phone]'])
    expect(r.items.every((i) => i.label === 'missing')).toBe(true)
  })
})

describe('Client answers settle decisions (FR-17)', () => {
  const accept = (s: ReturnType<typeof cafe>, category: 'budget' | 'style', text: string) =>
    reviewReducer(s, { type: 'accept_answer', questionId: `q-${category}`, category, text, answeredAt: '2026-12-06T10:00:00Z' })

  it('an accepted answer becomes Confirmed with the answer as evidence and raises readiness', () => {
    const before = cafe()
    const s = accept(before, 'budget', 'Under ₹10k')
    const item = s.review.items.find((i) => i.category === 'budget' && i.label === 'confirmed')!
    expect(item.source).toBe('client')
    expect(item.answer).toEqual({ question_id: 'q-budget', text: 'Under ₹10k', answered_at: '2026-12-06T10:00:00Z' })
    expect(s.review.items.some((i) => i.category === 'budget' && i.label === 'missing')).toBe(false)
    expect(computeReadiness(s.review.items).settled).toBe(computeReadiness(before.review.items).settled + 1)
    const section = buildBrief(s).sections.find((x) => x.evidence.some((e) => e.answeredAt))!
    expect(section.status).toBe('confirmed')
    expect(briefToMarkdown(s)).toContain('> Client answer, 6 Dec: “Under ₹10k”')
  })

  it("keeps the client's vague words and clears the freelancer's guesses for that topic", () => {
    let s = cafe()
    const modern = s.review.items.find((i) => i.category === 'style')!
    s = reviewReducer(s, { type: 'toggle_option', itemId: modern.id, option: 'Minimal' })
    s = accept(s, 'style', 'Dark mode')
    const style = s.review.items.filter((i) => i.category === 'style')
    expect(style.map((i) => [i.label, i.source])).toEqual([
      ['unclear', 'client'],
      ['confirmed', 'client'],
    ])
    expect(style[0].selected_options).toEqual([])
    expect(buildBrief(s).sections.find((x) => x.value === 'Dark mode')?.status).toBe('confirmed')
  })

  it('undo puts the topic back to Missing when nothing else covers it', () => {
    const s = accept(cafe(), 'budget', 'Under ₹10k')
    const back = reviewReducer(s, { type: 'undo_answer', questionId: 'q-budget' })
    expect(back.review.items.filter((i) => i.category === 'budget').map((i) => i.label)).toEqual(['missing'])
    expect(computeReadiness(back.review.items).settled).toBe(computeReadiness(cafe().review.items).settled)
  })
})

describe('Follow-up decisions and the question shortlist (FR-28, FR-29)', () => {
  // A café review plus three payment follow-ups, as the backend adds them for "Customers pay online".
  const withFollowUps = () => {
    const s = cafe()
    const because = { quote: 'pay online', sentence_ids: [s.review.sentences[0].id] }
    const f = (decision: string, title: string, category: Item['category']): Item => ({
      id: `f-${decision}`,
      label: 'missing',
      category,
      title,
      quote: null,
      sentence_ids: [],
      note: 'Needed because the client asked for online payments. Not stated in the message.',
      verification: 'not_checked',
      options: [],
      selected_options: [],
      source: 'client',
      decision,
      because,
    })
    const items = [
      ...s.review.items,
      f('payment-methods', 'Payment methods', 'features'),
      f('refunds', 'Failed payments and refunds', 'features'),
    ]
    const extra = Array.from({ length: 10 }, (_, n) => ({
      id: `x${n}`,
      rank: s.review.questions.length + n + 1,
      text: `Extra question ${n + 1}`,
      why_it_matters: '',
      options: [],
      blocks: [],
      item_id: null,
    }))
    return { ...s, review: { ...s.review, items, questions: [...s.review.questions, ...extra] } }
  }

  it('the shortlist is the first 8 by rank; nothing else is dropped', () => {
    const s = withFollowUps()
    const { shortlist, others } = splitQuestions(s.review.questions)
    expect(shortlist).toHaveLength(SHORTLIST)
    expect(shortlist.length + others.length).toBe(s.review.questions.length)
    expect(shortlist.map((q) => q.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })

  it('copy sends only the shortlist, and a question can be moved into it', () => {
    let s = withFollowUps()
    const last = byRank(s.review.questions).at(-1)!
    expect(questionsToMarkdown(s)).not.toContain(last.text)
    s = reviewReducer(s, { type: 'to_shortlist', id: last.id })
    const { shortlist } = splitQuestions(s.review.questions)
    expect(shortlist.at(-1)!.id).toBe(last.id)
    expect(questionsToMarkdown(s)).toContain(last.text)
    expect(byRank(s.review.questions).map((q) => q.rank)).toEqual(s.review.questions.map((_, n) => n + 1))
  })

  it("follow-ups never raise readiness or fill a brief section, and the copied brief says why they're there", () => {
    const base = cafe()
    const s = withFollowUps()
    expect(computeReadiness(s.review.items)).toEqual(computeReadiness(base.review.items))
    expect(buildBrief(s).sections).toEqual(buildBrief(base).sections)
    const md = briefToMarkdown(s)
    expect(md).toContain('## Open decisions for what the client asked')
    expect(md).toContain('- Payment methods (because the client wrote “pay online”)')
  })

  it('accepting an answer to a follow-up settles only that decision; undo brings it back', () => {
    let s = withFollowUps()
    const answer = { type: 'accept_answer' as const, questionId: 'q9', category: 'features' as const }
    s = reviewReducer(s, { ...answer, text: 'UPI and cards', answeredAt: '2026-12-08T10:00:00Z', itemId: 'f-payment-methods' })
    const settled = s.review.items.find((i) => i.answer?.question_id === 'q9')!
    expect(settled).toMatchObject({ label: 'confirmed', title: 'Payment methods: UPI and cards', decision: 'payment-methods' })
    expect(s.review.items.some((i) => i.id === 'f-refunds')).toBe(true) // the other follow-up stays open
    expect(s.review.items.some((i) => i.id === 'f-payment-methods')).toBe(false)
    expect(computeReadiness(s.review.items).settled).toBe(computeReadiness(cafe().review.items).settled)

    s = reviewReducer(s, { type: 'undo_answer', questionId: 'q9' })
    expect(s.review.items.find((i) => i.id === 'f-payment-methods')).toMatchObject({
      label: 'missing',
      title: 'Payment methods',
      answer: null,
    })
  })

  it("answering a plain topic question doesn't delete that topic's follow-ups", () => {
    let s = withFollowUps()
    s = reviewReducer(s, {
      type: 'accept_answer',
      questionId: 'q1',
      category: 'features',
      text: 'Menu and contact form',
      answeredAt: '2026-12-08T10:00:00Z',
    })
    expect(s.review.items.filter((i) => i.decision).map((i) => i.id)).toEqual(['f-payment-methods', 'f-refunds'])
  })
})

describe('Conflict records (M1c)', () => {
  const at = '2026-12-08T10:00:00Z'
  const withConflict = () => {
    const s = cafe()
    const conflict: Conflict = {
      id: 'k1',
      type: 'budget',
      status: 'open',
      certainty: 'verified',
      found_by: 'code',
      item_ids: [],
      evidence: [
        { quote: 'Budget around 50k', sentence_id: 'S1' },
        { quote: "can't go above 40k", sentence_id: 'S2' },
      ],
      explanation: 'Two different budgets.',
      question: 'Which budget should I plan for?',
      options: ['Budget around 50k', "can't go above 40k"],
      resolution: null,
      resolved_by: null,
      resolved_at: null,
      history: [{ at, action: 'found', by: 'code', note: '' }],
    }
    const q = { id: 'qk', rank: 0, text: conflict.question, why_it_matters: '', options: [], blocks: ['budget' as const], item_id: null, conflict_id: 'k1' }
    return { ...s, review: { ...s.review, conflicts: [conflict], questions: [q, ...s.review.questions] } }
  }

  it("the freelancer's decision is recorded as theirs, with history; reopen keeps the history", () => {
    let s = reviewReducer(withConflict(), { type: 'resolve_conflict', id: 'k1', resolution: '45k', at })
    let c = s.review.conflicts![0]
    expect(c).toMatchObject({ status: 'resolved', resolution: '45k', resolved_by: 'freelancer', resolved_at: at })
    expect(computeReadiness(s.review.items)).toEqual(computeReadiness(cafe().review.items)) // not the client's word
    expect(briefToMarkdown(s)).toContain('freelancer decision, not confirmed by the client: 45k')
    s = reviewReducer(s, { type: 'reopen_conflict', id: 'k1', at })
    c = s.review.conflicts![0]
    expect(c).toMatchObject({ status: 'open', resolution: null, resolved_by: null })
    expect(c.history.map((h) => h.action)).toEqual(['found', 'resolved', 'reopened'])
  })

  it('an empty decision is ignored; "not a conflict" keeps both statements and the reason', () => {
    const s0 = withConflict()
    expect(reviewReducer(s0, { type: 'resolve_conflict', id: 'k1', resolution: '  ', at })).toBe(s0)
    const s = reviewReducer(s0, { type: 'dismiss_conflict', id: 'k1', note: 'Different products', at })
    const c = s.review.conflicts![0]
    expect(c.status).toBe('dismissed')
    expect(c.evidence).toHaveLength(2)
    expect(c.history.at(-1)).toMatchObject({ action: 'dismissed', by: 'freelancer', note: 'Different products' })
  })

  it("the client's accepted answer settles the conflict as the client's; undo reopens it", () => {
    let s = reviewReducer(withConflict(), {
      type: 'accept_answer',
      questionId: 'qk',
      category: 'budget',
      text: '45k',
      answeredAt: at,
    })
    expect(s.review.conflicts![0]).toMatchObject({ status: 'resolved', resolved_by: 'client', resolution: '45k' })
    expect(briefToMarkdown(s)).toContain('settled by the client: 45k')
    s = reviewReducer(s, { type: 'undo_answer', questionId: 'qk', at })
    expect(s.review.conflicts![0].status).toBe('open')
    expect(s.review.conflicts![0].history.at(-1)?.note).toContain('taken back')
  })

  it('an old saved project without conflicts still works', () => {
    const s = cafe()
    expect(s.review.conflicts).toBeUndefined()
    expect(reviewReducer(s, { type: 'reopen_conflict', id: 'k1', at })).toBe(s)
    expect(briefToMarkdown(s)).not.toContain('Conflicting statements')
  })
})

describe('design examples in the copied brief (FR-37)', () => {
  it('lists each example as ALIGNORA’s description, not the client’s words', () => {
    const s = initialState({
      ...mockReview(SAMPLES[0].text),
      references: [
        { label: 'Image 2', what: 'Home page of a clothing store', sections: ['Top menu'], style: ['White, orange accent'], elements: ['Search'], words: '' },
      ],
    })
    const md = briefToMarkdown(s)
    expect(md).toContain('## Examples the client shared')
    expect(md).toContain('- Image 2: Home page of a clothing store (ALIGNORA’s description of the picture, not the client’s words)')
    expect(md).toContain('  - Things a visitor can use: Search')
    expect(briefToMarkdown(initialState(mockReview(SAMPLES[0].text)))).not.toContain('Examples the client shared')
  })
})
