// FR-10: copy the brief and the questions as clean Markdown.
// Kept plain so it stays readable when pasted into Notes, email or WhatsApp.
import type { ReviewState } from '../types'
import { buildBrief, shortDate } from './brief'
import { computeReadiness } from './readiness'
import { categoryLabel } from './categories'
import { splitForReview } from './questions'
import { say, type ChatLanguage } from './chat'

export function briefToMarkdown(state: ReviewState): string {
  const brief = buildBrief(state)
  const { review } = state
  const readiness = computeReadiness(review.items)
  const lines: string[] = []

  lines.push(`# Project brief: ${brief.projectName}`, '')
  if (brief.summary) lines.push(brief.summary, '')
  lines.push(
    `Readiness: ${readiness.settled} of ${readiness.total} key decisions confirmed by the client (${readiness.percent}%).`,
    '',
  )

  for (const s of brief.sections) {
    lines.push(`## ${s.title}`)
    let value = s.value
    if (s.status === 'assumption') value += ' _(freelancer assumption, not yet confirmed by the client)_'
    lines.push(value)
    for (const e of s.status === 'confirmed' ? s.evidence : []) {
      lines.push(e.answeredAt ? `> Client answer, ${shortDate(e.answeredAt)}: “${e.quote}”` : `> “${e.quote}” (${e.sentenceIds.join(', ')})`)
    }
    lines.push('')
  }

  if (review.deliverables.length > 0) {
    lines.push('## Deliverables checklist')
    for (const d of review.deliverables) lines.push(`- [${d.done ? 'x' : ' '}] ${d.text}`)
    lines.push('')
  }

  const open = review.items.filter((i) => i.label !== 'confirmed')
  const gaps = open.filter((i) => !i.decision)
  if (gaps.length > 0) {
    lines.push('## Still to confirm')
    for (const i of gaps) {
      const label = categoryLabel(i.category, review.project_type)
      lines.push(`- ${label}: ${i.label === 'unclear' ? `unclear (“${i.quote}”)` : 'not mentioned'}`)
    }
    lines.push('')
  }
  // FR-28: decisions the requested features still need. Inferred by ALIGNORA, so they say why.
  const followUps = open.filter((i) => i.decision)
  if (followUps.length > 0) {
    lines.push('## Open decisions for what the client asked')
    for (const i of followUps) lines.push(`- ${i.title}${i.because ? ` (because the client wrote “${i.because.quote}”)` : ''}`)
    lines.push('')
  }

  // M1c: statements that can't both be true, and who settled them
  const conflicts = review.conflicts ?? []
  if (conflicts.length > 0) {
    lines.push('## Conflicting statements')
    for (const c of conflicts) {
      const pair = c.evidence.map((e) => `“${e.quote}” (${e.sentence_id})`).join(' vs ')
      const state =
        c.status === 'open'
          ? 'not settled yet: ask the client'
          : c.status === 'dismissed'
            ? 'marked as not a conflict'
            : c.resolved_by === 'client'
              ? `settled by the client: ${c.resolution}`
              : `freelancer decision, not confirmed by the client: ${c.resolution}`
      lines.push(`- ${pair}: ${state}`)
    }
    lines.push('')
  }

  // FR-37: design examples the client shared. The AI's description, marked as such: never the client's words.
  const examples = review.references ?? []
  if (examples.length > 0) {
    lines.push('## Examples the client shared')
    for (const r of examples) {
      lines.push(`- ${r.label}: ${r.what || 'a design example'} (ALIGNORA’s description of the picture, not the client’s words)`)
      if (r.sections.length) lines.push(`  - Sections: ${r.sections.join('; ')}`)
      if (r.style.length) lines.push(`  - Look: ${r.style.join('; ')}`)
      if (r.elements.length) lines.push(`  - Things a visitor can use: ${r.elements.join('; ')}`)
    }
    lines.push('- Which parts the client wants is not settled yet: see the questions.', '')
  }

  lines.push('## Original request')
  for (const s of review.sentences) lines.push(`> ${s.id}: ${s.text}`)
  lines.push('', '_Prepared with ALIGNORA: every confirmed point quotes the client’s own words._')
  return lines.join('\n')
}

/**
 * FR-18: the same questions in the client's language. `translated` comes from the server (AI, checked by code);
 * a question it could not translate is copied in English. The fixed lines come from the chat's own word list.
 */
export function questionsToMarkdownIn(
  state: ReviewState,
  language: ChatLanguage,
  translated: { id: string; text: string; options: string[] }[],
): string {
  const name = state.edits.projectName ?? state.review.project_name
  const by = new Map(translated.map((t) => [t.id, t]))
  const lines = [say('copyIntro', language, { project: name }), '']
  splitForReview(state.review).shortlist.forEach((q, n) => {
    const t = by.get(q.id)
    lines.push(`${n + 1}. ${t?.text ?? q.text}`)
    const options = t && t.options.length === q.options.length ? t.options : q.options
    if (options.length > 0) lines.push(`   ${say('copyOptions', language)} ${options.join(' / ')}`)
  })
  lines.push('', say('copyThanks', language))
  return lines.join('\n')
}

export function questionsToMarkdown(state: ReviewState): string {
  const { review } = state
  const name = state.edits.projectName ?? review.project_name
  const lines = [`Hi! A few quick questions about the ${name}, so I can quote and plan it correctly:`, '']
  const questions = splitForReview(review).shortlist // FR-29: the shortlist; M2: answered questions aren't sent again
  questions.forEach((q, n) => {
    lines.push(`${n + 1}. ${q.text}`)
    if (q.options.length > 0) lines.push(`   Options: ${q.options.join(' / ')}`)
  })
  lines.push('', 'Thanks! Short answers are perfect.')
  return lines.join('\n')
}
