// FR-44: the date reader. Code (no AI) turns a client-confirmed deadline it can read into a calendar date, and warns
// when that date has already passed or comes before, or too close to, a date the client gave for sending content.
// It never changes a label: a warning is advice to the freelancer, not a fact about the client's request.
// Narrow on purpose: "by 20 January", "January 20, 2027", "20/01/2027", "in 6 weeks", "within a month" are read;
// "before Diwali", "ASAP", "next season" are never turned into a date (they stay Unclear and become a question).
import type { Review } from '../types'

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const NUM: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  eight: 8,
  ten: 10,
  twelve: 12,
}

/** Working days between the content arriving and the deadline below which we warn ("too close"): two weeks. */
export const CLOSE_DAYS = 10

export interface ReadDate {
  date: Date
  kind: 'date' | 'relative' // relative = counted from today ("in 6 weeks")
  year: boolean // the client wrote the year
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

function valid(y: number, m: number, d: number): Date | null {
  const date = new Date(y, m, d)
  return date.getFullYear() === y && date.getMonth() === m && date.getDate() === d ? date : null
}

/** A date the client wrote, or null. Without a year, a day already gone this year means next year. */
export function readDate(text: string, today: Date): ReadDate | null {
  const t = text.toLowerCase()
  const rel = t.match(
    /\b(?:in|within|next)\s+(\d{1,3}|an?|one|two|three|four|five|six|eight|ten|twelve)\s+(day|week|month)s?\b/,
  )
  if (rel) {
    const n = /^\d+$/.test(rel[1]) ? Number(rel[1]) : NUM[rel[1]]
    const d = startOfDay(today)
    if (rel[2] === 'day') d.setDate(d.getDate() + n)
    else if (rel[2] === 'week') d.setDate(d.getDate() + 7 * n)
    else d.setMonth(d.getMonth() + n)
    return { date: d, kind: 'relative', year: false }
  }
  // 20/01/2027 or 20-01-2027: day first (India), and only with a four-digit year, so "1/2" is never guessed
  const num = t.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2})\b/)
  if (num) {
    const d = valid(Number(num[3]), Number(num[2]) - 1, Number(num[1]))
    return d ? { date: d, kind: 'date', year: true } : null
  }
  const m = `(${MONTHS.join('|')})[a-z]*\\.?`
  const yr = `(?:,?\\s+(20\\d{2}))?`
  const dayFirst = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${m}${yr}`))
  const monthFirst = dayFirst ? null : t.match(new RegExp(`\\b${m}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b${yr}`))
  const day = dayFirst ? Number(dayFirst[1]) : monthFirst ? Number(monthFirst[2]) : NaN
  const month = MONTHS.indexOf((dayFirst ? dayFirst[2] : monthFirst?.[1]) ?? '')
  const year = dayFirst?.[3] ?? monthFirst?.[3]
  if (!day || month < 0) return null
  if (year) {
    const d = valid(Number(year), month, day)
    return d ? { date: d, kind: 'date', year: true } : null
  }
  let d = valid(today.getFullYear(), month, day)
  if (d && d < startOfDay(today)) d = valid(today.getFullYear() + 1, month, day)
  return d ? { date: d, kind: 'date', year: false } : null
}

/** Monday–Friday days after `from`, up to and including `to` (0 when `to` is not later). */
export function workDaysBetween(from: Date, to: Date): number {
  let n = 0
  const d = startOfDay(from)
  const end = startOfDay(to)
  while (d < end && n < 2000) {
    d.setDate(d.getDate() + 1)
    if (d.getDay() !== 0 && d.getDay() !== 6) n++
  }
  return n
}

export const fullDate = (d: Date) =>
  d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

// The client handing something over: "I will send the photos by 5 January", "we'll share the content on 3 Jan",
// "photos bhej dunga 5 January tak". Same idea as the conflict rules' hand-over check (backend conflicts.py).
const HANDOVER =
  /\b(?:i|we)\s*(?:'ll|’ll|will|can|shall)?\s+(?:send|share|give|provide|hand over|email|upload|deliver)\b|\bbhej\s*(?:dunga|dungi|denge|doonga|doongi|dena)\b/i

export interface ContentDate {
  sentenceId: string
  date: Date
}

export interface DateCheck {
  itemId: string
  words: string // the client's words the date was read from
  date: Date
  relative: boolean
  warnings: string[]
}

/** The confirmed deadline's date and its warnings, or null when there is none code can read. */
export function checkDeadline(review: Review, today: Date = new Date()): DateCheck | null {
  const item = review.items.find(
    (i) => i.category === 'deadline' && i.label === 'confirmed' && i.source === 'client' && !i.decision,
  )
  const words = item?.answer?.text ?? item?.quote ?? null
  if (!item || !words) return null
  const read = readDate(words, today)
  if (!read) return null
  const warnings: string[] = []
  const when = fullDate(read.date)
  if (read.date < startOfDay(today))
    warnings.push(`This date (${when}) has already passed. Ask the client for a new one.`)
  else {
    for (const c of contentDates(review, today, item.sentence_ids)) {
      const sent = `${fullDate(c.date)}, ${c.sentenceId}`
      if (c.date >= read.date)
        warnings.push(
          `The client sends content on or after the deadline (content ${sent}; deadline ${when}). Agree a new date for one of them.`,
        )
      else {
        const gap = workDaysBetween(c.date, read.date)
        if (gap < CLOSE_DAYS)
          warnings.push(
            `Only ${gap} working day${gap === 1 ? '' : 's'} between the content the client sends (${sent}) and the deadline (${when}). Check the work fits.`,
          )
      }
    }
  }
  return { itemId: item.id, words, date: read.date, relative: read.kind === 'relative', warnings }
}

/** Dates on which the client said they will hand something over, from the client's own sentences. */
export function contentDates(review: Review, today: Date, skip: string[] = []): ContentDate[] {
  const out: ContentDate[] = []
  for (const s of review.sentences) {
    if (skip.includes(s.id) || !HANDOVER.test(s.text)) continue
    const read = readDate(s.text, today)
    if (read) out.push({ sentenceId: s.id, date: read.date })
  }
  return out
}
