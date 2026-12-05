// Demo data used until the AI backend is connected (VITE_API_URL not set).
// The two fixtures copy the Round 1 deck (slides 11 and 14). Any other text gets an honest
// rule-based "preview" result: numbered, masked sentences and every key decision Missing.
import type { Category, Item, Question, Review } from '../types'
import { SAMPLES } from './samples'
import { KEY_CATEGORIES, CATEGORY_LABEL } from './categories'

const base = { note: null, options: [], selected_options: [], source: 'client' as const }
const confirmed = (id: string, category: Category, title: string, quote: string, s: string): Item => ({
  ...base,
  id,
  label: 'confirmed',
  category,
  title,
  quote,
  sentence_ids: [s],
  verification: 'agreed',
})
const unclear = (id: string, category: Category, title: string, quote: string, s: string, options: string[] = []): Item => ({
  ...base,
  id,
  label: 'unclear',
  category,
  title,
  quote,
  sentence_ids: [s],
  verification: 'not_checked',
  options,
})
const missing = (category: Category): Item => ({
  ...base,
  id: `m-${category}`,
  label: 'missing',
  category,
  title: CATEGORY_LABEL[category],
  quote: null,
  sentence_ids: [],
  verification: 'not_checked',
})
const q = (rank: number, text: string, why: string, blocks: Category[], options: string[] = [], item_id: string | null = null): Question => ({
  id: `q${rank}`,
  rank,
  text,
  why_it_matters: why,
  blocks,
  options,
  item_id,
})

const CAFE: Review = {
  project_type: 'website',
  project_name: 'Café website',
  summary: 'A website for the client’s café, which is opening soon. The client will send the logo.',
  mode: 'full',
  warnings: [],
  sentences: [
    { id: 'S1', text: 'Hi! Need a modern website for my café' },
    { id: 'S2', text: 'quickly pls, opening soon' },
    { id: 'S3', text: "I'll send the logo" },
    { id: 'S4', text: 'Call me on [phone]' },
  ],
  items: [
    confirmed('c1', 'deliverable', 'Café website', 'website for my café', 'S1'),
    confirmed('c2', 'platform', 'Web (a website)', 'website for my café', 'S1'),
    unclear('u1', 'style', 'Style: “modern”', 'modern', 'S1', ['Minimal', 'Animations', 'Dark mode', 'Other']),
    {
      ...unclear('u2', 'deadline', 'Timeline: “quickly”', 'quickly', 'S2', ['Within 1 week', '2–3 weeks', 'Within a month']),
      note: '“opening soon” hints at a launch date, but no date is given.',
    },
    confirmed('c3', 'responsibilities', 'Logo provided by client', "I'll send the logo", 'S3'),
    ...(['pages', 'features', 'content', 'budget', 'payment', 'users', 'hosting', 'done'] as Category[]).map(missing),
  ],
  questions: [
    q(1, 'What date do you need the website live by?', 'Blocks scope, price and schedule, so it is asked first', ['deadline'], [], 'u2'),
    q(2, 'Which pages do you need?', 'Sets the size of the job and the price', ['pages'], ['Home', 'Menu', 'About', 'Contact', 'Gallery']),
    q(3, 'Should the site do anything beyond showing information?', 'Features like booking change the price a lot', ['features'], ['Table booking', 'Online orders', 'Just information']),
    q(4, 'What budget range works for you?', 'Lets me suggest what fits', ['budget'], ['Under ₹10k', '₹10k–25k', 'Above ₹25k']),
    q(5, 'When you say “modern”, which is closest?', 'Avoids redesigns after the first demo', ['style'], ['Minimal', 'Animations', 'Dark mode', 'Other'], 'u1'),
    q(6, 'Who will provide the menu, text and photos?', 'Content delays are the most common cause of late launches', ['content'], ['I will', 'Please write them']),
    q(7, 'What would make you say the website is finished?', 'Agreeing on “done” prevents unpaid extra rounds', ['done']),
  ],
  deliverables: [
    { id: 'd1', text: 'Café website', done: false, source: 'client' },
    { id: 'd2', text: 'Logo placed on the site (logo from client)', done: false, source: 'client' },
  ],
}

