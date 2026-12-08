// FR-29: every open decision has a question; the first SHORTLIST (by rank) are the ones copied and sent
// to the client. The rest stay visible as "Other decisions to clarify", so nothing is silently dropped.
import type { Question, Review } from '../types'

export const SHORTLIST = 8 // the client link accepts at most 12, so the shortlist always fits

export const byRank = (qs: Question[]) => [...qs].sort((a, b) => a.rank - b.rank)

/** The point a client's accepted answer adds to the brief (FR-17). */
export const answerItemId = (questionId: string) => `a-${questionId}`

/** M2: a question is settled when the client's answer is in the brief, or the conflict it asks about is settled.
 *  Settled questions leave the active shortlist (so they are not sent again); they stay visible as "Answered". */
export function isSettled(q: Question, review: Pick<Review, 'items' | 'conflicts'>): boolean {
  if (review.items.some((i) => i.id === answerItemId(q.id))) return true
  const c = q.conflict_id ? (review.conflicts ?? []).find((x) => x.id === q.conflict_id) : undefined
  return Boolean(c && c.status !== 'open')
}

export function splitQuestions(
  qs: Question[],
  settled: (q: Question) => boolean = () => false,
): { shortlist: Question[]; others: Question[]; answered: Question[] } {
  const all = byRank(qs)
  const open = all.filter((q) => !settled(q))
  return { shortlist: open.slice(0, SHORTLIST), others: open.slice(SHORTLIST), answered: all.filter(settled) }
}

/** The open questions in their order, given the review they belong to. */
export const splitForReview = (review: Pick<Review, 'items' | 'conflicts' | 'questions'>) =>
  splitQuestions(review.questions, (q) => isSettled(q, review))
