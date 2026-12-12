// The data contract between backend and frontend.
// Mirrors docs/03-design.md and backend/app/schemas.py. Change them together.

export type Label = 'confirmed' | 'unclear' | 'missing'

export type Category =
  | 'deliverable'
  | 'platform'
  | 'pages'
  | 'features'
  | 'content'
  | 'responsibilities'
  | 'style'
  | 'deadline'
  | 'budget'
  | 'payment'
  | 'users'
  | 'hosting'
  | 'constraints'
  | 'done'

/** Who a value came from. "freelancer" = the user's own edit or choice (FR-20). */
export type Source = 'client' | 'freelancer'

export type ProjectType = 'website' | 'app' | 'design' | 'other'

export interface Sentence {
  id: string // "S1"
  text: string // already masked: phone numbers and emails removed
  origin?: string | null // FR-37: "Image 2" when read from the second image; missing or null = typed
}

/** FR-17: the client settled this point by answering a question (the evidence instead of a quote). */
export interface ClientAnswerEvidence {
  question_id: string
  text: string
  answered_at: string // ISO date-time
}

/** FR-28: the client's words that made a follow-up decision relevant (e.g. "pay online" → payment methods). */
export interface Because {
  quote: string
  sentence_ids: string[]
  question_id?: string | null // M2: the follow-up came from the client's answer to this question
  feature?: string | null // FR-33: what the client asked for that made this decision relevant
}

export interface Item {
  id: string
  label: Label
  category: Category
  title: string
  quote: string | null // exact words from the client; null for Missing
  sentence_ids: string[]
  note: string | null // e.g. why the verifier disagreed
  verification: 'agreed' | 'disagreed' | 'not_checked'
  options: string[] // Meaning Picker choices for vague words
  selected_options: string[]
  source: Source
  answer?: ClientAnswerEvidence | null
  /** FR-28: set on a follow-up decision (inferred by code from what the client asked for, never said by them). */
  decision?: string | null
  because?: Because | null
  /** M1b: the client's whole phrase this point was split from (one point per feature). */
  part_of?: string | null
}

/** FR-29: how much a question matters. Every open decision has one; nothing is dropped. */
export type Priority = 'essential' | 'important' | 'refinement'

export interface Question {
  id: string
  rank: number
  text: string
  why_it_matters: string
  options: string[]
  blocks: Category[]
  item_id: string | null
  priority?: Priority // older saved projects have none
  conflict_id?: string | null // M1c: this question settles a conflict
  // FR-33 (older saved projects have none of these)
  kind?: QuestionKind | null
  basis?: QuestionBasis | null // what the question rests on
  evidence?: Evidence[] // the client's words it comes from
  trace?: string // "why I'm asking", in plain words
}

export type QuestionKind = 'functional' | 'technical' | 'content' | 'planning'
export type QuestionBasis = 'client_words' | 'conflict' | 'feature' | 'project' | 'freelancer' | 'reference'

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
  source: Source
}

/** FR-26: one real step of the pipeline ("agents at work"). Mirrors backend Step. */
export type StepId = 'privacy' | 'extractor' | 'referee' | 'gaps' | 'checker' | 'questions' | 'brief'
export type StepStatus = 'working' | 'done' | 'skipped' | 'failed'
export interface Step {
  id: StepId
  status: StepStatus
  detail: string
  model: string | null // AI family, e.g. "Gemma (Google)"; null = plain code
  secs: number | null
}

/** M1c: exact words from one sentence of the request. */
export interface Evidence {
  quote: string
  sentence_id: string
}

export type ConflictType =
  | 'functional'
  | 'scope'
  | 'platform'
  | 'budget'
  | 'timeline'
  | 'quality'
  | 'stakeholder'
  | 'scope_change'

export interface ConflictEvent {
  at: string
  action: 'found' | 'resolved' | 'dismissed' | 'reopened'
  by: 'code' | 'ai' | 'freelancer' | 'client'
  note: string
}

