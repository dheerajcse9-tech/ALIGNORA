import { describe, expect, it } from 'vitest'
import type { Item, Review, ReviewState } from '../types'
import { initialState, reviewReducer } from '../state/reviewReducer'
import { docToMarkdown } from './documents'
import {
  buildChangeRequest,
  buildProposal,
  compareToLocked,
  EXAMPLE_RATES,
  EMPTY_RATES,
  money,
  proposalToDoc,
  readRates,
  snapshotOf,
  unitOf,
  words,
} from './proposal'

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

function review(items: Item[]): Review {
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
  }
}

const STORE = (): ReviewState =>
  initialState(
    review([
      item({ category: 'deliverable', title: 'Online store', quote: 'online store' }),
      item({ category: 'pages', title: 'Home page', quote: 'Home' }),
      item({ category: 'pages', title: 'Contact page', quote: 'Contact' }),
      item({ category: 'features', title: 'Add products', quote: 'add products' }),
      item({ category: 'features', title: 'Razorpay integration', quote: 'Payments through Razorpay' }),
      item({ category: 'features', title: 'Features: “easy checkout”', label: 'unclear', quote: 'easy checkout' }),
      item({ category: 'features', title: 'Not included: cash on delivery', quote: 'No cash on delivery' }),
      item({ category: 'features', title: 'Payment refunds', label: 'missing', quote: null, sentence_ids: [], decision: 'refunds', because: { quote: 'Payments through Razorpay', sentence_ids: ['S1'] } }),
      item({ category: 'budget', title: 'Total budget', quote: 'Budget is ₹85,000' }),
      item({ category: 'deadline', title: 'Launch date', quote: 'launch on 15 February 2027' }),
      item({ category: 'style', title: 'Style', label: 'missing', quote: null, sentence_ids: [] }),
    ]),
  )

describe('Rate card', () => {
  it('broken or missing values fall back to zero, never crash', () => {
    expect(readRates(null)).toEqual(EMPTY_RATES)
    expect(readRates({ page: { price: -5, days: 'x' }, feature: { price: 4000, days: 2 }, dayRate: Infinity })).toEqual({
      ...EMPTY_RATES,
      feature: { price: 4000, days: 2 },
    })
  })
  it('formats rupees the Indian way', () => {
    expect(money(150000)).toBe('₹1,50,000')
  })
})

