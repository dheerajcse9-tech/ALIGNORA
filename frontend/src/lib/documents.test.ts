import { describe, expect, it } from 'vitest'
import { buildClientDoc, buildDoc, buildSrs, docToMarkdown, type DocBlock, type DocLine, type DocModel } from './documents'
import { mockReview } from './mockReview'
import { SAMPLES } from './samples'
import { initialState, reviewReducer } from '../state/reviewReducer'
import type { ReviewState } from '../types'

const cafe = () => initialState(mockReview(SAMPLES[0].text))
const fest = () => initialState(mockReview(SAMPLES[1].text))

const lines = (doc: DocModel): DocLine[] => doc.blocks.flatMap((b) => (b.type === 'list' ? b.lines : []))
const tables = (doc: DocModel) => doc.blocks.filter((b): b is Extract<DocBlock, { type: 'table' }> => b.type === 'table')
const headings = (doc: DocModel) => doc.blocks.filter((b) => b.type === 'heading').map((b) => (b as { text: string }).text)
const allText = (doc: DocModel) => docToMarkdown(doc)

/** Every quote a document cites must be words of the client's message (or an accepted answer). */
function citedQuotes(doc: DocModel): string[] {
  return [...allText(doc).matchAll(/S\d+(?:, S\d+)*: “([^”]+)”/g)].map((m) => m[1])
}

describe('Client Project Scope Document (FR-40)', () => {
  it('has the sections the client needs, in order', () => {
    const h = headings(buildClientDoc(cafe()))
    const order = ['1. Overview', '2. What will be built', '3. Not included', '4. What you will provide', '5. Timeline and budget', '6. Still to decide']
    expect(order.every((x) => h.includes(x))).toBe(true)
    expect(order.map((x) => h.indexOf(x))).toEqual([...order.map((x) => h.indexOf(x))].sort((a, b) => a - b))
  })

  it('writes only client-confirmed points as Agreed, each with the client’s own words', () => {
    const s = cafe()
    const agreed = lines(buildClientDoc(s)).filter((l) => l.status === 'agreed')
    expect(agreed.length).toBeGreaterThan(0)
    for (const l of agreed) expect(l.source ?? l.text).toBeTruthy()
    const confirmedTitles = s.review.items.filter((i) => i.label === 'confirmed' && i.source === 'client').map((i) => i.title)
    const unclearTitles = s.review.items.filter((i) => i.label !== 'confirmed').map((i) => i.title)
    for (const l of agreed.filter((x) => x.source?.startsWith('S'))) {
      expect(confirmedTitles.some((t) => l.text.includes(t) || t.includes(l.text))).toBe(true)
      expect(unclearTitles).not.toContain(l.text)
    }
  })

  it('never writes an unclear or missing point as agreed: the deadline stays To be confirmed', () => {
    const doc = buildClientDoc(cafe())
    const timeline = lines(doc).find((l) => l.text.startsWith('Timeline:'))!
    expect(timeline.status).toBe('open')
    expect(timeline.text).toContain('To be confirmed')
    const budget = lines(doc).find((l) => l.text.startsWith('Budget and payment:'))!
    expect(budget.status).toBe('open')
  })

  it('every quote it cites is in the client’s message', () => {
    const s = cafe()
    const text = s.review.sentences.map((x) => x.text).join(' ').toLowerCase()
    const quotes = citedQuotes(buildClientDoc(s))
    expect(quotes.length).toBeGreaterThan(0)
    for (const q of quotes) expect(text).toContain(q.toLowerCase())
  })

  it('lists open questions under Still to decide', () => {
    const s = cafe()
    const doc = buildClientDoc(s)
    const i = doc.blocks.findIndex((b) => b.type === 'heading' && b.text === '6. Still to decide')
    const list = doc.blocks[i + 1]
    expect(list.type).toBe('list')
    expect((list as { lines: DocLine[] }).lines.length).toBeGreaterThan(0)
  })

  it('a freelancer relabel shows as “Our suggestion”, never as Agreed', () => {
    let s: ReviewState = cafe()
    const unclear = s.review.items.find((i) => i.label === 'unclear')!
    s = reviewReducer(s, { type: 'set_label', itemId: unclear.id, label: 'confirmed' })
    const all = lines(buildClientDoc(s)).concat(lines(buildSrs(s)))
    const mine = all.filter((l) => l.source === 'Freelancer assumption')
    expect(mine.length).toBeGreaterThan(0)
    expect(mine.every((l) => l.status === 'assumption')).toBe(true)
  })

  it('an accepted client answer is agreed, with the answer and its date as the source', () => {
    let s: ReviewState = cafe()
    const q = s.review.questions.find((x) => x.blocks.includes('deadline'))!
    s = reviewReducer(s, { type: 'accept_answer', questionId: q.id, category: 'deadline', text: 'By 15 January', answeredAt: '2026-12-10T10:00:00Z' })
    const timeline = lines(buildClientDoc(s)).find((l) => l.text.startsWith('Timeline:'))!
    expect(timeline.status).toBe('agreed')
    expect(timeline.source).toContain('Client answer')
    expect(timeline.source).toContain('“By 15 January”') // the actual date, not just a title
  })

  it('a freelancer’s own edit of a section is shown as their suggestion', () => {
    const s = reviewReducer(cafe(), { type: 'edit_section', key: 'budget', value: '₹20,000' })
    const budget = lines(buildClientDoc(s)).find((l) => l.text.startsWith('Budget and payment:'))!
    expect(budget.status).toBe('assumption')
  })
})

