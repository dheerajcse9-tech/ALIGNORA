// Account and saved-project calls (FR-16). Mirrors backend/app/auth.py and backend/app/projects.py.
import type { ReviewState } from '../types'
import { apiCall } from './api'
import { computeReadiness } from './readiness'

export type Role = 'freelancer' | 'team' | 'student' | 'agency'
export type Build = 'website' | 'app' | 'design' | 'other'
export type Source = 'whatsapp' | 'email' | 'marketplace' | 'instagram'

/** FR-27: the welcome answers. null on the user = never answered or skipped yet. */
export interface Profile {
  role: Role | null
  builds: Build[]
  sources: Source[]
}

export interface User {
  id: string
  email: string
  name: string
  profile?: Profile | null
}

export type ProjectStatus = 'draft' | 'questions_sent' | 'client_answered' | 'ready'

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  draft: 'Draft',
  questions_sent: 'Questions sent',
  client_answered: 'Client answered',
  ready: 'Ready to quote',
}

export const STATUS_STYLE: Record<ProjectStatus, string> = {
  draft: 'bg-line/70 text-ink',
  questions_sent: 'bg-brand-50 text-brand-700',
  client_answered: 'bg-warn-bg text-warn',
  ready: 'bg-ok-bg text-ok',
}

export interface ProjectSummary {
  id: string
  name: string
  project_type: string
  status: ProjectStatus
  readiness: number
  created_at: string
  updated_at: string
}

export interface Project extends ProjectSummary {
  state: ReviewState
}

const json = (body: unknown) => JSON.stringify(body)

export const account = {
  me: () => apiCall<{ user: User | null }>('/api/auth/me').then((r) => r.user),
  signup: (name: string, email: string, password: string) =>
    apiCall<User>('/api/auth/signup', { method: 'POST', body: json({ name, email, password }) }),
  login: (email: string, password: string) =>
    apiCall<User>('/api/auth/login', { method: 'POST', body: json({ email, password }) }),
  logout: () => apiCall<void>('/api/auth/logout', { method: 'POST' }),
  saveProfile: (profile: Profile) => apiCall<User>('/api/auth/me/profile', { method: 'PUT', body: json(profile) }),
}

const readiness = (state: ReviewState) => computeReadiness(state.review.items).percent

export const projects = {
  list: () => apiCall<ProjectSummary[]>('/api/projects'),
  get: (id: string) => apiCall<Project>(`/api/projects/${encodeURIComponent(id)}`),
  create: (state: ReviewState) =>
    apiCall<Project>('/api/projects', { method: 'POST', body: json({ state, readiness: readiness(state) }) }),
  save: (id: string, state: ReviewState) =>
    apiCall<ProjectSummary>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: json({ state, readiness: readiness(state) }),
    }),
  setStatus: (id: string, status: ProjectStatus) =>
    apiCall<ProjectSummary>(`/api/projects/${encodeURIComponent(id)}`, { method: 'PATCH', body: json({ status }) }),
  remove: (id: string) => apiCall<void>(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}

/** "just now", "5 min ago", "3 h ago", "4 Dec" */
export function timeAgo(iso: string, now = Date.now()): string {
  const t = new Date(iso.endsWith('Z') || /[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`).getTime()
  const min = Math.round((now - t) / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  if (min < 24 * 60) return `${Math.round(min / 60)} h ago`
  return new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}