/** M1c: two statements that can't both be true. Mirrors backend Conflict. Nothing picks a winner by itself. */
export interface Conflict {
  id: string
  type: ConflictType
  status: 'open' | 'resolved' | 'dismissed'
  certainty: 'verified' | 'potential' // proven by code from the words · noticed by the AI
  found_by: 'code' | 'ai'
  item_ids: string[]
  evidence: Evidence[]
  explanation: string
  question: string
  options: string[]
  resolution: string | null
  resolved_by: 'client' | 'freelancer' | null
  resolved_at: string | null
  history: ConflictEvent[]
}

export interface Review {
  project_type: ProjectType
  project_name: string
  summary: string
  sentences: Sentence[]
  items: Item[]
  questions: Question[]
  deliverables: ChecklistItem[]
  mode: 'full' | 'partial' // partial = AI unavailable, rule-based result only
  warnings: string[]
  instruction_sentences?: string[] // NFR-8: sentences that try to give orders to the AI
  steps?: Step[] // FR-26: how this review was made
  conflicts?: Conflict[] // M1c: older saved projects have none
  reading_aids?: ReadingAid[] // FR-38: spelling help given to the AI; older reviews have none
  references?: DesignRef[] // FR-37: design examples the client shared, as the AI described them
}

/**
 * FR-37: what an AI saw in a screenshot of a website, app or design the client shared as an example ("like this").
 * ALIGNORA's description, never the client's words: nothing in it is quoted or Confirmed.
 */
export interface DesignInfo {
  what: string
  sections: string[]
  style: string[]
  elements: string[]
  words: string // main headings read in the example (not the client's words)
}

export interface DesignRef extends DesignInfo {
  label: string // "Image 2"
}

/** FR-38: a hint found by code ("webiste" → "website"). Never changes the client's words. */
export interface ReadingAid {
  word: string
  suggestion: string
  kind: 'spelling' | 'short' | 'hinglish'
  sentence_ids: string[]
}

/** Brief sections. The brief is a *view* built from the items (see lib/brief.ts). */
export type SectionKey =
  | 'scope'
  | 'features'
  | 'content'
  | 'platform'
  | 'users'
  | 'style'
  | 'timeline'
  | 'budget'
  | 'constraints'
  | 'done'

/** What the user has changed on top of the server's Review. */
export interface UserEdits {
  projectName: string | null
  summary: string | null
  sections: Partial<Record<SectionKey, string>>
}

/** Everything the Review screen works with; saved in sessionStorage. */
export interface ReviewState {
  review: Review
  edits: UserEdits
  proposal?: ProposalEdits // FR-41: the freelancer's changes to the priced proposal (older saves have none)
  plan?: PlanEdits // FR-42: the freelancer's changes to the suggested delivery plan (older saves have none)
  clientLanguage?: ClientLanguage // FR-18: the language the client gets the questions in (absent = English)
}

/** FR-18 / FR-39: the languages the client can get the questions in. */
export type ClientLanguage = 'en' | 'hi' | 'te' | 'hinglish'

/** FR-42: the way of working the Plan tab suggests (chosen by code rules). */
export type PlanMethod = 'fixed' | 'agile' | 'design'

/** FR-42: the freelancer's changes to the suggested plan. Everything they change is theirs, never the client's. */
export interface PlanEdits {
  method?: PlanMethod | null // null/absent = the suggestion
  phases: Record<string, { title?: string; days?: number; milestone?: string }>
  tasks: Record<string, string>
  removedTasks: string[]
  removedPhases: string[]
  order: string[] // phase ids in the freelancer's order; empty = the suggested order
  extraTasks: { id: string; phaseId: string; text: string }[]
  extraPhases: { id: string; title: string; days: number }[]
  inSrs: boolean // add the plan to the SRS
}

/** FR-41: a line the freelancer added to the proposal. */
export interface ExtraLine {
  id: string
  text: string
  price: number
  days: number
}

/** FR-41: what the freelancer changed in the proposal that code built. Every change is marked as theirs. */
export interface ProposalEdits {
  lines: Record<string, { text?: string; price?: number; days?: number }>
  removed: string[]
  extra: ExtraLine[]
}
