// Readiness Score (FR-15): how many key decisions the CLIENT has settled.
// A freelancer assumption (FR-20) does not count: only the client's own words settle a decision.
import type { Category, Item } from '../types'
import { BLOCKING_CATEGORIES, KEY_CATEGORIES } from './categories'

export interface Readiness {
  settled: number
  total: number
  percent: number
  blocking: Category[] // blocking key decisions not yet settled
  assumptions: number // items the user decided on the client's behalf
}

// A follow-up decision (FR-28, e.g. payment methods) is a detail of a topic: answering it doesn't settle the topic.
export function isSettled(category: Category, items: Item[]): boolean {
  return items.some((i) => i.category === category && i.label === 'confirmed' && i.source === 'client' && !i.decision)
}

export function computeReadiness(items: Item[]): Readiness {
  const settled = KEY_CATEGORIES.filter((c) => isSettled(c, items)).length
  const total = KEY_CATEGORIES.length
  return {
    settled,
    total,
    percent: Math.round((settled / total) * 100),
    blocking: BLOCKING_CATEGORIES.filter((c) => !isSettled(c, items)),
    assumptions: items.filter((i) => i.source === 'freelancer').length,
  }
}
