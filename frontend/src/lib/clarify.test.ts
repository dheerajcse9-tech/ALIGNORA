// M2: complete client clarification. Answer threads, statuses, settled questions, recalculation.
import { describe, expect, it } from 'vitest'
import { mockReview } from './mockReview'
import { SAMPLES } from './samples'
import { initialState, reviewReducer } from '../state/reviewReducer'
import { byRank, isSettled, splitForReview, SHORTLIST } from './questions'
import { questionsToMarkdown } from './markdown'
import { rootOf, threadFor, threadStatus, waitingOnFollowUp } from './answers'
import type { ClientLink, ClientResponse } from './clientForm'
import type { Item, Question } from '../types'

const cafe = () => initialState(mockReview(SAMPLES[0].text))
const AT = '2026-12-08T10:00:00Z'

const response = (id: string, question_id: string, other: string, status: ClientResponse['status'], at: string) =>
  ({ id, question_id, version: 1, choices: [], other, not_sure: false, submitted_at: at, status, reason: null, events: [] }) as ClientResponse

const link = (over: Partial<ClientLink> = {}): ClientLink => ({
  id: 'L1',
  token: 't',
  created_at: '2026-12-08T09:00:00Z',
  expires_at: '2026-12-22T09:00:00Z',
  active: true,
  version: 1,
  questions: [
    { id: 'q1', text: 'What is the deadline?', options: [] },
    { id: 'q2', text: 'What is the budget?', options: [] },
  ],
  history: [
    {
      version: 1,
      at: '2026-12-08T09:00:00Z',
      reason: 'Link created',
      questions: [
        { id: 'q1', text: 'What is the deadline?', options: [] },
        { id: 'q2', text: 'What is the budget?', options: [] },
      ],
    },
  ],
  responses: [],
  answers: null,
  answered_at: null,
  ...over,
})

describe('Answer threads (M2)', () => {
  it('a question with no answer is "Awaiting response"', () => {
    const t = threadFor([link()], 'q1')!
    expect(t.questions.map((q) => q.id)).toEqual(['q1'])
    expect(threadStatus(t, false)).toBe('awaiting')
    expect(t.open?.id).toBe('q1')
  })

  it('keeps every answer; a newer one supersedes the older one, and only the newest counts', () => {
    const t = threadFor(
      [
        link({
          responses: [
            response('r1', 'q1', 'soon', 'superseded', '2026-12-08T10:00:00Z'),
            response('r2', 'q1', 'by 20 Dec', 'received', '2026-12-08T11:00:00Z'),
            response('r3', 'q2', '₹20k', 'received', '2026-12-08T11:00:00Z'),
          ],
        }),
      ],
      'q1',
    )!
    expect(t.answers.map((a) => a.id)).toEqual(['r1', 'r2']) // the budget answer is not part of this thread
    expect(t.current?.id).toBe('r2')
    expect(threadStatus(t, false)).toBe('received')
  })

  it('a clarification adds a linked question; the original and its answer stay, and versions are listed', () => {
    const follow = { id: 'q1~1', text: 'Which date exactly?', options: [], parent_id: 'q1', kind: 'clarification' as const }
    const qs = [{ id: 'q1', text: 'What is the deadline?', options: [], closed: true }, link().questions[1], follow]
    const l = link({
      version: 2,
      questions: qs,
      history: [...link().history!, { version: 2, at: AT, reason: 'Follow-up to “What is the deadline?”', questions: qs }],
      responses: [response('r1', 'q1', 'soon', 'clarification_requested', '2026-12-08T09:30:00Z')],
    })
    const t = threadFor([l], 'q1')!
    expect(rootOf('q1~1')).toBe('q1')
    expect(t.questions.map((q) => q.id)).toEqual(['q1', 'q1~1'])
    expect(t.open?.id).toBe('q1~1')
    expect(threadStatus(t, false)).toBe('clarification_requested')
    expect(waitingOnFollowUp(t)).toBe(true)
    expect(t.versions.map((v) => v.version)).toEqual([1, 2])
    expect(threadFor([l], 'q2')!.versions.map((v) => v.version)).toEqual([1]) // unrelated question: unchanged
  })

  it('a rejected answer stays visible with its status; an answer accepted only in an older brief still shows Accepted', () => {
    const t = threadFor([link({ responses: [response('r1', 'q1', 'soon', 'rejected', AT)] })], 'q1')!
    expect(threadStatus(t, false)).toBe('rejected')
    expect(threadStatus(t, true)).toBe('accepted')
  })

  it('collects one question across an old (cancelled) link and a new one', () => {
    const old = link({ active: false, responses: [response('r1', 'q1', 'soon', 'received', '2026-12-08T09:30:00Z')] })
    const fresh = link({ id: 'L2', created_at: '2026-12-08T12:00:00Z' })
    const t = threadFor([fresh, old], 'q1')!
    expect(t.questions.map((q) => q.linkId)).toEqual(['L1', 'L2'])
    expect(t.open?.linkId).toBe('L2')
    expect(t.current?.linkId).toBe('L1')
  })

  it('an older link without responses or history (before M2) still works', () => {
    const t = threadFor([link({ responses: undefined, history: undefined, version: undefined })], 'q1')!
    expect(t.answers).toEqual([])
    expect(t.versions).toHaveLength(1)
  })
})

