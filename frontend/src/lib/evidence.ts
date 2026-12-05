// Evidence Lock (FR-12): find where a quote sits inside a sentence, so we can highlight it.
// Matching ignores case and extra spaces, like the backend referee does.
import type { Item, Label } from '../types'

export interface Range {
  start: number
  end: number
}

/** Returns the [start, end) position of `quote` in `sentence`, or null if it is not there. */
export function findQuoteRange(sentence: string, quote: string): Range | null {
  const needle = quote.trim().replace(/\s+/g, ' ').toLowerCase()
  if (!needle) return null

  // Build a "squashed" copy of the sentence (runs of spaces → one space, lower case)
  // and remember, for each squashed character, where it came from in the original.
  let squashed = ''
  const origin: number[] = []
  for (let i = 0; i < sentence.length; i++) {
    const ch = sentence[i]
    if (/\s/.test(ch)) {
      if (squashed.endsWith(' ') || squashed.length === 0) continue
      squashed += ' '
    } else {
      squashed += ch.toLowerCase()
    }
    origin.push(i)
  }

  const at = squashed.indexOf(needle)
  if (at === -1) return null
  return { start: origin[at], end: origin[at + needle.length - 1] + 1 }
}

export interface Segment {
  text: string
  label: Label | null // null = plain text
  itemIds: string[]
}

/**
 * Split a sentence into plain and highlighted segments, one per quoted item.
 * If two quotes overlap, the later one is skipped (rare, and keeps the code simple).
 */
export function segmentSentence(sentenceId: string, text: string, items: Item[]): Segment[] {
  const marks: { range: Range; label: Label; id: string }[] = []
  for (const item of items) {
    if (!item.quote || !item.sentence_ids.includes(sentenceId) || item.label === 'missing') continue
    const range = findQuoteRange(text, item.quote)
    if (!range) continue
    const existing = marks.find((m) => m.range.start === range.start && m.range.end === range.end)
    if (existing) {
      // Same words quoted by two items: keep one highlight, remember both items.
      existing.id += ' ' + item.id
      continue
    }
    if (marks.some((m) => range.start < m.range.end && m.range.start < range.end)) continue
    marks.push({ range, label: item.label, id: item.id })
  }
  marks.sort((a, b) => a.range.start - b.range.start)

  const segments: Segment[] = []
  let pos = 0
  for (const m of marks) {
    if (m.range.start > pos) segments.push({ text: text.slice(pos, m.range.start), label: null, itemIds: [] })
    segments.push({ text: text.slice(m.range.start, m.range.end), label: m.label, itemIds: m.id.split(' ') })
    pos = m.range.end
  }
  if (pos < text.length) segments.push({ text: text.slice(pos), label: null, itemIds: [] })
  return segments
}
