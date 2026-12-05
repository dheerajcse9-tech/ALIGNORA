// One place for every backend call. The UI never calls fetch() directly.
import type { ProjectType, Review } from '../types'
import { mockReview } from './mockReview'

export const MAX_CHARS = 15000 // FR-1

// VITE_API_URL:  not set → offline demo data · "/" → same address as the page (production, via the Vercel
// rewrite, and local dev, via the Vite proxy) · a full URL → that server.
const RAW_URL = (import.meta.env.VITE_API_URL as string | undefined)?.trim()
const API_URL = RAW_URL ? RAW_URL.replace(/\/$/, '') : ''

/** True when the real backend is connected; false = offline demo data (no accounts in demo mode). */
export const LIVE = Boolean(RAW_URL)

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

export async function reviewRequest(text: string, projectType: ProjectType | 'auto' = 'auto'): Promise<Review> {
  const problem = validateRequest(text)
  if (problem) throw new ApiError(problem)

  if (!LIVE) {
    // Backend not connected: use demo data, with a short delay so the loading state is visible.
    await new Promise((r) => setTimeout(r, 1200))
    return mockReview(text)
  }
  return apiCall<Review>(
    '/api/review',
    { method: 'POST', body: JSON.stringify({ text, project_type: projectType }) },
    120_000,
  )
}
