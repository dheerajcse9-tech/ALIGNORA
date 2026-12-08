// FR-29: every open decision has a question; the first SHORTLIST (by rank) are the ones copied and sent
// to the client. The rest stay visible as "Other decisions to clarify", so nothing is silently dropped.
import type { Question } from '../types'

export const SHORTLIST = 8 // the client link accepts at most 12, so the shortlist always fits

export const byRank = (qs: Question[]) => [...qs].sort((a, b) => a.rank - b.rank)

export function splitQuestions(qs: Question[]): { shortlist: Question[]; others: Question[] } {
  const all = byRank(qs)
  return { shortlist: all.slice(0, SHORTLIST), others: all.slice(SHORTLIST) }
}
