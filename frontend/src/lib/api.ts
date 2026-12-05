// One place for every backend call. The UI never calls fetch() directly.
import type { Review } from '../types'
import { mockReview } from './mockReview'

export const MAX_CHARS = 15000 // FR-1
const API_URL = import.meta.env.VITE_API_URL as string | undefined

export class ApiError extends Error {}

export function validateRequest(text: string): string | null {
  if (!text.trim()) return 'Paste a client request first, or try one of the samples.'
  if (text.length > MAX_CHARS)
    return `That is ${text.length.toLocaleString()} characters. The limit is ${MAX_CHARS.toLocaleString()}: paste the most important part of the thread.`
  return null
}

export async function reviewRequest(text: string): Promise<Review> {
  const problem = validateRequest(text)
  if (problem) throw new ApiError(problem)

  if (!API_URL) {
    // Backend not connected yet: use demo data, with a short delay so the loading state is visible.
    await new Promise((r) => setTimeout(r, 1200))
    return mockReview(text)
  }

  let res: Response
  try {
    res = await fetch(`${API_URL}/api/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })
  } catch {
    throw new ApiError('Could not reach the server. Check your connection and try again.')
  }
  if (!res.ok) {
    const detail = await res.json().catch(() => null)
    throw new ApiError(detail?.detail ?? 'The review failed. Please try again in a moment.')
  }
  return (await res.json()) as Review
}
