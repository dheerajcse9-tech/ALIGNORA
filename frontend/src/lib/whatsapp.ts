// FR-18: reading a chat exported from WhatsApp (“Export chat → Without media”), in the browser only.
// The file is never uploaded or stored, and sender names never leave the page: only the chosen sender's
// messages become part of the request, one message per line.
//
// WhatsApp writes one line per message, in two main formats:
//   Android: 12/12/26, 10:30 am - Priya: Need a website
//   iPhone:  [12/12/26, 10:30:15 AM] Priya: Need a website
// A message that runs over several lines continues on the next lines without a date. Lines with a date but no
// "name: " are WhatsApp's own notices ("Messages and calls are end-to-end encrypted…").

export interface ChatMessage {
  day: string // YYYY-MM-DD, or '' when the date can't be read
  sender: string
  text: string
}

export interface ChatSender {
  name: string
  count: number // messages kept (WhatsApp's notices and media placeholders not counted)
  chars: number
}

export interface ParsedChat {
  messages: ChatMessage[]
  senders: ChatSender[]
}

export const MAX_CHAT_BYTES = 5 * 1024 * 1024

// Invisible marks WhatsApp puts in exports (left-to-right mark, narrow no-break space before am/pm, …).
const INVISIBLE = /[‎‏‪-‮⁦-⁩﻿]/g

const ANDROID = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4}),?\s+(\d{1,2}[:.]\d{2}(?:[:.]\d{2})?)(?:\s*[ap]\.?\s?m\.?)?\s+[-–]\s+(.*)$/i
const IPHONE = /^\[(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4}),?\s+(\d{1,2}[:.]\d{2}(?:[:.]\d{2})?)(?:\s*[ap]\.?\s?m\.?)?\]\s+(.*)$/i

// A message that is only a placeholder or a notice: never the client's words.
const PLACEHOLDER = new RegExp(
  [
    '^<media omitted>$',
    '^<attached: .*>$',
    '^(image|video|audio|sticker|gif|document|contact card) omitted$',
    '^.*\\.(jpg|jpeg|png|webp|pdf|opus|mp4|mp3|vcf|docx?) \\(file attached\\)$',
    '^this message was deleted\\.?$',
    '^you deleted this message\\.?$',
    '^missed (voice|video) call',
    '^(voice|video) call,',
    '^null$',
    '^waiting for this message',
    '^messages and calls are end-to-end encrypted',
    '^location: https?://',
    '^live location shared$',
    '^poll:$',
  ].join('|'),
  'i',
)

