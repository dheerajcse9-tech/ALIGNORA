// FR-37 Smart Intake: the rules for adding screenshots and photos, kept as plain functions so they can be tested.
// The images themselves stay in the page's memory only: never saved in the browser's storage or on the server.
import type { DesignInfo, DesignRef, Sentence } from '../types'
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

/** FR-18: the source label of an imported WhatsApp chat (the server accepts exactly this). */
export const CHAT_LABEL = 'WhatsApp chat'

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
  // What the image is: the client's words ('message'), or a website / app / design shown as an example ('design').
  // Only the AI can tell a design example apart and describe it; the browser reader always gives 'message'.
  kind: 'message' | 'design'
  design: DesignInfo | null // the AI's description of a design example: ALIGNORA's words, never the client's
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
      : 'No text found. It may be blurry, too small or a photo without words. Try “Understand with AI”, type the text, or remove it.'
  if (readBy === 'browser' && confidence !== null && confidence < LOW_CONFIDENCE)
    return 'Hard to read: some words may be wrong. Check the text below, or try “Understand with AI”.'
  // The reader on the device has no “₹” sign: it shows another currency or drops it. Never replaced by code: a guess.
  if (readBy === 'browser' && (moneyDoubt || /[£€¥]/.test(text)))
    return 'Check the money amounts: the reader on your device can’t see “₹”, so it may be missing or shown as another sign.'
  return null
}

/**
 * The request as parts, in order: the typed message first (if any), then the client's messages from an imported
 * WhatsApp chat (FR-18), then each image that has text.
 * An image keeps its card number ("Image 2") even when an earlier image is empty, so labels match the cards.
 */
export function buildParts(typed: string, images: Pick<IntakeImage, 'text' | 'kind'>[], chat = ''): RequestPart[] {
  const parts: RequestPart[] = []
  if (typed.trim()) parts.push({ label: null, text: typed })
  if (chat.trim()) parts.push({ label: CHAT_LABEL, text: chat })
  images.forEach((img, n) => {
    // A design example's words are the example's (“SUMMER SALE”), not the client's: never part of the message.
    if (img.kind !== 'design' && img.text.trim()) parts.push({ label: `Image ${n + 1}`, text: img.text })
  })
  return parts
}

/** The design examples the client shared, with their card numbers, as the AI described them. */
export function buildReferences(images: Pick<IntakeImage, 'kind' | 'design'>[]): DesignRef[] {
  const refs: DesignRef[] = []
  images.forEach((img, n) => {
    if (img.kind === 'design' && img.design) refs.push({ ...img.design, label: `Image ${n + 1}` })
  })
  return refs
}

/**
 * True when the text read on the device looks like a website or app screen, not a message: mostly Capitalised
 * labels, menu words and prices (“New In Women Men Sale Cart (2) 1,499”), and none of the words people write in a
 * message (“I need”, “my”, “pls”). Then the card suggests “Understand with AI”. Only a hint: the AI decides.
 */
export function looksLikeDesign(text: string): boolean {
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’.,%₹()-]*/gu) ?? []
  if (words.length < 12) return false
  const labels = words.filter((w) => /^[\p{Lu}\p{N}(₹]/u.test(w)).length / words.length
  const personal = (text.match(/\b(i|i'm|i’m|we|my|me|need|want|please|pls|chahiye|hai|kya|can you)\b/gi) ?? []).length
  return labels >= 0.45 && personal < 2
}

export const DESIGN_HINT =
  'This looks like a screenshot of a website or app. If the client shared it as an example (“make it like this”), use “Understand with AI” so the review knows what it shows.'

/** All parts as one text, the way the server joins them (used for the length limit and older code paths). */
export function joinParts(parts: RequestPart[]): string {
  return parts.map((p) => p.text).join('\n\n')
}

/** Why the request can't be sent yet, or null. */
export function checkIntake(typed: string, images: IntakeImage[], chat = ''): string | null {
  if (images.some((i) => i.status === 'reading')) return 'Wait a moment: the images are still being read.'
  const parts = buildParts(typed, images, chat)
  if (!parts.length && images.some((i) => i.kind === 'design'))
    return 'Add what the client wrote about the example, even just “make it like this”. The example alone is not the client’s words.'
  if (!parts.length)
    return images.length
      ? 'No text to review yet. Type what the images say, or paste the client’s message.'
      : 'Paste a client request first, or try one of the samples.'
  const length = joinParts(parts).length
  if (length > MAX_CHARS)
    return chat.trim()
      ? `That is ${length.toLocaleString()} characters with the chat. The limit is ${MAX_CHARS.toLocaleString()}: pick a later day in the chat or shorten the text.`
      : `That is ${length.toLocaleString()} characters with the images. The limit is ${MAX_CHARS.toLocaleString()}: remove an image or shorten the text.`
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

/** The AI refuses large images (it answers “rate limit”, checked 12 Dec): send at most 1600 px on the long side. */
export const AI_MAX_SIDE = 1600

/** The size an image is sent to the AI at: never bigger than it is, longest side at most AI_MAX_SIDE. */
export function aiSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, AI_MAX_SIDE / Math.max(width, height, 1))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/**
 * A smaller copy for “Understand with AI”: a JPEG with the longest side at most 1600 px (a 440 KB screenshot
 * becomes about 70 KB; text stays sharp). The user's file is never changed; if anything fails, the file is sent.
 */
export async function shrinkForAi(file: Blob): Promise<Blob> {
  try {
    if (typeof OffscreenCanvas === 'undefined') return file
    const bitmap = await createImageBitmap(file)
    const { width, height } = aiSize(bitmap.width, bitmap.height)
    const canvas = new OffscreenCanvas(width, height)
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.fillStyle = '#fff' // JPEG has no see-through parts
    ctx.fillRect(0, 0, width, height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()
    const small = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 })
    return small.size < file.size ? small : file
  } catch {
    return file
  }
}

/** The file as base64 (no "data:" prefix), for “Understand with AI”. */
export function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}
