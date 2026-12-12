// All the edits a user can make on the Review screen (FR-9, FR-14, FR-20).
// A reducer is a pure function: (old state, action) → new state. No side effects, so it is easy to test.
import type { Category, ClientLanguage, Conflict, Item, Label, PlanEdits, PlanMethod, ProjectType, ProposalEdits, Question, Review, ReviewState, SectionKey } from '../types'
import { NO_PLAN_EDITS } from '../lib/plan'
import { CATEGORY_LABEL } from '../lib/categories'
import { answerItemId, byRank, isSettled, SHORTLIST } from '../lib/questions'

export type Action =
  | { type: 'set_project_type'; projectType: ProjectType }
  | { type: 'set_label'; itemId: string; label: Label }
  | { type: 'edit_item_title'; itemId: string; title: string }
  | { type: 'toggle_option'; itemId: string; option: string }
  | { type: 'edit_project_name'; value: string }
  | { type: 'edit_summary'; value: string }
  | { type: 'edit_section'; key: SectionKey; value: string | null } // null = undo the edit
  | { type: 'toggle_check'; id: string }
  | { type: 'edit_check'; id: string; text: string }
  | { type: 'add_check'; text: string }
  | { type: 'remove_check'; id: string }
  | { type: 'edit_question'; id: string; text: string }
  | { type: 'move_question'; id: string; by: -1 | 1 }
  // FR-29: bring a question from "Other decisions to clarify" into the shortlist (as its last question)
  | { type: 'to_shortlist'; id: string }
  | { type: 'remove_question'; id: string }
  | { type: 'add_question'; text: string }
  // FR-17: the freelancer accepts (or takes back) a client's answer from the question form
  | { type: 'accept_answer'; questionId: string; category: Category; text: string; answeredAt: string; itemId?: string | null }
  | { type: 'undo_answer'; questionId: string; at?: string }
  // M2: recalculation after an accepted answer: the follow-up decisions that answer brings (from the server's
  // code rules), each with its question placed right after the answered one. Nothing here is confirmed.
  | { type: 'add_followups'; questionId: string; items: Item[]; questions: Question[] }
  // M1c: conflicts. `at` is passed in (ISO time), so the reducer stays a pure, testable function.
  | { type: 'resolve_conflict'; id: string; resolution: string; at: string }
  | { type: 'dismiss_conflict'; id: string; note: string; at: string }
  | { type: 'reopen_conflict'; id: string; at: string }
  // FR-41: the freelancer's changes to the priced proposal (code builds it; every change is marked as theirs)
  | { type: 'proposal_edit_line'; id: string; text?: string; price?: number; days?: number }
  | { type: 'proposal_remove_line'; id: string }
  | { type: 'proposal_restore_line'; id: string }
  | { type: 'proposal_add_line'; text: string; price: number; days: number }
  | { type: 'proposal_reset' }
  // FR-42: the freelancer's changes to the suggested delivery plan (code suggests; every change is theirs)
  | { type: 'plan_set_method'; method: PlanMethod | null }
  | { type: 'plan_edit_phase'; id: string; title?: string; days?: number; milestone?: string }
  | { type: 'plan_move_phase'; id: string; by: -1 | 1; order: string[] }
  | { type: 'plan_remove_phase'; id: string }
  | { type: 'plan_restore_phase'; id: string }
  | { type: 'plan_add_phase'; title: string; days: number }
  | { type: 'plan_edit_task'; id: string; text: string }
  | { type: 'plan_remove_task'; id: string }
  | { type: 'plan_restore_task'; id: string }
  | { type: 'plan_add_task'; phaseId: string; text: string }
  | { type: 'plan_toggle_srs' }
  | { type: 'plan_reset' }
  | { type: 'set_client_language'; language: ClientLanguage } // FR-18

