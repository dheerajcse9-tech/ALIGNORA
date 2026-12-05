import { describe, expect, it } from 'vitest'
import { findQuoteRange, segmentSentence } from './evidence'
import { computeReadiness } from './readiness'
import { buildBrief, TBC } from './brief'
import { briefToMarkdown, questionsToMarkdown } from './markdown'
import { maskContacts, mockReview, splitSentences } from './mockReview'
import { validateRequest, MAX_CHARS } from './api'
import { SAMPLES } from './samples'
import { initialState, reviewReducer } from '../state/reviewReducer'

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
