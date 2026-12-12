// FR-41: talking to the server about rate cards and sent proposals. Mirrors backend/app/proposals.py.
import type { Branding } from './billing'
import { apiCall } from './api'
import { hasRates, readRates, type ProposalSnapshot, type RateCard } from './proposal'

export type VersionStatus = 'waiting' | 'accepted' | 'cancelled' | 'expired'

export interface ProposalVersion {
  id: string
  number: number
  kind: 'proposal' | 'change'
  token: string
  status: VersionStatus
  created_at: string
  expires_at: string
  accepted_at: string | null
  accepted_name: string | null
  snapshot: ProposalSnapshot
}

export interface PublicProposal {
  number: number
  kind: 'proposal' | 'change'
  status: VersionStatus
  freelancer: string
  snapshot: ProposalSnapshot
  expires_at: string
  accepted_at: string | null
  accepted_name: string | null
  branding?: Branding | null // FR-43: the freelancer's business name and logo (Pro)
}

const GUEST_RATES = 'alignora:rates'

function guestRates(): RateCard {
  try {
    return readRates(JSON.parse(localStorage.getItem(GUEST_RATES) ?? 'null'))
  } catch {
    return readRates(null)
  }
}

/** Signed in: the account's rate card. Guest: this browser only. Broken values never break the page. */
export const rates = {
  load: async (signedIn: boolean): Promise<RateCard> => {
    const local = guestRates()
    if (!signedIn) return local
    const saved = readRates(await apiCall<unknown>('/api/rate-card'))
    // a guest who set rates and then signed up keeps them: they move to the account once
    if (!hasRates(saved) && hasRates(local)) return rates.save(true, local)
    return saved
  },
  save: async (signedIn: boolean, card: RateCard): Promise<RateCard> => {
    if (signedIn) return readRates(await apiCall<unknown>('/api/rate-card', { method: 'PUT', body: JSON.stringify(card) }))
    localStorage.setItem(GUEST_RATES, JSON.stringify(card))
    return card
  },
}

const base = (projectId: string) => `/api/projects/${encodeURIComponent(projectId)}/proposals`

export const proposalsApi = {
  list: (projectId: string) => apiCall<ProposalVersion[]>(base(projectId)),
  send: (projectId: string, snapshot: ProposalSnapshot) =>
    apiCall<ProposalVersion>(base(projectId), { method: 'POST', body: JSON.stringify({ snapshot }) }),
  cancel: (projectId: string, versionId: string) =>
    apiCall<void>(`${base(projectId)}/${encodeURIComponent(versionId)}`, { method: 'DELETE' }),
  open: (token: string) => apiCall<PublicProposal>(`/api/q/${encodeURIComponent(token)}`),
  accept: (token: string, name: string) =>
    apiCall<PublicProposal>(`/api/q/${encodeURIComponent(token)}/accept`, { method: 'POST', body: JSON.stringify({ name }) }),
}

/** The address the client opens (no login). */
export const proposalUrl = (token: string) => `${window.location.origin}/q/${token}`
