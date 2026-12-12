// Account and saved-project calls (FR-16). Mirrors backend/app/auth.py and backend/app/projects.py.
import type { ReviewState } from '../types'
import { apiCall, apiUrl } from './api'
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

export interface EmailHint {
  ok: boolean
  code: 'ok' | 'format' | 'typo' | 'disposable' | 'no_mail'
  message: string
  suggestion: string | null
}

/** What /login?google=… means, in plain words (FR-35). null = nothing to say. */
export function googleMessage(result: string | null): string | null {
  switch (result) {
    case 'cancelled':
      return 'Google sign-in was cancelled. You can try again, or use your email and password.'
    case 'failed':
      return 'We couldn’t sign you in with Google. Please try again.'
    case 'unavailable':
      return 'Google sign-in isn’t switched on yet. Use your email and password instead.'
    default:
      return null
  }
}

export interface User {
  id: string
  email: string
  name: string
  profile?: Profile | null
  email_verified?: boolean // FR-24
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
  // FR-22
  version: number
  team_id: string | null
  team_name: string | null
  owner_id: string
  owner_name: string | null
  updated_by: string | null
  updated_by_name: string | null
}

export interface Project extends ProjectSummary {
  state: ReviewState
}

const json = (body: unknown) => JSON.stringify(body)

export const account = {
  me: () => apiCall<{ user: User | null }>('/api/auth/me').then((r) => r.user),
  signup: (name: string, email: string, password: string, keepEmail = false) =>
    apiCall<User>('/api/auth/signup', {
      method: 'POST',
      body: json({ name, email, password, keep_email: keepEmail }),
    }),
  /** FR-35: which sign-in buttons to show (Google only when the server has its keys). */
  providers: () => apiCall<{ google: boolean; email?: boolean }>('/api/auth/providers'),
  /** FR-36: the instant "Did you mean …?" hint while signing up. */
  checkEmail: (email: string) =>
    apiCall<EmailHint>('/api/auth/check-email', {
      method: 'POST',
      body: json({ email }),
    }),
  /** FR-35: the browser leaves for Google and comes back to /login?google=… (next: where to go afterwards). */
  googleStart: (next: string | null) =>
    apiUrl(`/api/auth/google/start${next ? `?next=${encodeURIComponent(next)}` : ''}`),
  login: (email: string, password: string) =>
    apiCall<User>('/api/auth/login', {
      method: 'POST',
      body: json({ email, password }),
    }),
  logout: () => apiCall<void>('/api/auth/logout', { method: 'POST' }),
  /** FR-24: emails. Each answers with a plain message to show. */
  forgot: (email: string) =>
    apiCall<{ sent: boolean; message: string }>('/api/auth/forgot', { method: 'POST', body: json({ email }) }),
  reset: (token: string, password: string) =>
    apiCall<User>('/api/auth/reset', { method: 'POST', body: json({ token, password }) }),
  verify: (token: string) =>
    apiCall<{ ok: boolean; email: string }>('/api/auth/verify', { method: 'POST', body: json({ token }) }),
  resendVerification: () => apiCall<{ sent: boolean; message: string }>('/api/auth/verify/send', { method: 'POST' }),
  saveProfile: (profile: Profile) =>
    apiCall<User>('/api/auth/me/profile', {
      method: 'PUT',
      body: json(profile),
    }),
}

const readiness = (state: ReviewState) => computeReadiness(state.review.items).percent

export const projects = {
  list: () => apiCall<ProjectSummary[]>('/api/projects'),
  get: (id: string) => apiCall<Project>(`/api/projects/${encodeURIComponent(id)}`),
  create: (state: ReviewState) =>
    apiCall<Project>('/api/projects', {
      method: 'POST',
      body: json({ state, readiness: readiness(state) }),
    }),
  /** version: the one this page has; someone else's newer save makes the server answer 409 (FR-22). */
  save: (id: string, state: ReviewState, version?: number) =>
    apiCall<ProjectSummary>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: json({ state, readiness: readiness(state), version }),
    }),
  move: (id: string, teamId: string | null) =>
    apiCall<ProjectSummary>(`/api/projects/${encodeURIComponent(id)}/team`, {
      method: 'PUT',
      body: json({ team_id: teamId }),
    }),
  setStatus: (id: string, status: ProjectStatus) =>
    apiCall<ProjectSummary>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: json({ status }),
    }),
  remove: (id: string) =>
    apiCall<void>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
}