describe('Proposal is built by code from the agreed scope (FR-41)', () => {
  it('prices each agreed page and feature from the rate card, integrations at the integration rate', () => {
    const p = buildProposal(STORE(), EXAMPLE_RATES)
    const byText = Object.fromEntries(p.lines.map((l) => [l.text, l]))
    expect(byText['Home page']).toMatchObject({ unit: 'page', price: 2500, days: 1, status: 'agreed' })
    expect(byText['Add products']).toMatchObject({ unit: 'feature', price: 4000, days: 2 })
    expect(byText['Razorpay integration']).toMatchObject({ unit: 'integration', price: 6000, days: 3 })
    expect(byText['Project setup, testing and launch']).toMatchObject({ unit: 'base', price: 8000, status: null })
    expect(p.total).toBe(8000 + 2500 * 2 + 4000 + 6000)
    expect(p.days).toBe(3 + 1 * 2 + 2 + 3)
  })

  it('every priced point carries the client’s words', () => {
    const p = buildProposal(STORE(), EXAMPLE_RATES)
    for (const l of p.lines.filter((x) => x.unit !== 'base')) expect(l.source).toMatch(/^S1: “.+”$/)
  })

  it('never prices an open point: unclear, missing and follow-ups are “priced once decided”', () => {
    const p = buildProposal(STORE(), EXAMPLE_RATES)
    const priced = p.lines.map((l) => l.text).join(' ')
    expect(priced).not.toMatch(/checkout|refund|cash on delivery/i)
    const open = p.open.map((o) => o.text).join(' | ')
    expect(open).toContain('“easy checkout”')
    expect(open).toContain('Payment refunds')
    expect(p.excluded.map((e) => e.text)).toEqual(['cash on delivery'])
  })

  it('a freelancer relabel is priced but marked as their assumption', () => {
    const s = STORE()
    const unclear = s.review.items.find((i) => i.label === 'unclear')!
    const p = buildProposal(reviewReducer(s, { type: 'set_label', itemId: unclear.id, label: 'confirmed' }), EXAMPLE_RATES)
    expect(p.lines.find((l) => l.id === `i-${unclear.id}`)).toMatchObject({ status: 'assumption' })
  })

  it('with no rates there is no base line and nothing costs anything (no guessing)', () => {
    const p = buildProposal(STORE(), EMPTY_RATES)
    expect(p.lines.some((l) => l.unit === 'base')).toBe(false)
    expect(p.total).toBe(0)
  })

  it('edits, removals and added lines are kept, marked as the freelancer’s, and change the total', () => {
    let s = STORE()
    const home = buildProposal(s, EXAMPLE_RATES).lines.find((l) => l.text === 'Home page')!
    s = reviewReducer(s, { type: 'proposal_edit_line', id: home.id, price: 4000, text: 'Home page with banner' })
    s = reviewReducer(s, { type: 'proposal_remove_line', id: 'base' })
    s = reviewReducer(s, { type: 'proposal_add_line', text: 'Product photo editing', price: 3000, days: 2 })
    s = reviewReducer(s, { type: 'proposal_edit_line', id: 'base', price: -50 })
    const p = buildProposal(s, EXAMPLE_RATES)
    expect(p.lines.find((l) => l.id === home.id)).toMatchObject({ text: 'Home page with banner', price: 4000, edited: true })
    expect(p.lines.some((l) => l.id === 'base')).toBe(false)
    expect(p.removed.map((l) => l.id)).toEqual(['base'])
    expect(p.lines.at(-1)).toMatchObject({ unit: 'custom', source: 'Added by you', status: 'assumption', price: 3000 })
    expect(p.total).toBe(4000 + 2500 + 4000 + 6000 + 3000)
    const back = buildProposal(reviewReducer(s, { type: 'proposal_restore_line', id: 'base' }), EXAMPLE_RATES)
    expect(back.lines.find((l) => l.id === 'base')!.price).toBe(0) // a negative price was cleaned to 0
  })

  it('the locked scope holds what was agreed and what was ruled out', () => {
    const p = buildProposal(STORE(), EXAMPLE_RATES)
    expect(p.scope.find((x) => x.title === 'cash on delivery')?.status).toBe('excluded')
    expect(p.scope.find((x) => x.title === 'Total budget')?.status).toBe('included')
    expect(p.scope.some((x) => /easy checkout|refunds/i.test(x.title))).toBe(false)
  })

  it('reads as a document: priced table, total, open points, not included, how to accept', () => {
    const doc = proposalToDoc(snapshotOf(buildProposal(STORE(), EXAMPLE_RATES)), { version: 1 })
    const md = docToMarkdown(doc)
    expect(md).toContain('| Item | Based on | Price | Time |')
    expect(md).toContain('Total: ₹23,000, about 10 days of work.')
    expect(md).toContain('## 2. Priced once decided')
    expect(md).toContain('## 3. Not included')
    expect(md).toContain('I accept this scope')
    const locked = docToMarkdown(proposalToDoc(snapshotOf(buildProposal(STORE(), EXAMPLE_RATES)), { accepted: { name: 'Meera', at: '2026-12-12T10:00:00Z' } }))
    expect(locked).toContain('Accepted by Meera on')
    expect(locked).toContain('locked')
  })
})

