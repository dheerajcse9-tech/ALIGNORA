import { describe, expect, it } from 'vitest'
import { defaultProjectType, orderedSamples, roleLine, shareOrder, tipsFor } from './profile'

const p = (over = {}) => ({ role: null, builds: [], sources: [], ...over })

describe('welcome answers shape the dashboard (FR-27)', () => {
  it('greets by role, and stays neutral when skipped', () => {
    expect(roleLine(p({ role: 'student' }))).toMatch(/what to ask/)
    expect(roleLine(null)).toMatch(/saved here/)
  })

  it('sets a default project type only for one clear kind', () => {
    expect(defaultProjectType(p({ builds: ['app'] }))).toBe('app')
    expect(defaultProjectType(p({ builds: ['app', 'website'] }))).toBe('auto')
    expect(defaultProjectType(p({ builds: ['other'] }))).toBe('auto')
    expect(defaultProjectType(null)).toBe('auto')
  })

  it('puts matching samples first', () => {
    expect(orderedSamples(p({ builds: ['app'] })).map((s) => s.id)).toEqual(['fest', 'cafe', 'store'])
    expect(orderedSamples(null).map((s) => s.id)).toEqual(['cafe', 'fest', 'store'])
  })

  it('gives at most 3 tips, role first', () => {
    const tips = tipsFor(p({ role: 'freelancer', sources: ['whatsapp', 'email', 'instagram'] }))
    expect(tips).toHaveLength(3)
    expect(tips[0].title).toBe('Before you quote')
    expect(tipsFor(null)).toEqual([])
  })

  it('orders the share buttons by where requests come from', () => {
    expect(shareOrder(p({ sources: ['instagram', 'email', 'whatsapp'] }))).toEqual(['email', 'whatsapp'])
    expect(shareOrder(p({ sources: ['whatsapp'] }))).toEqual(['whatsapp', 'email'])
    expect(shareOrder(null)).toEqual(['whatsapp', 'email'])
  })
})
