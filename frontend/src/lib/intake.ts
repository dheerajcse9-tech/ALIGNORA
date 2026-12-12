// FR-37 Smart Intake: the rules for adding screenshots and photos, kept as plain functions so they can be tested.
// The images themselves stay in the page's memory only: never saved in the browser's storage or on the server.
import type { Sentence } from '../types'
import { MAX_CHARS } from './api'

export const MAX_IMAGES = 5
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
/** Below this confidence (0–100) the browser reader's text is probably wrong in places. */
export const LOW_CONFIDENCE = 60

/** One piece of the request: the typed message (label null) or the checked text of one image. */
export interface RequestPart {
  label: string | null
  text: string
}

export interface IntakeImage {
  id: string
  name: string
  url: string // an object URL for the thumbnail; revoked when the image is removed
  status: 'reading' | 'done' | 'failed'
  progress: number // 0..1 while reading
  text: string // what the user will send: the reader's text, then the user's corrections
  confidence: number | null // the browser reader's own score; null for the AI or a failed read
  readBy: 'browser' | 'ai' | null
  note: string | null // a clear message about this image (blank, hard to read, failed)
}

/** Why a file can't be added, or null when it can. `count` = images already added. */
export function checkImage(file: { name: string; size: number; type: string }, count: number): string | null {
  if (count >= MAX_IMAGES) return `You can add up to ${MAX_IMAGES} images. Remove one to add “${file.name}”.`
  if (!IMAGE_TYPES.includes(file.type)) return `“${file.name}” is not a PNG, JPEG or WebP image.`
  if (file.size > MAX_IMAGE_BYTES) return `“${file.name}” is larger than 5 MB. Please use a smaller screenshot.`
  if (file.size === 0) return `“${file.name}” is empty.`
  return null
}

/** Tidies the reader's text: no trailing spaces, at most one empty line in a row. Words are never changed. */
export function cleanRead(text: string): string {
  return text
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** The message shown under an image once it has been read. */
export function readNote(
  text: string,
  confidence: number | null,
  readBy: IntakeImage['readBy'],
  moneyDoubt = false,
): string | null {
  if (!text.trim())
    return readBy === 'ai'
      ? 'The AI found no text in this image. Type what it says, or remove it.'
      : 'No text found. It may be blurry, too small or a photo without words. Try “Read again with AI”, type the text, or remove it.'
  if (readBy === 'browser' && confidence !== null && confidence < LOW_CONFIDENCE)
    return 'Hard to read: some words may be wrong. Check the text below, or try “Read again with AI”.'
  // The reader on the device has no “₹” sign: it shows another currency or drops it. Never replaced by code: a guess.
  if (readBy === 'browser' && (moneyDoubt || /[£€¥]/.test(text)))
    return 'Check the money amounts: the reader on your device can’t see “₹”, so it may be missing or shown as another sign.'
  return null
}

/**
 * The request as parts, in order: the typed message first (if any), then each image that has text.
 * An image keeps its card number ("Image 2") even when an earlier image is empty, so labels match the cards.
 */
export function buildParts(typed: string, images: Pick<IntakeImage, 'text'>[]): RequestPart[] {
  const parts: RequestPart[] = []
  if (typed.trim()) parts.push({ label: null, text: typed })
  images.forEach((img, n) => {
    if (img.text.trim()) parts.push({ label: `Image ${n + 1}`, text: img.text })
  })
  return parts
}

/** All parts as one text, the way the server joins them (used for the length limit and older code paths). */
export function joinParts(parts: RequestPart[]): string {
  return parts.map((p) => p.text).join('\n\n')
}

/** Why the request can't be sent yet, or null. */
export function checkIntake(typed: string, images: IntakeImage[]): string | null {
  if (images.some((i) => i.status === 'reading')) return 'Wait a moment: the images are still being read.'
  const parts = buildParts(typed, images)
  if (!parts.length)
    return images.length
      ? 'No text to review yet. Type what the images say, or paste the client’s message.'
      : 'Paste a client request first, or try one of the samples.'
  const length = joinParts(parts).length
  if (length > MAX_CHARS)
    return `That is ${length.toLocaleString()} characters with the images. The limit is ${MAX_CHARS.toLocaleString()}: remove an image or shorten the text.`
  return null
}

/** Groups of neighbouring sentences from the same source, for headings like “Image 2 · S4–S6”. */
export function sourceGroups(sentences: Sentence[]): { origin: string | null; ids: string[]; label: string }[] {
  const groups: { origin: string | null; ids: string[]; label: string }[] = []
  for (const s of sentences) {
    const origin = s.origin ?? null
    const last = groups[groups.length - 1]
    if (last && last.origin === origin) last.ids.push(s.id)
    else groups.push({ origin, ids: [s.id], label: '' })
  }
  for (const g of groups) {
    const range = g.ids.length > 1 ? `${g.ids[0]}–${g.ids[g.ids.length - 1]}` : g.ids[0]
    g.label = `${g.origin ?? 'Typed message'} · ${range}`
  }
  return groups
}

/** “Image 2 · S4” for a sentence read from an image, “S4” for a typed one. */
export function sentenceLabel(sentences: Sentence[], id: string): string {
  const origin = sentences.find((s) => s.id === id)?.origin
  return origin ? `${origin} · ${id}` : id
}

/** The file as base64 (no "data:" prefix), for “Read again with AI”. */
export function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}