describe('Units', () => {
  it('pages are pages; features that connect to a service are integrations', () => {
    expect(unitOf({ category: 'pages', title: 'About', quote: 'About' })).toBe('page')
    expect(unitOf({ category: 'features', title: 'Order tracking', quote: 'track orders' })).toBe('feature')
    expect(unitOf({ category: 'features', title: 'WhatsApp alerts', quote: 'alerts on WhatsApp' })).toBe('integration')
    expect(unitOf({ category: 'style', title: 'Brand colours', quote: 'maroon' })).toBeNull()
  })
  it('shop rules are not priced on their own; real features around them still are (owner, 13 Dec)', () => {
    const rule = (title: string, quote: string) => unitOf({ category: 'features', title, quote })
    // the detailed clothing-store sample: each of these was priced as its own feature or integration
    expect(rule('Shipping costs', 'free above ₹1,499, otherwise ₹99')).toBeNull()
    expect(rule('Return window', 'return within 7 days')).toBeNull()
    expect(rule('Refund method', 'refund to the original payment method')).toBeNull()
    expect(rule('Exchanges', 'exchange in 10 days if the size is wrong')).toBeNull()
    expect(rule('Delivery charges', 'delivery charges of ₹40 inside the city')).toBeNull()
    // building something is still work
    expect(rule('Return requests', 'customers can request a return within 7 days from their account')).toBe('feature')
    expect(rule('Order tracking', 'track the order after shipping')).toBe('feature')
    expect(rule('Shiprocket integration', 'Shipping all over India through Shiprocket')).toBe('integration')
    expect(rule('Guest checkout', 'check out as a guest')).toBe('feature')
  })
  it('a proposal lists shop rules and payment options as set up with the priced work, never charged twice', () => {
    const s = initialState(
      review([
        item({ category: 'features', title: 'Razorpay integration', quote: 'Payments through Razorpay' }),
        item({ category: 'features', title: 'Payment methods', quote: 'UPI, cards and net banking' }),
        item({ category: 'features', title: 'Shiprocket integration', quote: 'Shipping all over India through Shiprocket' }),
        item({ category: 'features', title: 'Shipping costs', quote: 'free above ₹1,499, otherwise ₹99' }),
        item({ category: 'features', title: 'Return window', quote: 'return within 7 days' }),
        item({ category: 'features', title: 'Update stock', quote: 'update stock' }),
      ]),
    )
    const p = buildProposal(s, EXAMPLE_RATES)
    expect(p.lines.filter((l) => l.unit !== 'base').map((l) => l.text)).toEqual([
      'Razorpay integration',
      'Shiprocket integration',
      'Update stock',
    ])
    expect(p.included.map((x) => x.text)).toEqual(['Payment methods', 'Shipping costs', 'Return window'])
    expect(p.included.every((x) => x.source.includes('“'))).toBe(true) // still with the client's words
    expect(p.scope.filter((x) => x.status === 'included')).toHaveLength(6) // still part of the locked scope
    const md = docToMarkdown(proposalToDoc(p))
    expect(md).toContain('Set up with the work above, at no extra cost')
    expect(md).toContain('Shipping costs')
    // with no payment integration priced, payment methods are the payment work and keep their price
    const alone = buildProposal(
      initialState(review([item({ category: 'features', title: 'Payment methods', quote: 'UPI and cards' })])),
      EXAMPLE_RATES,
    )
    expect(alone.lines.some((l) => l.text === 'Payment methods' && l.unit === 'integration')).toBe(true)
    expect(alone.included).toEqual([])
  })
  it('words: lower case, singular, no filler, numbers without commas', () => {
    expect([...words('Add the Products for ₹85,000')]).toEqual(['product', '85000'])
  })
})

