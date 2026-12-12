import { describe, expect, it } from 'vitest'
import type { Item, Review, Sentence } from '../types'
import { initialState } from '../state/reviewReducer'
import { computeReadiness } from './readiness'
import { checkDeadline, contentDates, readDate } from './dates'

const TODAY = new Date(2026, 11, 12) // Sat 12 Dec 2026
const iso = (d: Date | null | undefined) => d && `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`

function deadline(quote: string, p: Partial<Item> = {}): Item {
  return {
    id: 'd1',
    label: 'confirmed',
    category: 'deadline',
    title: 'Deadline',
    quote,
    sentence_ids: ['S1'],
    note: null,
    verification: 'agreed',
    options: [],
    selected_options: [],
    source: 'client',
    ...p,
  }
}

function review(items: Item[], sentences: Sentence[]): Review {
  return {
    project_type: 'website',
    project_name: 'Café website',
    summary: '',
    sentences,
    items,
    questions: [],
    deliverables: [],
    mode: 'full',
    warnings: [],
    conflicts: [],
  }
}

describe('date reader (FR-44)', () => {
  it('reads clear dates and periods, with or without a year', () => {
    expect(iso(readDate('live by 20 January', TODAY)?.date)).toBe('2027-1-20') // already gone this year → next
    expect(iso(readDate('on 24 December', TODAY)?.date)).toBe('2026-12-24')
    expect(iso(readDate('January 20th, 2027 please', TODAY)?.date)).toBe('2027-1-20')
    expect(iso(readDate('by 5 March 2027', TODAY)?.date)).toBe('2027-3-5')
    expect(iso(readDate('deadline 20/01/2027', TODAY)?.date)).toBe('2027-1-20') // day first
    expect(iso(readDate('in 6 weeks', TODAY)?.date)).toBe('2027-1-23')
    expect(readDate('within a month', TODAY)?.kind).toBe('relative')
    expect(readDate('by 3 Nov 2026', TODAY)?.year).toBe(true)
  })

  it('never turns a vague or impossible date into one', () => {
    for (const vague of [
      'ASAP',
      'before Diwali',
      'quickly',
      'soon',
      'next season',
      'next week',
      'by month end',
      '1/2',
      '20/01',
    ])
      expect(readDate(vague, TODAY)).toBeNull()
    expect(readDate('31 February 2027', TODAY)).toBeNull()
    expect(readDate('31/02/2027', TODAY)).toBeNull()
    expect(readDate('may be later', TODAY)).toBeNull() // “may” the word, not the month
  })

  it('shows the date of a client-confirmed deadline, and nothing for an unclear or freelancer one', () => {
    const r = review([deadline('live by 20 January')], [{ id: 'S1', text: 'Please make it live by 20 January.' }])
    const c = checkDeadline(r, TODAY)!
    expect(c.itemId).toBe('d1')
    expect(iso(c.date)).toBe('2027-1-20')
    expect(c.warnings).toEqual([])
    expect(checkDeadline(review([deadline('quickly', { label: 'unclear' })], []), TODAY)).toBeNull()
    expect(checkDeadline(review([deadline('by 20 January', { source: 'freelancer' })], []), TODAY)).toBeNull()
    expect(checkDeadline(review([deadline('before Diwali')], []), TODAY)).toBeNull()
  })

  it('warns when the date has already passed, without changing the label', () => {
    const r = review([deadline('by 3 November 2026')], [{ id: 'S1', text: 'Finish it by 3 November 2026.' }])
    const c = checkDeadline(r, TODAY)!
    expect(c.warnings).toHaveLength(1)
    expect(c.warnings[0]).toMatch(/has already passed/)
    expect(r.items[0].label).toBe('confirmed')
  })

  it('warns when the client sends content after, or too close to, the deadline', () => {
    const sentences = [
      { id: 'S1', text: 'The site must be live by 20 January.' },
      { id: 'S2', text: 'I will send the text and photos by 15 January.' },
    ]
    const close = checkDeadline(review([deadline('live by 20 January')], sentences), TODAY)!
    expect(close.warnings).toHaveLength(1)
    expect(close.warnings[0]).toMatch(/^Only 3 working days between the content the client sends \(.*S2\)/)

    const after = [sentences[0], { id: 'S2', text: 'We’ll share the menu on 25 January.' }]
    expect(checkDeadline(review([deadline('live by 20 January')], after), TODAY)!.warnings[0]).toMatch(
      /on or after the deadline/,
    )

    const early = [sentences[0], { id: 'S2', text: 'I will send the photos by 18 December.' }]
    expect(checkDeadline(review([deadline('live by 20 January')], early), TODAY)!.warnings).toEqual([])

    const hinglish = [sentences[0], { id: 'S2', text: 'Photos 18 January tak bhej dunga.' }]
    expect(checkDeadline(review([deadline('live by 20 January')], hinglish), TODAY)!.warnings).toHaveLength(1)
  })

  it('only the client handing something over is a content date', () => {
    const sentences = [
      { id: 'S1', text: 'Launch on 20 January.' },
      { id: 'S2', text: 'Our sale starts on 18 January.' }, // not a hand-over
      { id: 'S3', text: 'You can send me the design by 16 January.' }, // the freelancer sends, not the client
      { id: 'S4', text: 'I will send the logo soon.' }, // no readable date
    ]
    expect(contentDates(review([], sentences), TODAY)).toEqual([])
  })

  it('an accepted client answer gives the date, and Readiness is unchanged', () => {
    const answered = deadline('quickly', {
      answer: { question_id: 'q1', text: 'by 15 February', answered_at: '2026-12-12T10:00:00Z' },
    } as Partial<Item>)
    const r = review([answered], [{ id: 'S1', text: 'Need it quickly.' }])
    expect(iso(checkDeadline(r, TODAY)!.date)).toBe('2027-2-15')
    const s = initialState(r)
    const before = JSON.stringify(computeReadiness(s.review.items))
    const items = JSON.stringify(s.review.items)
    checkDeadline(s.review, TODAY)
    expect(JSON.stringify(computeReadiness(s.review.items))).toBe(before) // the reader only reads
    expect(JSON.stringify(s.review.items)).toBe(items)
  })
})
