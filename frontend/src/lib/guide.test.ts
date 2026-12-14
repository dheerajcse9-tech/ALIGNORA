import { findPicture } from './pictureSamples'
import { describe, expect, it } from 'vitest'
import {
  EMPTY_PROGRESS,
  FEATURE_GROUPS,
  QUICK_DEMO,
  SCENARIOS,
  STEPS,
  parseProgress,
  stepsPercent,
  toggleDone,
  totalMinutes,
  viewFromHash,
} from './guide'
import { GUIDE_SAMPLES, SAMPLES, sampleText } from './samples'

// The app's own source, as text: lets us check that every button the guide names really exists on screen.
const SOURCE = Object.entries(
  import.meta.glob(['../**/*.tsx', '../**/*.ts', '!../**/*.test.ts', '!../**/guide.ts', '!../**/Guide.tsx'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>,
)
  .map(([, text]) => text)
  .join('\n')

describe('demo guide progress (FR-34)', () => {
  it('starts empty and survives broken or edited storage', () => {
    expect(parseProgress(null)).toEqual(EMPTY_PROGRESS)
    expect(parseProgress('not json')).toEqual(EMPTY_PROGRESS)
    expect(parseProgress('42')).toEqual(EMPTY_PROGRESS)
    expect(parseProgress('{"steps":"step-1"}')).toEqual(EMPTY_PROGRESS)
    expect(parseProgress('{"steps":["step-1","step-1","step-99",3],"scenarios":["vague","nope"]}')).toEqual({
      steps: ['step-1'],
      scenarios: ['vague'],
    })
  })

  it('ticks and unticks a step or a scenario', () => {
    const one = toggleDone(EMPTY_PROGRESS, 'steps', 'step-2')
    expect(one.steps).toEqual(['step-2'])
    expect(toggleDone(one, 'steps', 'step-2').steps).toEqual([])
    expect(toggleDone(one, 'scenarios', 'change')).toEqual({ steps: ['step-2'], scenarios: ['change'] })
    expect(EMPTY_PROGRESS.steps).toEqual([]) // never mutated
  })

  it('reports progress as a share of the 14 steps', () => {
    expect(stepsPercent(EMPTY_PROGRESS)).toBe(0)
    expect(stepsPercent({ steps: STEPS.map((s) => s.id), scenarios: [] })).toBe(100)
    expect(stepsPercent({ steps: ['step-1', 'step-2', 'step-3'], scenarios: [] })).toBe(21)
  })

  it('picks the view from the address, and falls back to the overview', () => {
    expect(viewFromHash('#step-4')).toBe('step-4')
    expect(viewFromHash('#explore')).toBe('explore')
    expect(viewFromHash('')).toBe('start')
    expect(viewFromHash('#step-42')).toBe('start')
  })
})

describe('demo guide content stays true to the app (FR-34)', () => {
  it('has 14 numbered steps with unique ids, and a 5-minute quick demo of real steps', () => {
    expect(STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14])
    expect(new Set(STEPS.map((s) => s.id)).size).toBe(STEPS.length)
    expect(QUICK_DEMO.reduce((m, q) => m + q.minutes, 0)).toBe(5)
    for (const q of QUICK_DEMO) expect(STEPS.some((s) => s.id === q.step)).toBe(true)
    expect(totalMinutes()).toBeGreaterThan(20)
  })

  it('only the client-link steps need an account', () => {
    expect(STEPS.filter((s) => s.account).map((s) => s.id)).toEqual(['step-12', 'step-13', 'step-14'])
    expect(SCENARIOS.filter((s) => s.account).map((s) => s.id)).toEqual(['clarify'])
  })

  it('every sample and every "Try it" link points at something that exists', () => {
    const ids = [...SAMPLES, ...GUIDE_SAMPLES].map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length) // guide samples never shadow the home-page ones
    const routes = /^\/(new|login|dashboard)?(\?sample=[\w-]+)?$/
    for (const step of STEPS) {
      if (step.sample) expect(sampleText(step.sample)).not.toBe('')
      for (const t of step.tryIt) {
        expect(t.to).toMatch(routes)
        const sample = new URLSearchParams(t.to.split('?')[1] ?? '').get('sample')
        if (sample) expect(sampleText(sample) || findPicture(sample)?.id, t.to).toBeTruthy() // text or picture sample
      }
    }
    for (const s of SCENARIOS) if (s.sample) expect(sampleText(s.sample)).not.toBe('')
    for (const s of GUIDE_SAMPLES) expect(s.text.length).toBeLessThan(15000)
    expect(sampleText('nope')).toBe('')
    expect(sampleText(null)).toBe('')
    expect(sampleText('cafe')).toBe(SAMPLES[0].text) // the home page's samples still work
  })

  it('every button or label the guide quotes really exists in the app', () => {
    const labels = [
      'Review request',
      'Auto-detect',
      'Show evidence',
      'Change label',
      'Verified by 2 models',
      'Freelancer assumption',
      'Don’t quote yet',
      'Save to my work',
      'Copy brief',
      'Ask these first',
      'Other decisions to clarify',
      'Move to the shortlist',
      'Add your own question',
      'Why I’m asking',
      'Follow-up decisions',
      'Conflicting statements',
      'Change of plan',
      'Not settled',
      'Proven by the client’s own words',
      'Possible clash the AI noticed',
      'I’ve decided…',
      'Not a conflict',
      'Reopen',
      'Create a link for',
      'Copy link',
      'Cancel link',
      'Send my answers',
      'Not sure yet',
      'Accept into the brief',
      'Reject',
      'Ask for clarification',
      'Ask again',
      'Send to the client',
      'Clarification requested',
      'Superseded',
      'Reload the questions',
      'Add a deliverable',
      'Waking up the server',
      // Round 3 steps
      'Add images',
      'Demo chat screenshot',
      'Demo website to copy',
      'Try a made-up WhatsApp chat',
      'Import WhatsApp chat',
      'Who is the client?',
      'Documents',
      'Project Scope Document',
      'Copy as Markdown',
      'Download PDF',
      'Save as v',
      'Use example rates',
      'Priced once decided',
      'Set up with the work above, at no extra cost',
      'Way of working',
      'Add this plan to the SRS',
      'ALIGNORA suggestion',
      'Opens as:',
      'Send for acceptance',
      'I accept this scope',
      'Scope locked:',
      'Check against the accepted scope',
    ]
    const missing = labels.filter((l) => !SOURCE.includes(l))
    expect(missing).toEqual([])
  })

  it('marks planned work as coming later, never as available', () => {
    const all = FEATURE_GROUPS.flatMap((g) => g.features)
    const later = all.filter((f) => f.status === 'later').map((f) => f.name)
    const available = all.filter((f) => f.status === 'available').map((f) => f.name)
    expect(available.some((n) => /short chat/.test(n))).toBe(true) // built in Round 3 (FR-39)
    // 12 Dec (FR-24, FR-44): emails and the date reader are built
    expect(available.some((n) => /^Emails/.test(n))).toBe(true)
    expect(available.some((n) => /^Date reader/.test(n))).toBe(true)
    // 12 Dec (FR-43): plans and payments in Razorpay test mode are built
    expect(available.some((n) => /Razorpay in test mode/.test(n))).toBe(true)
    expect(later.every((n) => !/Teams|^Emails/.test(n))).toBe(true)
    // 12 Dec (FR-22): teams are built
    expect(available.some((n) => /Teams and shared projects/.test(n))).toBe(true)
    // 12 Dec (FR-18): WhatsApp chat import is built
    expect(available.some((n) => /WhatsApp chat export/.test(n))).toBe(true)
    // Round 3 step 3 (FR-40) is built: the guide must say so
    expect(available.some((n) => /Scope Document.*SRS.*PDF/.test(n))).toBe(true)
    // Round 3 step 4 (FR-41) is built: proposal, lock and change requests
    expect(available.some((n) => /rate card/.test(n))).toBe(true)
    expect(available.some((n) => /locked/.test(n))).toBe(true)
    expect(available.some((n) => /change requests/.test(n))).toBe(true)
    // Round 3 step 5 (FR-42) is built: the Plan tab
    expect(available.some((n) => /delivery plan/.test(n))).toBe(true)
  })
})
