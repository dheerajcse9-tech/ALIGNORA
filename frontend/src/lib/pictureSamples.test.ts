import { describe, expect, it } from 'vitest'
import { FEATURED_PICTURES, PICTURE_SAMPLES, findPicture } from './pictureSamples'
import { LIBRARY } from './samples'

// the files in public/ (keys only: proves each one exists at build time)
const SERVED = Object.keys(import.meta.glob('../../public/{samples,demo}/*', { query: '?url', import: 'default' })).map((k) =>
  k.replace('../../public', ''),
)

describe('picture samples (FR-11, FR-37)', () => {
  it('has six made-up samples with unique ids that never clash with the text samples', () => {
    const ids = PICTURE_SAMPLES.map((s) => s.id)
    expect(ids).toHaveLength(6)
    expect(new Set(ids).size).toBe(6)
    for (const id of ids) expect(LIBRARY.some((s) => s.id === id)).toBe(false)
  })

  it('covers low, medium and high detail, and the featured three are one of each', () => {
    expect(new Set(PICTURE_SAMPLES.map((s) => s.detail))).toEqual(new Set(['low', 'medium', 'high']))
    expect(FEATURED_PICTURES.map((s) => s.detail)).toEqual(['low', 'medium', 'high'])
  })

  it('every file is served from this site as a PNG or JPEG the intake accepts; at most 5 images per sample', () => {
    for (const s of PICTURE_SAMPLES) {
      expect(s.files.length).toBeGreaterThan(0)
      expect(s.files.length).toBeLessThanOrEqual(5)
      for (const f of s.files) {
        expect(SERVED, f.path).toContain(f.path)
        expect(f.type === 'image/png' ? /\.png$/ : /\.jpe?g$/).toSatisfy((re: RegExp) => re.test(f.path))
        expect(['image/png', 'image/jpeg']).toContain(f.type)
        expect(f.name).toBe(f.path.split('/').pop())
      }
    }
  })

  it('labels describe the request and its test, never an expected result', () => {
    for (const s of PICTURE_SAMPLES) {
      expect(s.title && s.hint && s.kind && s.summary && s.tests).toBeTruthy()
      expect(s.tests).not.toMatch(/\b(will be|should be) (confirmed|unclear|missing)\b/i)
    }
    expect(findPicture('pic-restaurant')?.files).toHaveLength(2)
    expect(findPicture('nope')).toBeUndefined()
  })
})