const FEST: Review = {
  project_type: 'app',
  project_name: 'Tech fest registration app',
  summary: 'An app for a college tech fest where students register and pay online. The club provides the event list.',
  mode: 'full',
  warnings: [],
  sentences: [
    { id: 'S1', text: 'Hey, we need an app for our tech fest registrations.' },
    { id: 'S2', text: 'It should look professional and students pay online.' },
    { id: 'S3', text: 'Need it before the fest.' },
    { id: 'S4', text: 'Our team will give the event list.' },
  ],
  items: [
    confirmed('c1', 'deliverable', 'Tech fest registration app', 'an app for our tech fest registrations', 'S1'),
    confirmed('c2', 'features', 'Students pay online', 'students pay online', 'S2'),
    confirmed('c3', 'responsibilities', 'Event list provided by the club', 'Our team will give the event list', 'S4'),
    unclear('u1', 'style', 'Style: “professional”', 'look professional', 'S2', ['Clean, minimal', 'College branding', 'Other']),
    {
      ...unclear('u2', 'deadline', 'Deadline: “before the fest”', 'before the fest', 'S3'),
      verification: 'disagreed',
      note: 'A second AI check disagreed: a deadline is implied, but no date is stated. So it stays Unclear until the client confirms.',
    },
    ...(['platform', 'pages', 'content', 'budget', 'payment', 'users', 'hosting', 'done'] as Category[]).map(missing),
  ],
  questions: [
    q(1, 'What is the fest date, and when must registrations open?', 'Blocks the schedule and the price', ['deadline'], [], 'u2'),
    q(2, 'Should this be a website, an Android app, or both?', 'Changes the whole build and the cost', ['platform'], ['Website', 'Android app', 'Both']),
    q(3, 'How should students pay, and whose account receives the money?', 'Payment setup needs your account details early', ['features', 'payment'], ['UPI', 'Cards', 'Both']),
    q(4, 'How many registrations do you expect?', 'Decides hosting and payment-gateway limits', ['users'], ['Under 500', '500–2,000', 'Over 2,000']),
    q(5, 'What budget do you have for this?', 'Lets me suggest what fits', ['budget']),
    q(6, '“Professional” means:', 'Avoids redesigns after the first demo', ['style'], ['Clean, minimal', 'College branding', 'Other'], 'u1'),
    q(7, 'What does your team need to manage registrations (export list, check-in, refunds)?', 'Admin features are often forgotten until the fest', ['features']),
  ],
  deliverables: [
    { id: 'd1', text: 'Registration flow', done: false, source: 'client' },
    { id: 'd2', text: 'Online payment', done: false, source: 'client' },
    { id: 'd3', text: 'Event list screen (content from the club)', done: false, source: 'client' },
  ],
}

const FIXTURES: Record<string, Review> = { cafe: CAFE, fest: FEST }

/** Masks phone numbers and emails, like the backend does before any AI call (NFR-4). */
export function maskContacts(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
    .replace(/(?:\+?91[\s-]?)?(?:\d[\s-]?){9}\d/g, '[phone]')
}

/** Splits text into numbered sentences (lines, then . ! ? endings). */
export function splitSentences(text: string): string[] {
  return text
    .split(/\n+/)
    .flatMap((line) => line.match(/[^.!?]+[.!?]*/g) ?? [])
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && /[\p{L}\p{N}]/u.test(s))
}

function previewReview(text: string): Review {
  const sentences = splitSentences(maskContacts(text)).map((t, n) => ({ id: `S${n + 1}`, text: t }))
  return {
    project_type: 'other',
    project_name: 'New project',
    summary: '',
    mode: 'partial',
    warnings: ['Preview mode: the AI analysis is not connected yet, so every key decision is shown as Missing.'],
    sentences,
    items: KEY_CATEGORIES.map(missing),
    questions: [
      q(1, 'What date do you need this delivered by?', 'Blocks scope, price and schedule', ['deadline']),
      q(2, 'What exactly should I deliver: a website, an app, a design, or something else?', 'Defines the whole job', ['deliverable', 'platform']),
      q(3, 'Which pages or screens do you need?', 'Sets the size of the job', ['pages']),
      q(4, 'Which features are must-haves?', 'Features drive the price', ['features']),
      q(5, 'What budget range works for you?', 'Lets me suggest what fits', ['budget']),
      q(6, 'What would make you say it is finished?', 'Prevents unpaid extra rounds', ['done']),
    ],
    deliverables: [],
  }
}

export function mockReview(text: string): Review {
  const sample = SAMPLES.find((s) => s.text.trim() === text.trim())
  const fixture = sample ? FIXTURES[sample.id] : undefined
  return structuredClone(fixture ?? previewReview(text))
}