describe('Settled questions leave the active shortlist (M2)', () => {
  it('an accepted answer moves its question out of the shortlist and out of the copied questions', () => {
    let s = cafe()
    const first = byRank(s.review.questions)[0]
    s = reviewReducer(s, { type: 'accept_answer', questionId: first.id, category: 'deadline', text: 'By 20 Dec', answeredAt: AT })
    expect(isSettled(first, s.review)).toBe(true)
    const { shortlist, answered } = splitForReview(s.review)
    expect(shortlist.map((q) => q.id)).not.toContain(first.id)
    expect(answered.map((q) => q.id)).toEqual([first.id])
    expect(questionsToMarkdown(s)).not.toContain(first.text)
    // Unrelated questions are kept in their order
    expect(shortlist.map((q) => q.id)).toEqual(
      byRank(s.review.questions)
        .filter((q) => q.id !== first.id)
        .slice(0, SHORTLIST)
        .map((q) => q.id),
    )
  })
})

describe('Recalculation after an accepted answer (M2)', () => {
  const followUp = (decision: string, title: string, questionId: string): Item => ({
    id: `f-${decision}`,
    label: 'missing',
    category: 'features',
    title,
    quote: null,
    sentence_ids: [],
    note: 'Needed because of the client’s answer. Not stated by the client.',
    verification: 'not_checked',
    options: [],
    selected_options: [],
    source: 'client',
    decision,
    because: { quote: 'pay online', sentence_ids: [], question_id: questionId },
  })
  const ask = (item: Item, questionId: string): Question => ({
    id: `q-${questionId}-${item.id}`,
    rank: 1,
    text: `Which ${item.title.toLowerCase()}?`,
    why_it_matters: '',
    options: [],
    blocks: [],
    item_id: item.id,
    priority: 'important',
  })

  it('adds the new decisions with their questions right after the answered one, never twice, never Confirmed', () => {
    let s = cafe()
    const q = byRank(s.review.questions)[1]
    s = reviewReducer(s, { type: 'accept_answer', questionId: q.id, category: 'features', text: 'Customers pay online', answeredAt: AT })
    const before = s.review.items.length
    const items = [followUp('payment-provider', 'Payment provider', q.id), followUp('refunds', 'Refunds', q.id)]
    const action = { type: 'add_followups' as const, questionId: q.id, items, questions: items.map((i) => ask(i, q.id)) }
    s = reviewReducer(s, action)
    expect(s.review.items.length).toBe(before + 2)
    expect(s.review.items.filter((i) => i.decision).every((i) => i.label === 'missing')).toBe(true)
    const order = byRank(s.review.questions).map((x) => x.id)
    expect(order.slice(order.indexOf(q.id) + 1, order.indexOf(q.id) + 3)).toEqual(items.map((i) => `q-${q.id}-${i.id}`))
    expect(byRank(s.review.questions).map((x) => x.rank)).toEqual(s.review.questions.map((_, n) => n + 1))
    // The same answer again adds nothing
    expect(reviewReducer(s, action)).toBe(s)
  })

  it('undo removes the follow-ups that answer brought, but keeps one the client has already answered', () => {
    let s = cafe()
    const q = byRank(s.review.questions)[1]
    const others = s.review.questions.filter((x) => x.id !== q.id).map((x) => x.text)
    s = reviewReducer(s, { type: 'accept_answer', questionId: q.id, category: 'features', text: 'Customers pay online', answeredAt: AT })
    const items = [followUp('payment-provider', 'Payment provider', q.id), followUp('refunds', 'Refunds', q.id)]
    s = reviewReducer(s, { type: 'add_followups', questionId: q.id, items, questions: items.map((i) => ask(i, q.id)) })
    const refundQ = `q-${q.id}-f-refunds`
    s = reviewReducer(s, { type: 'accept_answer', questionId: refundQ, category: 'features', text: 'No refunds', answeredAt: AT, itemId: 'f-refunds' })
    s = reviewReducer(s, { type: 'undo_answer', questionId: q.id, at: AT })
    expect(s.review.items.find((i) => i.id === 'f-payment-provider')).toBeUndefined()
    expect(s.review.questions.find((x) => x.id === `q-${q.id}-f-payment-provider`)).toBeUndefined()
    expect(s.review.items.find((i) => i.id === `a-${refundQ}`)?.label).toBe('confirmed') // already answered: kept
    // Every unrelated question is still there
    for (const t of others) expect(s.review.questions.map((x) => x.text)).toContain(t)
  })

  it('moving a question into the shortlist ignores answered questions', () => {
    let s = cafe()
    const extra = Array.from({ length: 10 }, (_, n) => ({
      id: `x${n}`,
      rank: s.review.questions.length + n + 1,
      text: `Extra ${n}`,
      why_it_matters: '',
      options: [],
      blocks: [],
      item_id: null,
    }))
    s = { ...s, review: { ...s.review, questions: [...s.review.questions, ...extra] } }
    const first = byRank(s.review.questions)[0]
    s = reviewReducer(s, { type: 'accept_answer', questionId: first.id, category: 'deadline', text: 'By 20 Dec', answeredAt: AT })
    const last = byRank(s.review.questions).at(-1)!
    s = reviewReducer(s, { type: 'to_shortlist', id: last.id })
    const { shortlist } = splitForReview(s.review)
    expect(shortlist).toHaveLength(SHORTLIST)
    expect(shortlist.at(-1)!.id).toBe(last.id)
  })
})