/** Tidies a message: invisible marks out, WhatsApp's “<This message was edited>” note out. Words never change. */
function tidy(text: string): string {
  return text
    .replace(INVISIBLE, '')
    .replace(/\s*<this message was edited>\s*$/i, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

/**
 * Reads the export. Day and month order is worked out from the file itself: a first number above 12 means
 * day first, a second number above 12 means month first; otherwise day first (as in India).
 */
export function parseChat(raw: string): ParsedChat {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n')
  const heads: { a: number; b: number; y: number; rest: string }[] = []
  type Draft = { head: number; lines: string[] }
  const drafts: Draft[] = []
  for (const line of lines) {
    const clean = line.replace(INVISIBLE, '').replace(/ | /g, ' ')
    const m = clean.match(IPHONE) ?? clean.match(ANDROID)
    if (m) {
      const year = Number(m[3])
      heads.push({ a: Number(m[1]), b: Number(m[2]), y: year < 100 ? 2000 + year : year, rest: m[5] })
      drafts.push({ head: heads.length - 1, lines: [] })
    } else if (drafts.length) {
      drafts[drafts.length - 1].lines.push(line)
    }
  }
  const monthFirst = !heads.some((h) => h.a > 12) && heads.some((h) => h.b > 12)
  const messages: ChatMessage[] = []
  for (const d of drafts) {
    const h = heads[d.head]
    const colon = h.rest.indexOf(': ')
    if (colon < 1) continue // a WhatsApp notice: no sender
    const sender = tidy(h.rest.slice(0, colon))
    const text = tidy([h.rest.slice(colon + 2), ...d.lines].join('\n'))
    if (!sender || !text || PLACEHOLDER.test(text)) continue
    const [day, month] = monthFirst ? [h.b, h.a] : [h.a, h.b]
    const ok = day >= 1 && day <= 31 && month >= 1 && month <= 12
    messages.push({ day: ok ? `${h.y}-${pad(month)}-${pad(day)}` : '', sender, text })
  }
  const by = new Map<string, ChatSender>()
  for (const m of messages) {
    const s = by.get(m.sender) ?? { name: m.sender, count: 0, chars: 0 }
    s.count += 1
    s.chars += m.text.length
    by.set(m.sender, s)
  }
  return { messages, senders: [...by.values()].sort((x, y) => y.chars - x.chars) }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** The days on which this sender wrote, oldest first. */
export function senderDays(messages: ChatMessage[], sender: string): string[] {
  return [...new Set(messages.filter((m) => m.sender === sender).map((m) => m.day))].sort()
}

/** The sender's messages from `from` onwards (a YYYY-MM-DD day, or '' for all), one message per line. */
export function senderText(messages: ChatMessage[], sender: string, from = ''): string {
  return messages
    .filter((m) => m.sender === sender && (!from || m.day >= from))
    .map((m) => m.text)
    .join('\n')
}

/** The earliest day such that the sender's messages from that day on fit in `max` characters (newest days kept). */
export function fitFrom(messages: ChatMessage[], sender: string, max: number): string {
  const days = senderDays(messages, sender)
  let from = days[days.length - 1] ?? ''
  for (let i = days.length - 1; i >= 0; i--) {
    if (senderText(messages, sender, days[i]).length > max) break
    from = days[i]
  }
  return from
}

/** “12 Dec 2026” for a YYYY-MM-DD day. */
export function dayLabel(day: string): string {
  if (!day) return 'Unknown date'
  const [y, m, d] = day.split('-').map(Number)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${d} ${months[m - 1]} ${y}`
}

// --- .zip files (iPhone exports a .zip even “without media”) -------------------------------------------------
// A tiny reader for the zip format: find the central directory, pick the chat's .txt entry, and inflate it with
// the browser's own DecompressionStream. No library needed.

export async function chatFromFile(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return unzipChat(bytes)
  return new TextDecoder('utf-8').decode(bytes)
}

export async function unzipChat(bytes: Uint8Array): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  // End of central directory: signature 0x06054b50, searched from the end (a comment may follow it).
  let eocd = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('This .zip file looks broken.')
  const entries = view.getUint16(eocd + 10, true)
  let p = view.getUint32(eocd + 16, true)
  const found: { name: string; method: number; size: number; offset: number }[] = []
  for (let n = 0; n < entries; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) throw new Error('This .zip file looks broken.')
    const method = view.getUint16(p + 10, true)
    const size = view.getUint32(p + 20, true)
    const nameLen = view.getUint16(p + 28, true)
    const extra = view.getUint16(p + 30, true)
    const comment = view.getUint16(p + 32, true)
    const offset = view.getUint32(p + 42, true)
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen))
    found.push({ name, method, size, offset })
    p += 46 + nameLen + extra + comment
  }
  const txt = found
    .filter((e) => /\.txt$/i.test(e.name) && !e.name.startsWith('__MACOSX'))
    .sort((a, b) => Number(/chat/i.test(b.name)) - Number(/chat/i.test(a.name)))[0]
  if (!txt) throw new Error('No chat text file (.txt) inside this .zip.')
  const local = txt.offset
  const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
  const data = bytes.subarray(start, start + txt.size)
  if (txt.method === 0) return new TextDecoder('utf-8').decode(data)
  if (txt.method !== 8) throw new Error('This .zip file uses a packing method the browser can’t open.')
  const stream = new Blob([new Uint8Array(data)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new TextDecoder('utf-8').decode(await new Response(stream).arrayBuffer())
}
