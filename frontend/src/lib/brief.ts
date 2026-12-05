// The brief is a VIEW of the items (deck slide 30), so it always matches the review.
// Rule (FR-8): only confirmed client words fill a section; everything else reads "To be confirmed".
import type { Item, ReviewState, SectionKey, Source } from '../types'
import { SECTIONS } from './categories'

export const TBC = 'To be confirmed'

export interface BriefSection {
  key: SectionKey
  title: string
  value: string // text shown in the brief
  status: 'confirmed' | 'assumption' | 'open' // open = "To be confirmed"
  evidence: Evidence[] // the client's words behind the value
}

/** A quote from the request, or (FR-17) an answer the client gave in the question form. */
export interface Evidence {
  quote: string
  sentenceIds: string[]
  answeredAt?: string
}

const evidenceOf = (i: Item): Evidence =>
  i.answer
    ? { quote: i.answer.text, sentenceIds: [], answeredAt: i.answer.answered_at }
    : { quote: i.quote ?? '', sentenceIds: i.sentence_ids }

/** "6 Dec" */
export const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

export interface BriefView {
  projectName: string
  projectNameSource: Source
  summary: string
  summarySource: Source
  sections: BriefSection[]
}

function sectionFromItems(items: Item[]): Omit<BriefSection, 'key' | 'title'> {
  const confirmed = items.filter((i) => i.label === 'confirmed')
  const clientConfirmed = confirmed.filter((i) => i.source === 'client')
  const assumed = items.filter((i) => i.source === 'freelancer' && i.label !== 'missing')
  const unclear = items.filter((i) => i.label === 'unclear' && i.source === 'client')

  if (clientConfirmed.length > 0 && assumed.length === 0) {
    return {
      value: clientConfirmed.map((i) => i.title).join('; '),
      status: 'confirmed',
      evidence: clientConfirmed.map(evidenceOf),
    }
  }
  if (assumed.length > 0) {
    // Show the user's own decisions (e.g. a Meaning Picker choice), clearly marked as theirs.
    const parts = [...clientConfirmed, ...assumed].map((i) =>
      i.selected_options.length > 0 ? i.selected_options.join(', ') : i.title,
    )
    return {
      value: parts.join('; '),
      status: 'assumption',
      evidence: clientConfirmed.map(evidenceOf),
    }
  }
  if (unclear.length > 0) {
    const said = unclear.map((i) => `“${i.quote}”`).join(', ')
    return {
      value: `${TBC} (client said ${said})`,
      status: 'open',
      evidence: unclear.map((i) => ({ quote: i.quote ?? '', sentenceIds: i.sentence_ids })),
    }
  }
  return { value: TBC, status: 'open', evidence: [] }
}

export function buildBrief(state: ReviewState): BriefView {
  const { review, edits } = state
  const sections = SECTIONS.map(({ key, title, categories }) => {
    const override = edits.sections[key]
    if (override !== undefined) {
      return { key, title, value: override, status: 'assumption' as const, evidence: [] }
    }
    const items = review.items.filter((i) => categories.includes(i.category))
    return { key, title, ...sectionFromItems(items) }
  })
  return {
    projectName: edits.projectName ?? review.project_name,
    projectNameSource: edits.projectName === null ? 'client' : 'freelancer',
    summary: edits.summary ?? review.summary,
    summarySource: edits.summary === null ? 'client' : 'freelancer',
    sections,
  }
}
