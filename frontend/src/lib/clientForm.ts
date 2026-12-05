// FR-17: client question links. Mirrors backend/app/client_links.py.
import type { Question } from '../types'
import { apiCall } from './api'

export interface FormQuestion {
  id: string
  text: string
  options: string[]
}

export interface ClientAnswer {
  question_id: string
  choices: string[]
  other: string
  not_sure: boolean
}

export interface ClientLink {
  id: string
  token: string
  created_at: string
  expires_at: string
  active: boolean
  questions: FormQuestion[]
  answers: ClientAnswer[] | null
  answered_at: string | null
}

export interface ClientFormData {
  freelancer: string
  project_name: string
  questions: FormQuestion[]
  expires_at: string
  answers: ClientAnswer[] | null
}

const base = (projectId: string) => `/api/projects/${encodeURIComponent(projectId)}/links`

export const clientLinks = {
  list: (projectId: string) => apiCall<ClientLink[]>(base(projectId)),
  create: (projectId: string, questions: Question[]) =>
    apiCall<ClientLink>(base(projectId), { method: 'POST', body: JSON.stringify({ questions }) }),
  cancel: (projectId: string, linkId: string) =>
    apiCall<void>(`${base(projectId)}/${encodeURIComponent(linkId)}`, { method: 'DELETE' }),
}

export const clientForm = {
  open: (token: string) => apiCall<ClientFormData>(`/api/c/${encodeURIComponent(token)}`),
  send: (token: string, answers: ClientAnswer[]) =>
    apiCall<{ ok: boolean; answered: number }>(`/api/c/${encodeURIComponent(token)}/answers`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    }),
}

/** The address the client opens. */
export const clientUrl = (token: string) => `${window.location.origin}/c/${token}`

/** "Under ₹10k, also UPI only" → the words that go into the brief. */
export const answerText = (a: ClientAnswer) => [...a.choices, a.other].filter((x) => x.trim()).join(', ')

/** The newest answers per question, from the newest link that has any. */
export function latestAnswers(links: ClientLink[]): Record<string, { answer: ClientAnswer; answeredAt: string }> {
  const answered = links.find((l) => l.answers && l.answered_at)
  if (!answered?.answers || !answered.answered_at) return {}
  return Object.fromEntries(answered.answers.map((a) => [a.question_id, { answer: a, answeredAt: answered.answered_at! }]))
}