let counter = 0
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`

export function initialState(review: Review): ReviewState {
  return { review, edits: { projectName: null, summary: null, sections: {} } }
}

function updateItem(state: ReviewState, id: string, change: (i: Item) => Item): ReviewState {
  return { ...state, review: { ...state.review, items: state.review.items.map((i) => (i.id === id ? change(i) : i)) } }
}

function withReview(state: ReviewState, review: Partial<Review>): ReviewState {
  return { ...state, review: { ...state.review, ...review } }
}

export { answerItemId }

type AcceptAction = Extract<Action, { type: 'accept_answer' }>
type UndoAction = Extract<Action, { type: 'undo_answer' }>

function acceptAnswer(state: ReviewState, action: AcceptAction): ReviewState {
  const { review } = state

  // The client's own answer settles the point: a new Confirmed item with the answer as evidence.
  // The client's original vague words stay visible; "Missing" for this topic goes away, and the
  // freelancer's guesses for it are cleared, because the client has now decided.
  const id = answerItemId(action.questionId)
  const followUp = review.items.find((i) => i.id === action.itemId && i.decision)
  if (followUp) {
    // FR-28: the answer settles only this follow-up decision (e.g. payment methods), not the whole topic,
    // so the other follow-ups and the topic's own Missing point stay.
    const text = action.text.trim()
    const settled: Item = {
      ...followUp,
      id,
      label: 'confirmed',
      title: `${followUp.title}: ${text}`,
      source: 'client',
      answer: { question_id: action.questionId, text, answered_at: action.answeredAt },
    }
    return withReview(state, { items: [...review.items.filter((i) => i.id !== followUp.id && i.id !== id), settled] })
  }
  const answer: Item = {
    id,
    label: 'confirmed',
    category: action.category,
    title: action.text.trim(),
    quote: null,
    sentence_ids: [],
    note: null,
    verification: 'not_checked',
    options: [],
    selected_options: [],
    source: 'client',
    answer: { question_id: action.questionId, text: action.text.trim(), answered_at: action.answeredAt },
  }
  const items = review.items
    .filter((i) => i.id !== id && !(i.category === action.category && i.label === 'missing' && !i.decision))
    .map((i) =>
      i.category === action.category && i.selected_options.length > 0
        ? { ...i, selected_options: [], source: 'client' as const }
        : i,
    )
  return withReview(state, { items: [...items, answer] })
}

function undoAnswer(state: ReviewState, action: UndoAction): ReviewState {
  const { review } = state

  const id = answerItemId(action.questionId)
  const gone = review.items.find((i) => i.id === id)
  if (!gone) return state
  // M2: follow-up decisions this answer brought go too, unless the client already answered them.
  const fromAnswer = new Set(
    review.items.filter((i) => i.because?.question_id === action.questionId && i.label === 'missing').map((i) => i.id),
  )
  if (fromAnswer.size > 0) {
    const questions = byRank(review.questions.filter((q) => !q.item_id || !fromAnswer.has(q.item_id)))
    state = withReview(state, { questions: questions.map((q, n) => ({ ...q, rank: n + 1 })) })
  }
  const items = review.items.filter((i) => i.id !== id && !fromAnswer.has(i.id))
  if (gone.decision && gone.answer) {
    // A follow-up goes back to Missing, with its own title again.
    const title = gone.title.slice(0, gone.title.length - gone.answer.text.length - 2)
    const back: Item = { ...gone, id: `f-${gone.decision}`, label: 'missing', title, answer: null }
    return withReview(state, { items: [...items, back] })
  }
  if (items.some((i) => i.category === gone.category && !i.decision)) return withReview(state, { items })
  // Nothing else covers the topic any more, so it is Missing again (FR-5).
  const missing: Item = {
    ...gone,
    id: `m-${gone.category}`,
    label: 'missing',
    title: CATEGORY_LABEL[gone.category],
    answer: null,
  }
  return withReview(state, { items: [...items, missing] })
}

/** M1c: change one conflict; the rest of the review is untouched. */
function updateConflict(state: ReviewState, id: string, change: (c: Conflict) => Conflict): ReviewState {
  const conflicts = state.review.conflicts ?? []
  if (!conflicts.some((c) => c.id === id)) return state
  return withReview(state, { conflicts: conflicts.map((c) => (c.id === id ? change(c) : c)) })
}

function reopen(state: ReviewState, id: string, at: string, note: string): ReviewState {
  return updateConflict(state, id, (c) => ({
    ...c,
    status: 'open',
    resolution: null,
    resolved_by: null,
    resolved_at: null,
    history: [...c.history, { at, action: 'reopened', by: 'freelancer', note }],
  }))
}

const NO_PROPOSAL_EDITS: ProposalEdits = { lines: {}, removed: [], extra: [] }
const cleanMoney = (n: number) => (Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), 100_000_000) : 0)
const cleanDays = (n: number) => (Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n * 10) / 10, 3650) : 0)

function proposalReducer(state: ReviewState, action: Action): ReviewState | null {
  const p = state.proposal ?? NO_PROPOSAL_EDITS
  const set = (proposal: ProposalEdits): ReviewState => ({ ...state, proposal })
  switch (action.type) {
    case 'proposal_edit_line': {
      const change: ProposalEdits['lines'][string] = {}
      if (action.text !== undefined && action.text.trim()) change.text = action.text.trim().slice(0, 300)
      if (action.price !== undefined) change.price = cleanMoney(action.price)
      if (action.days !== undefined) change.days = cleanDays(action.days)
      const extra = p.extra.find((x) => x.id === action.id)
      if (extra) return set({ ...p, extra: p.extra.map((x) => (x.id === action.id ? { ...x, ...change } : x)) })
      return set({ ...p, lines: { ...p.lines, [action.id]: { ...p.lines[action.id], ...change } } })
    }
    case 'proposal_remove_line':
      if (p.extra.some((x) => x.id === action.id)) return set({ ...p, extra: p.extra.filter((x) => x.id !== action.id) })
      return set({ ...p, removed: [...new Set([...p.removed, action.id])] })
    case 'proposal_restore_line':
      return set({ ...p, removed: p.removed.filter((id) => id !== action.id) })
    case 'proposal_add_line':
      if (!action.text.trim()) return state
      return set({
        ...p,
        extra: [...p.extra, { id: newId('x'), text: action.text.trim().slice(0, 300), price: cleanMoney(action.price), days: cleanDays(action.days) }],
      })
    case 'proposal_reset':
      return set(NO_PROPOSAL_EDITS)
    default:
      return null
  }
}

const cleanText = (t: string) => t.trim().replace(/\s+/g, ' ').slice(0, 300)
const cleanPlanDays = (n: number) => (Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), 365) : 0)

function planReducer(state: ReviewState, action: Action): ReviewState | null {
  const p: PlanEdits = { ...NO_PLAN_EDITS, ...state.plan }
  const set = (plan: PlanEdits): ReviewState => ({ ...state, plan })
  const isExtraPhase = (id: string) => p.extraPhases.some((x) => x.id === id)
  const isExtraTask = (id: string) => p.extraTasks.some((x) => x.id === id)
  switch (action.type) {
    case 'plan_set_method':
      return set({ ...p, method: action.method })
    case 'plan_edit_phase': {
      const change: PlanEdits['phases'][string] = {}
      if (action.title !== undefined && cleanText(action.title)) change.title = cleanText(action.title)
      if (action.milestone !== undefined && cleanText(action.milestone)) change.milestone = cleanText(action.milestone)
      if (action.days !== undefined) change.days = cleanPlanDays(action.days)
      if (isExtraPhase(action.id) && (change.title || change.days !== undefined)) {
        const extraPhases = p.extraPhases.map((x) =>
          x.id === action.id ? { ...x, title: change.title ?? x.title, days: change.days ?? x.days } : x,
        )
        delete change.title
        delete change.days
        const next = { ...p, extraPhases }
        return set(change.milestone ? { ...next, phases: { ...p.phases, [action.id]: { ...p.phases[action.id], ...change } } } : next)
      }
      return set({ ...p, phases: { ...p.phases, [action.id]: { ...p.phases[action.id], ...change } } })
    }
    case 'plan_move_phase': {
      const order = [...action.order]
      const k = order.indexOf(action.id)
      const j = k + action.by
      if (k < 0 || j < 0 || j >= order.length) return state
      ;[order[k], order[j]] = [order[j], order[k]]
      return set({ ...p, order })
    }
    case 'plan_remove_phase':
      if (isExtraPhase(action.id))
        return set({
          ...p,
          extraPhases: p.extraPhases.filter((x) => x.id !== action.id),
          extraTasks: p.extraTasks.filter((x) => x.phaseId !== action.id),
        })
      return set({ ...p, removedPhases: [...new Set([...p.removedPhases, action.id])] })
    case 'plan_restore_phase':
      return set({ ...p, removedPhases: p.removedPhases.filter((id) => id !== action.id) })
    case 'plan_add_phase': {
      const title = cleanText(action.title)
      if (!title) return state
      return set({ ...p, extraPhases: [...p.extraPhases, { id: newId('ph'), title, days: cleanPlanDays(action.days) || 1 }] })
    }
    case 'plan_edit_task': {
      const text = cleanText(action.text)
      if (!text) return state
      if (isExtraTask(action.id)) return set({ ...p, extraTasks: p.extraTasks.map((x) => (x.id === action.id ? { ...x, text } : x)) })
      return set({ ...p, tasks: { ...p.tasks, [action.id]: text } })
    }
    case 'plan_remove_task':
      if (isExtraTask(action.id)) return set({ ...p, extraTasks: p.extraTasks.filter((x) => x.id !== action.id) })
      return set({ ...p, removedTasks: [...new Set([...p.removedTasks, action.id])] })
    case 'plan_restore_task':
      return set({ ...p, removedTasks: p.removedTasks.filter((id) => id !== action.id) })
    case 'plan_add_task': {
      const text = cleanText(action.text)
      if (!text) return state
      return set({ ...p, extraTasks: [...p.extraTasks, { id: newId('pt'), phaseId: action.phaseId, text }] })
    }
    case 'plan_toggle_srs':
      return set({ ...p, inSrs: !p.inSrs })
    case 'plan_reset':
      return set({ ...NO_PLAN_EDITS, inSrs: p.inSrs })
    default:
      return null
  }
}

export function reviewReducer(state: ReviewState, action: Action): ReviewState {
  const { review } = state
  const proposal = proposalReducer(state, action)
  if (proposal) return proposal
  const plan = planReducer(state, action)
  if (plan) return plan
  switch (action.type) {
    case 'set_client_language':
      return { ...state, clientLanguage: action.language === 'en' ? undefined : action.language }
    case 'set_project_type':
      return withReview(state, { project_type: action.projectType })

    case 'set_label':
      // The user overrides the AI: it becomes their call, never "confirmed by the client" (FR-20).
      return updateItem(state, action.itemId, (i) => ({ ...i, label: action.label, source: 'freelancer' }))

    case 'edit_item_title':
      return updateItem(state, action.itemId, (i) => ({ ...i, title: action.title.trim() || i.title, source: 'freelancer' }))

    case 'toggle_option':
      return updateItem(state, action.itemId, (i) => {
        const has = i.selected_options.includes(action.option)
        const selected = has ? i.selected_options.filter((o) => o !== action.option) : [...i.selected_options, action.option]
        // A Meaning Picker choice is the freelancer's assumption until the client answers.
        return { ...i, selected_options: selected, source: selected.length > 0 ? 'freelancer' : 'client' }
      })

    case 'edit_project_name':
      return { ...state, edits: { ...state.edits, projectName: action.value.trim() || null } }

    case 'edit_summary':
      return { ...state, edits: { ...state.edits, summary: action.value.trim() || null } }

    case 'edit_section': {
      const sections = { ...state.edits.sections }
      if (action.value === null || action.value.trim() === '') delete sections[action.key]
      else sections[action.key] = action.value.trim()
      return { ...state, edits: { ...state.edits, sections } }
    }

    case 'toggle_check':
      return withReview(state, {
        deliverables: review.deliverables.map((d) => (d.id === action.id ? { ...d, done: !d.done } : d)),
      })

    case 'edit_check':
      if (!action.text.trim()) return reviewReducer(state, { type: 'remove_check', id: action.id })
      return withReview(state, {
        deliverables: review.deliverables.map((d) =>
          d.id === action.id ? { ...d, text: action.text.trim(), source: 'freelancer' } : d,
        ),
      })

    case 'add_check':
      if (!action.text.trim()) return state
      return withReview(state, {
        deliverables: [...review.deliverables, { id: newId('d'), text: action.text.trim(), done: false, source: 'freelancer' }],
      })

    case 'remove_check':
      return withReview(state, { deliverables: review.deliverables.filter((d) => d.id !== action.id) })

    case 'edit_question':
      if (!action.text.trim()) return reviewReducer(state, { type: 'remove_question', id: action.id })
      return withReview(state, {
        questions: review.questions.map((q) => (q.id === action.id ? { ...q, text: action.text.trim() } : q)),
      })

    case 'move_question': {
      const sorted = [...review.questions].sort((a, b) => a.rank - b.rank)
      const from = sorted.findIndex((q) => q.id === action.id)
      const to = from + action.by
      if (from === -1 || to < 0 || to >= sorted.length) return state
      ;[sorted[from], sorted[to]] = [sorted[to], sorted[from]]
      return withReview(state, { questions: sorted.map((q, n) => ({ ...q, rank: n + 1 })) })
    }

    case 'to_shortlist': {
      // The shortlist is the first 8 OPEN questions: answered ones don't take a place (M2).
      const sorted = byRank(review.questions)
      const open = sorted.filter((q) => !isSettled(q, review))
      const from = open.findIndex((q) => q.id === action.id)
      if (from < SHORTLIST) return state
      const last = open[SHORTLIST - 1] // it becomes the 8th; the old 8th moves to "Other decisions"
      const [q] = sorted.splice(sorted.indexOf(open[from]), 1)
      sorted.splice(sorted.indexOf(last), 0, q)
      return withReview(state, { questions: sorted.map((x, n) => ({ ...x, rank: n + 1 })) })
    }

    case 'add_followups': {
      // Never a duplicate: a decision the review already has (open or answered) is not added again.
      const have = new Set(review.items.map((i) => i.decision).filter(Boolean))
      const items = action.items.filter((i) => i.decision && !have.has(i.decision) && i.label !== 'confirmed')
      const ids = new Set(items.map((i) => i.id))
      const asked = new Set(review.questions.map((q) => q.id))
      const added = action.questions.filter((q) => q.item_id && ids.has(q.item_id) && !asked.has(q.id))
      if (items.length === 0) return state
      const sorted = byRank(review.questions)
      const at = sorted.findIndex((q) => q.id === action.questionId) + 1 || sorted.length
      sorted.splice(at, 0, ...added)
      return withReview(state, {
        items: [...review.items, ...items],
        questions: sorted.map((x, n) => ({ ...x, rank: n + 1 })),
      })
    }

    case 'remove_question': {
      const rest = [...review.questions].sort((a, b) => a.rank - b.rank).filter((q) => q.id !== action.id)
      return withReview(state, { questions: rest.map((q, n) => ({ ...q, rank: n + 1 })) })
    }

    case 'accept_answer': {
      // M1c: an accepted answer to a conflict's question settles that conflict, by the client.
      const next = acceptAnswer(state, action)
      const cid = review.questions.find((q) => q.id === action.questionId)?.conflict_id
      if (!cid) return next
      const text = action.text.trim()
      return updateConflict(next, cid, (c) => ({
        ...c,
        status: 'resolved',
        resolution: text,
        resolved_by: 'client',
        resolved_at: action.answeredAt,
        history: [...c.history, { at: action.answeredAt, action: 'resolved', by: 'client', note: text }],
      }))
    }

    case 'undo_answer': {
      const next = undoAnswer(state, action)
      const cid = review.questions.find((q) => q.id === action.questionId)?.conflict_id
      const c = (review.conflicts ?? []).find((x) => x.id === cid)
      if (!c || c.resolved_by !== 'client') return next
      return reopen(next, c.id, action.at ?? new Date().toISOString(), 'The client’s answer was taken back')
    }

    case 'resolve_conflict':
      // The freelancer decides: recorded as their decision (a freelancer assumption), never as the client's.
      if (!action.resolution.trim()) return state
      return updateConflict(state, action.id, (c) => ({
        ...c,
        status: 'resolved',
        resolution: action.resolution.trim(),
        resolved_by: 'freelancer',
        resolved_at: action.at,
        history: [...c.history, { at: action.at, action: 'resolved', by: 'freelancer', note: action.resolution.trim() }],
      }))

    case 'dismiss_conflict':
      return updateConflict(state, action.id, (c) => ({
        ...c,
        status: 'dismissed',
        resolution: null,
        resolved_by: 'freelancer',
        resolved_at: action.at,
        history: [...c.history, { at: action.at, action: 'dismissed', by: 'freelancer', note: action.note.trim() }],
      }))

    case 'reopen_conflict':
      return reopen(state, action.id, action.at, '')

    case 'add_question':
      if (!action.text.trim()) return state
      return withReview(state, {
        questions: [
          ...review.questions,
          {
            id: newId('q'),
            rank: review.questions.length + 1,
            text: action.text.trim(),
            why_it_matters: 'Added by you',
            options: [],
            blocks: [],
            item_id: null,
            basis: 'freelancer',
            trace: 'Added by you',
          },
        ],
      })
    default:
      return state // the proposal and plan actions, handled above
  }
}
