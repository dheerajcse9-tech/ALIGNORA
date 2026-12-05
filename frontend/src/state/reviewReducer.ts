// All the edits a user can make on the Review screen (FR-9, FR-14, FR-20).
// A reducer is a pure function: (old state, action) → new state. No side effects, so it is easy to test.
import type { Item, Label, ProjectType, Review, ReviewState, SectionKey } from '../types'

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
  | { type: 'remove_question'; id: string }
  | { type: 'add_question'; text: string }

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

export function reviewReducer(state: ReviewState, action: Action): ReviewState {
  const { review } = state
  switch (action.type) {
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

    case 'remove_question': {
      const rest = [...review.questions].sort((a, b) => a.rank - b.rank).filter((q) => q.id !== action.id)
      return withReview(state, { questions: rest.map((q, n) => ({ ...q, rank: n + 1 })) })
    }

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
          },
        ],
      })
  }
}