describe('Developer SRS (FR-40)', () => {
  it('numbers the requirements FR-001… with priority, source, acceptance criteria and status', () => {
    const srs = buildSrs(fest())
    const [fr] = tables(srs)
    expect(fr.head).toEqual(['ID', 'Requirement', 'Priority', 'Source', 'Acceptance criteria', 'Status'])
    expect(fr.rows.length).toBeGreaterThan(0)
    fr.rows.forEach((r, n) => expect(r[0]).toBe(`FR-${String(n + 1).padStart(3, '0')}`))
    for (const r of fr.rows) {
      expect(r.every((c) => c.trim().length > 0)).toBe(true)
      expect(['Confirmed by client', 'Freelancer assumption', 'Needs clarification']).toContain(r[5])
    }
  })

  it('every requirement traces to a quote, a client answer or a freelancer assumption', () => {
    const s = fest()
    const text = s.review.sentences.map((x) => x.text).join(' ').toLowerCase()
    for (const t of tables(buildSrs(s)).slice(0, 2)) {
      for (const r of t.rows) {
        const src = r[3]
        const m = src.match(/: “([^”]+)”$/)
        if (src.startsWith('Client answer') || src === 'Freelancer assumption') continue
        expect(m).not.toBeNull()
        expect(text).toContain(m![1].toLowerCase())
      }
    }
  })

  it('an unclear point is “Needs clarification”, never “Confirmed by client”', () => {
    const s = cafe()
    const unclearQuotes = s.review.items.filter((i) => i.label === 'unclear' && i.quote).map((i) => i.quote!)
    const rows = tables(buildSrs(s)).slice(0, 2).flatMap((t) => t.rows)
    for (const r of rows) {
      if (unclearQuotes.some((q) => r[3].includes(`“${q}”`)) && r[5] !== 'Confirmed by client') {
        expect(r[5]).toBe('Needs clarification')
      }
    }
    expect(rows.filter((r) => r[5] === 'Needs clarification').length).toBeGreaterThan(0)
  })

  it('lists missing decisions as open issues and has a traceability table and the original message', () => {
    const s = cafe()
    const srs = buildSrs(s)
    const md = allText(srs)
    expect(md).toContain('## 6. Open issues')
    expect(md).toMatch(/Budget.*not stated by the client/)
    expect(md).toContain('## 7. Traceability')
    for (const sentence of s.review.sentences) expect(md).toContain(`${sentence.id}: ${sentence.text}`)
  })

  it('both documents come from the same records: the same agreed points', () => {
    const s = cafe()
    const clientAgreed = lines(buildClientDoc(s)).filter((l) => l.status === 'agreed' && l.source?.startsWith('S'))
    const srsRows = tables(buildSrs(s)).slice(0, 2).flatMap((t) => t.rows).filter((r) => r[5] === 'Confirmed by client')
    for (const r of srsRows) {
      if (/^(Features|Pages|Screens)/.test(r[1])) expect(clientAgreed.some((l) => r[3] === l.source)).toBe(true)
    }
  })
})

