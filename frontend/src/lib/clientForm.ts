// FR-17 + M2: client question links. Mirrors backend/app/client_links.py.
import type { Item, Question } from '../types'
import { apiCall } from './api'

export type QuestionKind = 'original' | 'clarification' | 'ask_again'

/** One question in a link. A follow-up points to its parent; the parent is then closed for the client. */
export interface FormQuestion {
  id: string
  text: string
  options: string[]
  parent_id?: string | null
  kind?: QuestionKind // older links: "original"
  closed?: boolean
}

export interface ClientAnswer {
  question_id: string
  choices: string[]
  other: string
  not_sure: boolean
}

export type ResponseStatus = 'received' | 'accepted' | 'rejected' | 'clarification_requested' | 'superseded'

/** M2: one answer the client sent. Never overwritten: a newer one marks it "superseded". */
export interface ClientResponse {
  id: string
  question_id: string
  version: number // the question set the client answered
  choices: string[]
  other: string
  not_sure: boolean
  submitted_at: string
  status: ResponseStatus
  reason: string | null // the freelancer's private note when rejecting
  events: { at: string; status: string; note: string }[]
  channel?: 'form' | 'chat' // FR-39: answered in the Clarify Chat
  language?: string | null
  turns?: ChatTurn[] | null // what the chat asked and the client's exact reply, turn by turn
  suggestion?: string | null // the AI's short English summary: a suggestion only, never the answer
}

/** FR-39: one turn of the Clarify Chat, as saved on the server. */
export interface ChatTurn {
  asked: string
  reply: string
  choices: string[]
  not_sure?: boolean
  follow_up?: { asked: string; options: string[] } // the chat's one follow-up to this reply
}

/** M2: one version of the questions in a link, kept forever. */
export interface QuestionSet {
  version: number
  at: string
  reason: string
  questions: FormQuestion[]
}

export interface ClientLink {
  id: string
  token: string
  created_at: string
  expires_at: string
  active: boolean
  version?: number
  questions: FormQuestion[]
  history?: QuestionSet[]
  responses?: ClientResponse[]
  answers: ClientAnswer[] | null
  answered_at: string | null
}

/** What the client's page shows. */
export interface ClientFormQuestion {
  id: string
  text: string
  options: string[]
  follow_up_to?: { question: string; your_answer: string } | null
  done?: boolean // already accepted by the freelancer
}

export interface ClientFormData {
  freelancer: string
  project_name: string
  version?: number
  updated?: boolean
  questions: ClientFormQuestion[]
  expires_at: string
  answers: ClientAnswer[] | null
}

const base = (projectId: string) => `/api/projects/${encodeURIComponent(projectId)}/links`
const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

export const clientLinks = {
  list: (projectId: string) => apiCall<ClientLink[]>(base(projectId)),
  create: (projectId: string, questions: Question[]) => apiCall<ClientLink>(base(projectId), post({ questions })),
  cancel: (projectId: string, linkId: string) =>
    apiCall<void>(`${base(projectId)}/${encodeURIComponent(linkId)}`, { method: 'DELETE' }),
  /** M2: accept, reject (with a private reason) or undo one answer. */
  review: (projectId: string, linkId: string, responseId: string, action: 'accept' | 'reject' | 'reopen', reason = '') =>
    apiCall<ClientResponse>(
      `${base(projectId)}/${encodeURIComponent(linkId)}/responses/${encodeURIComponent(responseId)}`,
      post({ action, reason }),
    ),
  /** M2: a follow-up question (clarification) or the same question again after a rejection. */
  askFollowUp: (
    projectId: string,
    linkId: string,
    body: { parent_id: string; kind: 'clarification' | 'ask_again'; text: string; options: string[] },
  ) => apiCall<ClientLink>(`${base(projectId)}/${encodeURIComponent(linkId)}/questions`, post(body)),
  /** M2: the follow-up decisions an accepted answer brings (code rules; nothing is confirmed). */
  followups: (projectId: string, body: { question_id: string; text: string; existing: string[] }) =>
    apiCall<{ items: Item[]; questions: Question[] }>(`/api/projects/${encodeURIComponent(projectId)}/followups`, post(body)),
}

export const clientForm = {
  open: (token: string) => apiCall<ClientFormData>(`/api/c/${encodeURIComponent(token)}`),
  /** `version` = the question set this page shows; the server refuses answers to an older one (409). */
  send: (token: string, answers: ClientAnswer[], version?: number) =>
    apiCall<{ ok: boolean; answered: number }>(`/api/c/${encodeURIComponent(token)}/answers`, post({ version, answers })),
}

/** The address the client opens. */
/** The client's link. FR-39: `?chat=1` opens it as a chat; FR-18: `lang=` opens it in the client's language. */
export const clientUrl = (token: string, asChat = false, lang = 'en') => {
  const q = new URLSearchParams()
  if (asChat) q.set('chat', '1')
  if (lang !== 'en') q.set('lang', lang)
  const s = q.toString()
  return `${window.location.origin}/c/${token}${s ? `?${s}` : ''}`
}

/** "Under ₹10k, also UPI only" → the words that go into the brief. */
export const answerText = (a: Pick<ClientAnswer, 'choices' | 'other'>) =>
  [...a.choices, a.other].filter((x) => x.trim()).join(', ')
