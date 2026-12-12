// One place for every backend call. The UI never calls fetch() directly.
import type { DesignInfo, DesignRef, ProjectType, ReadingAid, Review, Step } from '../types'
import { mockReview } from './mockReview'

export const MAX_CHARS = 15000 // FR-1

// VITE_API_URL:  not set → offline demo data · "/" → same address as the page (production, via the Vercel
// rewrite, and local dev, via the Vite proxy) · a full URL → that server.
const RAW_URL = (import.meta.env.VITE_API_URL as string | undefined)?.trim()
const API_URL = RAW_URL ? RAW_URL.replace(/\/$/, '') : ''

/** True when the real backend is connected; false = offline demo data (no accounts in demo mode). */
export const LIVE = Boolean(RAW_URL)

/** A full address on our API, for links the browser opens itself (e.g. "Continue with Google"). */
export function apiUrl(path: string): string {
  return `${API_URL}${path}`
}

/** Wake the server as soon as the page opens (free hosting sleeps when idle). Errors are ignored. */
export function warmUp(): void {
  if (LIVE) fetch(`${API_URL}/api/health`).catch(() => {})
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status = 0) {
    super(message)
    this.status = status
  }
}

/** Every JSON call to our own API: sends the login cookie, and turns errors into readable messages. */
export async function apiCall<T>(path: string, init: RequestInit = {}, timeoutMs = 20_000): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      credentials: 'include',
      headers: init.body ? { 'Content-Type': 'application/json', ...init.headers } : init.headers,
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch {
    throw new ApiError('Could not reach the server. It may be waking up: please try again in a few seconds.')
  }
  if (!res.ok) {
    const detail = await res.json().catch(() => null)
    const message = typeof detail?.detail === 'string' ? detail.detail : 'Something went wrong. Please try again in a moment.'
    throw new ApiError(message, res.status)
  }
  return (res.status === 204 ? undefined : await res.json()) as T
}

export function validateRequest(text: string): string | null {
  if (!text.trim()) return 'Paste a client request first, or try one of the samples.'
  if (text.length > MAX_CHARS)
    return `That is ${text.length.toLocaleString()} characters. The limit is ${MAX_CHARS.toLocaleString()}: paste the most important part of the thread.`
  return null
}

/**
 * FR-37 "Understand with AI": sends ONE image to the server, which asks a model that can see images to copy
 * its text. Only on the user's request (the AI then sees the whole image); the server never stores it.
 */
/** FR-37: what the AI made of one image: a message's words, or a description of a design example. */
export interface AiRead {
  text: string
  kind: 'message' | 'design'
  design: DesignInfo | null
}

export async function readImageWithAi(image: string, name: string): Promise<AiRead> {
  if (!LIVE) throw new ApiError('Understanding images needs the server, which is not connected in this preview.')
  const res = await apiCall<{ text: string; kind?: string; design?: DesignInfo | null }>(
    '/api/intake/read',
    { method: 'POST', body: JSON.stringify({ image, name }) },
    60_000,
  )
  const design = res.kind === 'design' && res.design ? res.design : null
  return { text: res.text, kind: design ? 'design' : 'message', design }
}

/** FR-38: the spelling hints for a request, worked out by code on the server (no AI). Empty in the preview. */
export async function spellingAids(text: string, parts?: { label: string | null; text: string }[]): Promise<ReadingAid[]> {
  if (!LIVE || !text.trim() || text.length > MAX_CHARS) return []
  const res = await apiCall<{ aids: ReadingAid[] }>('/api/spelling', {
    method: 'POST',
    body: JSON.stringify(parts?.length ? { text, parts } : { text }),
  })
  return res.aids
}

/** FR-26: what the live review stream tells the screen while it works. */
export type ReviewEvent = { type: 'step'; step: Step } | { type: 'cached' }

/** Demo mode: the same seven steps, clearly marked as preview data. */
async function demoSteps(onEvent: (e: ReviewEvent) => void): Promise<void> {
  const ids: Step['id'][] = ['privacy', 'extractor', 'referee', 'gaps', 'checker', 'questions', 'brief']
  for (const id of ids) {
    onEvent({ type: 'step', step: { id, status: 'working', detail: '', model: null, secs: null } })
    await new Promise((r) => setTimeout(r, 250))
    onEvent({ type: 'step', step: { id, status: 'done', detail: 'Preview mode: demo data', model: null, secs: null } })
  }
}

/**
 * Runs a review. With `onEvent`, each real step is reported the moment the server finishes it (FR-26):
 * the answer is read line by line (one JSON object per line) instead of waiting for the end.
 */
export async function reviewRequest(
  text: string,
  projectType: ProjectType | 'auto' = 'auto',
  onEvent: (e: ReviewEvent) => void = () => {},
  parts?: { label: string | null; text: string }[], // FR-37: typed text + each image's checked text
  aidsOff: string[] = [], // FR-38: spelling hints the user switched off
  references: DesignRef[] = [], // FR-37: design examples the client shared (the AI's description)
): Promise<Review> {
  const problem = validateRequest(text)
  if (problem) throw new ApiError(problem)

  if (!LIVE) {
    await demoSteps(onEvent) // backend not connected: demo data, so the screen can still be tried
    return mockReview(text)
  }

  let res: Response
  try {
    res = await fetch(`${API_URL}/api/review/stream`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        project_type: projectType,
        ...(parts?.length ? { parts } : {}),
        ...(aidsOff.length ? { aids_off: aidsOff } : {}),
        ...(references.length ? { references } : {}),
      }),
      signal: AbortSignal.timeout(120_000),
    })
  } catch {
    throw new ApiError('Could not reach the server. It may be waking up: please try again in a few seconds.')
  }
  if (!res.ok) {
    const detail = await res.json().catch(() => null)
    throw new ApiError(typeof detail?.detail === 'string' ? detail.detail : 'Something went wrong. Please try again.', res.status)
  }

  let review: Review | null = null
  const handle = (line: string) => {
    if (!line.trim()) return
    const event = JSON.parse(line)
    if (event.type === 'step' || event.type === 'cached') onEvent(event)
    else if (event.type === 'result') review = event.review
    else if (event.type === 'error') throw new ApiError(event.message)
  }
  try {
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
    let buffer = ''
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += value
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? '' // the last piece may be half a line: keep it for the next chunk
      lines.forEach(handle)
    }
    handle(buffer)
  } catch (e) {
    if (e instanceof ApiError) throw e
    throw new ApiError('The connection was interrupted. Please try again.')
  }
  if (!review) throw new ApiError('The review did not finish. Please try again.')
  return review
}