describe('Private notes and Markdown', () => {
  it('never includes a dismissed conflict’s private note or a conflict’s history', () => {
    const s = cafe()
    s.review.conflicts = [
      {
        id: 'k1', type: 'budget', status: 'dismissed', certainty: 'verified', found_by: 'code', item_ids: [],
        evidence: [{ quote: 'modern', sentence_id: 'S1' }, { quote: 'café', sentence_id: 'S1' }],
        explanation: 'Two budgets.', question: 'Which?', options: [], resolution: null, resolved_by: null, resolved_at: null,
        history: [{ at: '2026-12-10T10:00:00Z', action: 'dismissed', by: 'freelancer', note: 'SECRET NOTE' }],
      },
    ]
    for (const kind of ['client', 'srs'] as const) expect(allText(buildDoc(kind, s))).not.toContain('SECRET NOTE')
  })

  it('copies as clean Markdown with a title, meta lines, statuses and tables', () => {
    const md = docToMarkdown(buildSrs(cafe(), { preparedBy: 'Asha', version: 2, date: new Date('2026-12-11') }))
    expect(md.startsWith('# Software Requirements Specification: ')).toBe(true)
    expect(md).toContain('**Prepared by:** Asha')
    expect(md).toContain('**Version:** v2')
    expect(md).toContain('| ID | Requirement |')
    expect(md).not.toContain('undefined')
    expect(docToMarkdown(buildClientDoc(cafe()))).toContain('_(Agreed)_')
  })

  it('a pipe in the client’s words does not break a table row', () => {
    const s = cafe()
    const item = s.review.items.find((i) => i.category === 'features' && i.quote)
    if (item) item.title = 'a | b'
    const md = docToMarkdown(buildSrs(s))
    expect(md).not.toMatch(/\| a \| b/)
  })
})

describe('The freelancer’s own brief edits (FR-20)', () => {
  it('appear in both documents as theirs, never as agreed', () => {
    let s: ReviewState = cafe()
    s = reviewReducer(s, { type: 'edit_section', key: 'style', value: 'Pastel colours' })
    s = reviewReducer(s, { type: 'edit_section', key: 'features', value: 'Online menu' })
    const client = lines(buildClientDoc(s))
    const style = client.find((l) => l.text === 'Style: Pastel colours')!
    expect(style.status).toBe('assumption')
    expect(client.find((l) => l.text === 'Online menu')!.status).toBe('assumption')
    const srs = lines(buildSrs(s)).find((l) => l.text === 'Style: Pastel colours')!
    expect(srs.status).toBe('assumption')
  })
})

describe('Client overview', () => {
  it('is short and plain, built from counts; the freelancer’s own summary wins', () => {
    const s = fest()
    const first = buildClientDoc(s).blocks.find((b) => b.type === 'paragraph') as { text: string }
    expect(first.text).toMatch(/^This document describes the app project “.+”/)
    expect(first.text).toMatch(/question/)
    const edited = reviewReducer(s, { type: 'edit_summary', value: 'A fest app for 2,000 students.' })
    expect((buildClientDoc(edited).blocks.find((b) => b.type === 'paragraph') as { text: string }).text).toBe(
      'A fest app for 2,000 students.',
    )
  })
})