// --- Teams (FR-22) ---

export type TeamRole = 'owner' | 'member'

export interface TeamMember {
  id: string
  name: string
  email: string
  role: TeamRole
  joined_at: string
}

export interface TeamInvite {
  id: string
  email: string
  token: string
  expires_at: string
  emailed?: boolean // FR-24: also sent by email
}

export interface Team {
  id: string
  name: string
  role: TeamRole
  members: TeamMember[]
  invites: TeamInvite[]
  projects: number
}

export interface InvitePreview {
  team: string
  invited_by: string | null
  email_hint: string
  status: 'open' | 'used' | 'expired' | 'cancelled'
}

const team = (id: string) => `/api/teams/${encodeURIComponent(id)}`

export const teams = {
  list: () => apiCall<Team[]>('/api/teams'),
  create: (name: string) => apiCall<Team>('/api/teams', { method: 'POST', body: json({ name }) }),
  rename: (id: string, name: string) => apiCall<Team>(team(id), { method: 'PATCH', body: json({ name }) }),
  remove: (id: string) => apiCall<void>(team(id), { method: 'DELETE' }),
  invite: (id: string, email: string) =>
    apiCall<TeamInvite>(`${team(id)}/invites`, {
      method: 'POST',
      body: json({ email }),
    }),
  cancelInvite: (id: string, inviteId: string) =>
    apiCall<void>(`${team(id)}/invites/${encodeURIComponent(inviteId)}`, {
      method: 'DELETE',
    }),
  /** The owner removes a member; with your own id, you leave. */
  removeMember: (id: string, userId: string) =>
    apiCall<void>(`${team(id)}/members/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    }),
  preview: (token: string) => apiCall<InvitePreview>(`/api/invites/${encodeURIComponent(token)}`),
  accept: (token: string) =>
    apiCall<Team>(`/api/invites/${encodeURIComponent(token)}/accept`, {
      method: 'POST',
    }),
}

/** The link the owner shares (WhatsApp, email…). */
export function joinUrl(token: string, origin = window.location.origin): string {
  return `${origin}/join/${encodeURIComponent(token)}`
}

/** Dashboard filter: 'all', 'personal' or a team id. */
export type Workspace = 'all' | 'personal' | string

export function inWorkspace(p: ProjectSummary, ws: Workspace): boolean {
  if (ws === 'all') return true
  if (ws === 'personal') return p.team_id === null || p.team_id === undefined
  return p.team_id === ws
}

/** "Edited by Sana" when someone else saved it last; nothing when it was you (or nobody is known). */
export function editedBy(
  p: Pick<ProjectSummary, 'updated_by' | 'updated_by_name'>,
  me: string | undefined,
): string | null {
  if (!p.updated_by || !p.updated_by_name || p.updated_by === me) return null
  return `Edited by ${p.updated_by_name.split(' ')[0]}`
}

/** The server's times; SQLite gives them back without a zone, and they are UTC. */
const utc = (iso: string) => new Date(iso.endsWith('Z') || /[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`).getTime()

/** "19 Dec" */
export function shortDate(iso: string): string {
  return new Date(utc(iso)).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  })
}

/** "just now", "5 min ago", "3 h ago", "4 Dec" */
export function timeAgo(iso: string, now = Date.now()): string {
  const t = utc(iso)
  const min = Math.round((now - t) / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  if (min < 24 * 60) return `${Math.round(min / 60)} h ago`
  return new Date(t).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  })
}
