// M2: one question's whole story across the client links: the original question, any follow-ups or
// "ask again" questions, every answer the client sent (none is ever deleted) and the question versions.
// Pure functions, so they are unit-tested.
import type { ClientLink, ClientResponse, FormQuestion, ResponseStatus } from './clientForm'

/** A follow-up's id is "<original id>~<n>", so every question of a thread shares the original's id. */
export const rootOf = (id: string) => id.split('~')[0]

export interface ThreadQuestion extends FormQuestion {
  linkId: string
  linkActive: boolean
}

export interface ThreadAnswer extends ClientResponse {
  linkId: string
  question: string // the words of the question this answers, as the client saw them
}

export interface ThreadVersion {
  version: number
  at: string
  reason: string
}

export interface Thread {
  questions: ThreadQuestion[] // oldest first
  answers: ThreadAnswer[] // oldest first, superseded ones included
  versions: ThreadVersion[] // question-set versions that changed this thread
  /** The question the client can answer now (in a live link), if any. */
  open: ThreadQuestion | null
  /** The newest answer that still counts (not superseded): the one the freelancer acts on. */
  current: ThreadAnswer | null
}

/** Everything the links say about one review question. `links` may come in any order. */
export function threadFor(links: ClientLink[], questionId: string): Thread | null {
  const questions: ThreadQuestion[] = []
  const answers: ThreadAnswer[] = []
  const versions: ThreadVersion[] = []
  const oldestFirst = [...links].sort((a, b) => a.created_at.localeCompare(b.created_at))
  for (const link of oldestFirst) {
    const mine = link.questions.filter((q) => rootOf(q.id) === questionId)
    if (mine.length === 0) continue
    const text = Object.fromEntries(mine.map((q) => [q.id, q.text]))
    questions.push(...mine.map((q) => ({ ...q, linkId: link.id, linkActive: link.active })))
    answers.push(
      ...(link.responses ?? [])
        .filter((r) => text[r.question_id] !== undefined)
        .map((r) => ({ ...r, linkId: link.id, question: text[r.question_id] })),
    )
    // The versions where this thread's questions changed (a new link, a follow-up, asked again).
    let before = ''
    for (const h of link.history ?? [{ version: 1, at: link.created_at, reason: 'Link created', questions: link.questions }]) {
      const ids = h.questions
        .filter((q) => rootOf(q.id) === questionId)
        .map((q) => q.id)
        .join(' ')
      if (ids && ids !== before) versions.push({ version: h.version, at: h.at, reason: h.reason })
      before = ids
    }
  }
  if (questions.length === 0) return null
  answers.sort((a, b) => a.submitted_at.localeCompare(b.submitted_at))
  const open = [...questions].reverse().find((q) => q.linkActive && !q.closed) ?? null
  const counting = answers.filter((a) => a.status !== 'superseded')
  return { questions, answers, versions, open, current: counting.at(-1) ?? null }
}

export type ThreadStatus = 'awaiting' | Exclude<ResponseStatus, 'superseded'>

/** The status shown on the question. `acceptedHere`: the brief already has the client's answer (older projects
 *  accepted answers only in the brief, before answers had a status on the server). */
export function threadStatus(thread: Thread | null, acceptedHere: boolean): ThreadStatus {
  if (acceptedHere) return 'accepted'
  const s = thread?.current?.status
  return !s || s === 'superseded' ? 'awaiting' : s
}

export const STATUS_TEXT: Record<ThreadStatus | 'superseded', string> = {
  awaiting: 'Awaiting response',
  received: 'Answer received',
  accepted: 'Accepted',
  rejected: 'Rejected',
  clarification_requested: 'Clarification requested',
  superseded: 'Superseded',
}

/** Is the client being asked something newer than the answer the freelancer sees? (a follow-up is waiting) */
export const waitingOnFollowUp = (t: Thread | null) =>
  Boolean(t?.open && t.open.parent_id && !t.answers.some((a) => a.question_id === t.open!.id && a.linkId === t.open!.linkId))
