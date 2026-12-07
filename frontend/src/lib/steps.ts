// FR-26: what each step of the pipeline is, in plain words (deck slide 21).
import type { Step, StepId } from '../types'

export interface StepInfo {
  name: string
  role: string
  ai: boolean // an AI model does this step; otherwise it is plain code
}

export const STEP_ORDER: StepId[] = ['privacy', 'extractor', 'referee', 'gaps', 'checker', 'questions', 'brief']

export const STEP_INFO: Record<StepId, StepInfo> = {
  privacy: { name: 'Privacy shield', role: 'Hides phone numbers and emails, numbers every sentence', ai: false },
  extractor: { name: 'Extractor AI', role: 'Reads the message and lists each point with the client’s exact words', ai: true },
  referee: { name: 'Code Referee', role: 'Rejects any point whose quote is not really in the message', ai: false },
  gaps: { name: 'Gap checker', role: 'Finds the decisions the client never mentioned', ai: false },
  checker: { name: 'Checker AI', role: 'A second AI, from another company, double-checks every Confirmed point', ai: true },
  questions: { name: 'Question AI', role: 'Writes a plain question for everything still open', ai: true },
  brief: { name: 'Brief builder', role: 'Builds the brief from Confirmed points only, and ranks the questions', ai: false },
}

/** The latest state of each step, from the events received so far. */
export function latestSteps(events: Step[]): Partial<Record<StepId, Step>> {
  const out: Partial<Record<StepId, Step>> = {}
  for (const e of events) out[e.id] = e
  return out
}

/** A finished review's recorded steps, as the events the live view would have received. */
export function replayEvents(steps: Step[]): Step[] {
  return steps.flatMap((s) => (s.status === 'skipped' ? [s] : [{ ...s, status: 'working' as const, detail: '' }, s]))
}