describe('Scope Lock: a later message checked against the locked scope', () => {
  const locked = () => ({ number: 1, snapshot: snapshotOf(buildProposal(STORE(), EXAMPLE_RATES)) })
  const later = (items: Item[]) => compareToLocked(locked().snapshot.scope, review(items))

  it('a point already agreed is “included”, at no extra cost', () => {
    const r = later([item({ category: 'features', title: 'Add new products', quote: 'add new products' })])
    expect(r[0].status).toBe('included')
  })

  it('a new feature, page or integration is a change, priced by its kind', () => {
    const r = later([
      item({ category: 'features', title: 'Wishlist', quote: 'a wishlist' }),
      item({ category: 'pages', title: 'Blog page', quote: 'a blog' }),
      item({ category: 'features', title: 'WhatsApp order alerts', quote: 'order alerts on WhatsApp' }),
    ])
    expect(r.map((x) => [x.status, x.unit])).toEqual([
      ['change', 'feature'],
      ['change', 'page'],
      ['change', 'integration'],
    ])
  })

  it('the same words filed under two topics are one change, priced once (found in the browser check)', () => {
    const r = later([
      item({ category: 'pages', title: 'Wishlist page', quote: 'wishlist page' }),
      item({ category: 'deliverable', title: 'Wishlist page', quote: 'wishlist page' }),
      item({ category: 'content', title: 'Blog section', quote: 'blog section' }),
      item({ category: 'features', title: 'Blog section', quote: 'blog section' }),
    ])
    expect(r.map((x) => [x.text, x.unit])).toEqual([
      ['Wishlist page', 'page'],
      ['Blog section', 'feature'],
    ])
    const cr = buildChangeRequest(r, EXAMPLE_RATES, locked())
    expect(cr.lines).toHaveLength(2)
  })

  it('asking for something locked as not included is a conflict', () => {
    const r = later([item({ category: 'features', title: 'Cash on delivery', quote: 'add cash on delivery' })])
    expect(r[0]).toMatchObject({ status: 'conflict' })
    expect(r[0].reason).toContain('not included')
  })

  it('ruling out something that was agreed is a conflict', () => {
    const r = later([item({ category: 'features', title: 'Not included: Razorpay', quote: 'no Razorpay' })])
    expect(r[0].status).toBe('conflict')
  })

  it('a different budget or deadline is a conflict; the same one is included', () => {
    const r = later([
      item({ category: 'budget', title: 'Budget', quote: 'budget is now ₹60,000' }),
      item({ category: 'deadline', title: 'Launch', quote: 'launch on 15 February' }),
      item({ category: 'deadline', title: 'Launch', quote: 'go live by 2 March' }),
    ])
    expect(r.map((x) => x.status)).toEqual(['conflict', 'included', 'conflict'])
    expect(r[0].reason).toContain('₹85,000')
  })

  it('missing points and follow-ups are not part of the comparison', () => {
    const r = later([
      item({ category: 'style', title: 'Style', label: 'missing', quote: null }),
      item({ category: 'features', title: 'Refunds', label: 'missing', quote: null, decision: 'refunds' }),
    ])
    expect(r).toEqual([])
  })

  it('a change request prices the changes, lists conflicts to settle (no price) and extends the scope', () => {
    const changes = later([
      item({ category: 'features', title: 'Wishlist', quote: 'a wishlist' }),
      item({ category: 'pages', title: 'Blog page', quote: 'a blog' }),
      item({ category: 'features', title: 'Cash on delivery', quote: 'add cash on delivery' }),
      item({ category: 'features', title: 'Add new products', quote: 'add new products' }),
    ])
    const cr = buildChangeRequest(changes, EXAMPLE_RATES, locked())
    expect(cr).toMatchObject({ kind: 'change', basedOn: 1, total: 4000 + 2500, days: 3 })
    expect(cr.open.map((o) => o.text)).toEqual(['Cash on delivery (“add cash on delivery”)'])
    expect(cr.included.length).toBe(1)
    expect(cr.scope.filter((p) => p.title === 'Wishlist' && p.status === 'included').length).toBe(1)
    const md = docToMarkdown(proposalToDoc(cr, { version: 2 }))
    expect(md).toContain('# Change request')
    expect(md).toContain('Effect of this change: +₹6,500, +3 days.')
    expect(md).toContain('**Changes to:** v1 (accepted)')
  })

  it('a removal is listed, not priced, and takes the point out of the next scope', () => {
    const changes = later([item({ category: 'pages', title: 'Not included: Contact page', quote: 'skip the contact page' })])
    // the contact page was agreed, so this is a conflict for the freelancer to settle first
    expect(changes[0].status).toBe('conflict')
    const blog = later([item({ category: 'pages', title: 'Not included: blog', quote: 'no blog' })])
    expect(blog[0]).toMatchObject({ status: 'change', removal: true })
    const cr = buildChangeRequest(blog, EXAMPLE_RATES, locked())
    expect(cr.lines[0]).toMatchObject({ text: 'Remove: blog', price: 0 })
  })
})
