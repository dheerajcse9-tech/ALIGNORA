// FR-11: the Sample Library. These tests check the data, not what the AI will say about it.
import { describe, expect, it } from 'vitest'
import { MAX_CHARS } from './api'
import { PROJECT_TYPE_LABEL } from './categories'
import { orderedSamples } from './profile'
import {
  GUIDE_SAMPLES,
  LIBRARY,
  SAMPLES,
  SAMPLE_CATEGORIES,
  countWords,
  findSample,
  sampleText,
} from './samples'

describe('sample library', () => {
  it('has 15 samples: the original 3 kept word for word, plus 12 new ones', () => {
    expect(LIBRARY).toHaveLength(15)
    for (const s of SAMPLES) {
      const kept = findSample(s.id)
      expect(kept, s.id).toBeDefined()
      expect(kept!.text).toBe(s.text) // the demo data and browser checks match on this exact text
      expect(kept!.title).toBe(s.title)
      expect(kept!.original).toBe(true)
    }
    expect(LIBRARY.filter((s) => !s.original)).toHaveLength(12)
  })

  it('ids are unique across the library and the guide, and every id opens /new?sample=', () => {
    const ids = [...LIBRARY, ...GUIDE_SAMPLES].map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const s of LIBRARY) expect(sampleText(s.id)).toBe(s.text)
    for (const s of GUIDE_SAMPLES) expect(sampleText(s.id)).toBe(s.text) // the guide's links still work
    expect(findSample('nope')).toBeUndefined()
    expect(findSample(null)).toBeUndefined()
  })

  it('every sample has a project type the backend accepts, a category, and helpful text', () => {
    const types = Object.keys(PROJECT_TYPE_LABEL)
    const cats = SAMPLE_CATEGORIES.map((c) => c.id)
    for (const s of LIBRARY) {
      expect(types, s.id).toContain(s.projectType)
      expect(cats, s.id).toContain(s.category)
      expect(s.text.length, s.id).toBeGreaterThan(60)
      expect(s.text.length, s.id).toBeLessThan(MAX_CHARS)
      expect(s.summary.length, s.id).toBeGreaterThan(20)
      expect(s.tests.length, s.id).toBeGreaterThan(40)
      expect(s.text, s.id).not.toContain(s.tests) // the explanation is never part of the client's message
    }
  })

  it('covers every category, every detail level and every project type in use', () => {
    for (const c of SAMPLE_CATEGORIES) expect(LIBRARY.filter((s) => s.category === c.id).length, c.id).toBeGreaterThanOrEqual(2)
    for (const d of ['low', 'medium', 'high'] as const) expect(LIBRARY.some((s) => s.detail === d), d).toBe(true)
    expect(LIBRARY.filter((s) => s.detail === 'high').length).toBeGreaterThanOrEqual(3) // some need few questions
    for (const t of ['website', 'app', 'design'] as const) expect(LIBRARY.some((s) => s.projectType === t), t).toBe(true)
  })

  it('the requested samples are there with the right project type', () => {
    const want: Record<string, string> = {
      'lib-clothing': 'website',
      'lib-restaurant': 'website',
      'lib-portfolio': 'website',
      'lib-student-app': 'app',
      'lib-saas': 'website',
      'lib-food-app': 'app',
      'lib-hackathon': 'website',
      'lib-club': 'website',
      'lib-coaching': 'website',
      'lib-logo': 'design',
      'lib-telugu': 'website',
      'lib-change': 'website',
    }
    for (const [id, type] of Object.entries(want)) expect(findSample(id)?.projectType, id).toBe(type)
  })

  it('the featured three are the original samples, still ordered by the welcome answers', () => {
    const featured = orderedSamples({ role: null, builds: ['app'], sources: [] }).map((s) => findSample(s.id)!)
    expect(featured.map((s) => s.id)).toEqual(['fest', 'cafe', 'store'])
    expect(featured.every((s) => s.original)).toBe(true)
  })

  it('counts words for the counter under the box', () => {
    expect(countWords('')).toBe(0)
    expect(countWords('   \n ')).toBe(0)
    expect(countWords('Need a  website\nquickly')).toBe(4)
  })
})
