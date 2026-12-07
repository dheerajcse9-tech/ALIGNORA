// FR-27: the welcome questions, and how the answers shape the dashboard. Plain data + small pure functions,
// so the rules are easy to read and to test (profile.test.ts).
import type { Build, Profile, Role, Source } from './account'
import type { ProjectType } from '../types'
import { SAMPLES, type Sample } from './samples'

export interface Option<T> {
  value: T
  label: string
  hint: string
  emoji: string
}

export interface WelcomeQuestion {
  key: keyof Profile
  title: string
  help: string
  multi: boolean
  options: Option<string>[]
}

export const ROLE_OPTIONS: Option<Role>[] = [
  { value: 'freelancer', label: 'Freelancer', hint: 'I work alone, for my own clients', emoji: '🧑‍💻' },
  { value: 'team', label: 'Small team', hint: '2 to 10 people', emoji: '👥' },
  { value: 'student', label: 'Student', hint: 'College projects, clubs, first clients', emoji: '🎓' },
  { value: 'agency', label: 'Agency', hint: 'Many clients, many projects', emoji: '🏢' },
]

export const BUILD_OPTIONS: Option<Build>[] = [
  { value: 'website', label: 'Websites', hint: 'Business sites, stores, landing pages', emoji: '🌐' },
  { value: 'app', label: 'Apps', hint: 'Mobile or web apps', emoji: '📱' },
  { value: 'design', label: 'Design', hint: 'Logos, UI, posters', emoji: '🎨' },
  { value: 'other', label: 'Videos & other', hint: 'Video edits, content, anything else', emoji: '🎬' },
]

export const SOURCE_OPTIONS: Option<Source>[] = [
  { value: 'whatsapp', label: 'WhatsApp', hint: 'Chats and voice-note texts', emoji: '💬' },
  { value: 'email', label: 'Email', hint: 'Long threads with signatures', emoji: '✉️' },
  { value: 'marketplace', label: 'Upwork / Fiverr', hint: 'Job posts and platform chat', emoji: '🧳' },
  { value: 'instagram', label: 'Instagram', hint: 'DMs and comments', emoji: '📸' },
]

export const WELCOME_QUESTIONS: WelcomeQuestion[] = [
  { key: 'role', title: 'Who are you?', help: 'Pick one.', multi: false, options: ROLE_OPTIONS },
  { key: 'builds', title: 'What do you build?', help: 'Pick all that fit.', multi: true, options: BUILD_OPTIONS },
  {
    key: 'sources',
    title: 'Where do client requests come from?',
    help: 'Pick all that fit.',
    multi: true,
    options: SOURCE_OPTIONS,
  },
]

export const EMPTY_PROFILE: Profile = { role: null, builds: [], sources: [] }

/** The line under "Hi Ravi": says who the dashboard is set up for. */
export function roleLine(p: Profile | null | undefined): string {
  switch (p?.role) {
    case 'freelancer':
      return 'Your client projects, from first message to ready-to-quote.'
    case 'team':
      return 'Your team’s projects. Copy a brief and share it so everyone builds the same thing.'
    case 'student':
      return 'Your projects. Learn what to ask before you start building.'
    case 'agency':
      return 'All your clients’ projects, with what is still open on each.'
    default:
      return 'Every review you make while logged in is saved here.'
  }
}

/** One project type to start /new with: only when the user builds exactly one kind of thing. */
export function defaultProjectType(p: Profile | null | undefined): ProjectType | 'auto' {
  const kinds = (p?.builds ?? []).filter((b) => b !== 'other')
  return kinds.length === 1 && p?.builds.length === 1 ? kinds[0] : 'auto'
}

// Which kind of project each sample is (the store is a website with a shop).
const SAMPLE_KIND: Record<string, Build> = { cafe: 'website', fest: 'app', store: 'website' }

/** Samples that match what the user builds come first; the rest keep their order. */
export function orderedSamples(p: Profile | null | undefined): Sample[] {
  const builds = p?.builds ?? []
  const rank = (s: Sample) => (builds.includes(SAMPLE_KIND[s.id]) ? 0 : 1)
  return [...SAMPLES].sort((a, b) => rank(a) - rank(b))
}

export interface Tip {
  title: string
  text: string
}

const SOURCE_TIPS: Record<Source, Tip> = {
  whatsapp: {
    title: 'From WhatsApp',
    text: 'Paste the chat as it is, Hinglish too. Phone numbers are hidden before any AI reads it.',
  },
  email: {
    title: 'From email',
    text: 'Paste the whole thread. Email addresses in signatures are hidden before any AI reads it.',
  },
  marketplace: {
    title: 'From Upwork / Fiverr',
    text: 'Paste the job post and the client’s first messages together, so nothing they said is missed.',
  },
  instagram: {
    title: 'From Instagram',
    text: 'Copy the DM text and paste it in. Short DMs usually have the most Missing points: that’s normal.',
  },
}

const ROLE_TIPS: Record<Role, Tip> = {
  freelancer: {
    title: 'Before you quote',
    text: 'Send the client link: they tap answers on their phone, and the answers land in your review.',
  },
  team: {
    title: 'Share one brief',
    text: 'Use “Copy brief” and paste it in your team chat, so design and code start from the same facts.',
  },
  student: {
    title: 'Learn the questions',
    text: 'Open the Questions tab: each question says what it blocks, so you learn what to ask next time.',
  },
  agency: {
    title: 'Readiness first',
    text: 'Under 80% ready? Don’t quote yet: send the top questions and quote when the answers are in.',
  },
}

/** Up to 3 tips: the role tip first, then one per source the user picked. */
export function tipsFor(p: Profile | null | undefined): Tip[] {
  const tips: Tip[] = []
  if (p?.role) tips.push(ROLE_TIPS[p.role])
  for (const s of p?.sources ?? []) tips.push(SOURCE_TIPS[s])
  return tips.slice(0, 3)
}

/** Share buttons for the client link, in the order the user's requests come in (WhatsApp first by default). */
export function shareOrder(p: Profile | null | undefined): ('whatsapp' | 'email')[] {
  const first = (p?.sources ?? []).find((s) => s === 'whatsapp' || s === 'email')
  return first === 'email' ? ['email', 'whatsapp'] : ['whatsapp', 'email']
}
