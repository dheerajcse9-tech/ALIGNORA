// FR-37: turns the browser reader's lines and words (with their positions) into clean text the review can use.
// Pure code, no AI, unit-tested. The reader returns one line per printed line, so a chat bubble wrapped over three
// lines would become three broken "sentences", and the phone's own labels (times, ticks, "online", the status bar)
// would look like the client's words. This puts each message back on one line and leaves that screen furniture out.
// The client's words themselves are never changed; the user still checks and corrects the text before any review.

export interface OcrWord {
  text: string
  height: number // the word's box height in pixels
  confidence: number // 0–100
}

export interface OcrLine {
  words: OcrWord[]
  x0: number
  y0: number
  x1: number
  y1: number
}

/** A message time; on a photo the colon is often read as "°" or lost ("10°15", "1015"). */
const TIME = /^\d{1,2}[:.°'’]?\d{2}$/
/** am/pm, sometimes read together with the ticks ("amv"). */
const AM_PM = /^(?:am|pm|a\.m\.|p\.m\.)[✓✔vVwWoO]{0,3}[.,]?$/i
/** Read ticks after a message time ("✓✓" is read as "vv", "oo", "vo", "W"…). */
const TICKS = /^[✓✔vVwWoO0/\\]{1,3}$/
/** The phone's status bar: a clock with the battery or network ("9:41 4G 86%"). */
const STATUS_BAR = /^\S*\d{1,2}[:.]\d{2}\b.*(?:\b\d{1,3}\s?%|\b[345]G\b|\bLTE\b|\bVoLTE\b)/i
/** Chat-app labels that stand alone on their own line. */
const APP_LABEL =
  /^(?:online|today|yesterday|typing\.*|message\.*|type a message|send a message|write a message|last seen.*|(?:mon|tues|wednes|thurs|fri|satur|sun)day)$/i
const BULLET = /^[»«*•·▪●○◦►▶➤-]\s+/
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u

function median(values: number[]): number {
  if (!values.length) return 0
  const s = [...values].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

/**
 * Drops a message time printed small at the end of a line ("10:12 am ✓✓"), with its am/pm and ticks.
 * A time written in the message itself ("tomorrow at 10:30") is as big as the other words, so it stays.
 * Returns the words left and whether a time was dropped (in chat apps, the time marks the end of a bubble).
 */
function dropMessageTime(words: OcrWord[], wordHeight: number): { words: OcrWord[]; ended: boolean } {
  for (let i = words.length - 1; i >= Math.max(0, words.length - 3); i--) {
    const w = words[i]
    if (!TIME.test(w.text) || w.height >= wordHeight * 0.85) continue
    const rest = words.slice(i + 1)
    const tail = rest.every((r, n) => (n === 0 && AM_PM.test(r.text)) || TICKS.test(r.text))
    if (tail) return { words: words.slice(0, i), ended: true }
  }
  return { words, ended: false }
}

/**
 * Drops emojis read as letters ("🙏🙏" → "A, A,") and marks the reader itself doubts ("1;" at 0%) at the end of a
 * message: short marks after the sentence has ended that are taller than the words around them or below 40%
 * confidence. A short word in the sentence is as tall as the others and read with confidence, so it stays.
 */
function dropEmojis(words: OcrWord[], wordHeight: number): OcrWord[] {
  let end = words.length
  while (end > 1) {
    const w = words[end - 1]
    if (w.text.replace(/[^\p{L}\p{N}]/gu, '').length > 2) break
    if (w.height < wordHeight * 1.25 && w.confidence >= 40) break
    end--
  }
  // only when what is left still ends a sentence, so a real last word is never taken
  return end < words.length && /[.!?)]$/.test(words[end - 1].text) ? words.slice(0, end) : words
}

/** "|" standing alone is the reader's usual mistake for the word "I" ("| need a website"). */
function fixWord(text: string): string {
  return text === '|' ? 'I' : text
}

export function tidyLines(lines: OcrLine[]): string {
  const wordHeight = median(lines.flatMap((l) => l.words.filter((w) => w.text.length > 1).map((w) => w.height)))
  const lineHeight = median(lines.map((l) => l.y1 - l.y0))
  const out: { text: string; line: OcrLine; ended: boolean }[] = []
  for (const line of lines) {
    // reading noise: a symbol with no letter or digit that the reader itself is unsure of
    const kept = line.words.filter((w) => LETTER_OR_DIGIT.test(w.text) || w.confidence >= 50)
    const timed = dropMessageTime(kept, wordHeight)
    const words = dropEmojis(timed.words, wordHeight)
    const ended = timed.ended
    const text = words
      .map((w) => fixWord(w.text))
      .join(' ')
      .replace(BULLET, '')
      .trim()
    if (!text || !LETTER_OR_DIGIT.test(text)) {
      if (ended && out.length) out[out.length - 1].ended = true // a time on its own line still ends the bubble
      continue
    }
    if (STATUS_BAR.test(text) || APP_LABEL.test(text)) continue
    const prev = out[out.length - 1]
    const startsBullet = BULLET.test(line.words.map((w) => w.text).join(' '))
    const sameMessage =
      prev &&
      !prev.ended &&
      !startsBullet &&
      line.y0 - prev.line.y1 < lineHeight * 0.6 &&
      Math.abs(line.x0 - prev.line.x0) < lineHeight * 1.5
    if (sameMessage) {
      // a word broken with a hyphen at the end of a line ("e-" + "commerce") is joined without a space
      prev.text = /\p{L}-$/u.test(prev.text) ? prev.text + text : `${prev.text} ${text}`
      prev.line = line
      prev.ended = ended
    } else {
      out.push({ text, line, ended })
    }
  }
  return out.map((o) => o.text).join('\n')
}

/**
 * True when a money amount may have lost its "₹": the reader has no "₹" sign, so it either shows another
 * currency ("¥25,000", "%25,000") or drops it and gives that number almost no confidence. Code never adds the
 * sign back (that would be a guess); the card only asks the user to check the amounts.
 */
export function moneyDoubt(lines: OcrLine[]): boolean {
  return lines.some((l) =>
    l.words.some(
      (w) => /^[£€¥%$]\d/.test(w.text) || (/\d{1,3}(?:,\d{2,3})+|\d{4,}/.test(w.text) && w.confidence < 50),
    ),
  )
}
