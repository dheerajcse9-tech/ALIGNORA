// FR-37 Smart Intake: the rules for images, checked without a browser or an AI.
import { describe, expect, it } from 'vitest'
import {
  buildParts,
  checkImage,
  checkIntake,
  cleanRead,
  joinParts,
  readNote,
  sentenceLabel,
  sourceGroups,
  type IntakeImage,
} from './intake'

const MB = 1024 * 1024
const img = (text: string, status: IntakeImage['status'] = 'done'): IntakeImage => ({
  id: text,
  name: 'x.png',
  url: '',
  status,
  progress: 1,
  text,
  confidence: 90,
  readBy: 'browser',
  note: null,
})

describe('checkImage', () => {
  it('accepts PNG, JPEG and WebP up to 5 MB, and at most 5 images', () => {
    expect(checkImage({ name: 'a.png', size: MB, type: 'image/png' }, 0)).toBeNull()
    expect(checkImage({ name: 'a.jpg', size: 5 * MB, type: 'image/jpeg' }, 4)).toBeNull()
    expect(checkImage({ name: 'a.webp', size: 10, type: 'image/webp' }, 0)).toBeNull()
    expect(checkImage({ name: 'six.png', size: 10, type: 'image/png' }, 5)).toMatch(/up to 5 images.*six\.png/)
    expect(checkImage({ name: 'big.png', size: 5 * MB + 1, type: 'image/png' }, 0)).toMatch(/larger than 5 MB/)
    expect(checkImage({ name: 'a.gif', size: 10, type: 'image/gif' }, 0)).toMatch(/not a PNG, JPEG or WebP/)
    expect(checkImage({ name: 'a.pdf', size: 10, type: 'application/pdf' }, 0)).toMatch(/not a PNG/)
    expect(checkImage({ name: 'e.png', size: 0, type: 'image/png' }, 0)).toMatch(/empty/)
  })
})

describe('reading results', () => {
  it('tidies spacing but never changes a word', () => {
    expect(cleanRead('  Hi pls  \n\n\n\nwebiste asap \n')).toBe('Hi pls\n\nwebiste asap')
  })

  it('gives a clear message for a blank or hard-to-read image, none for a clear one', () => {
    expect(readNote('', 0, 'browser')).toMatch(/No text found.*Read again with AI/)
    expect(readNote('  ', null, 'ai')).toMatch(/AI found no text/)
    expect(readNote('Need a shop', 35, 'browser')).toMatch(/Hard to read/)
    expect(readNote('Need a shop', 92, 'browser')).toBeNull()
    expect(readNote('Need a shop', null, 'ai')).toBeNull()
    expect(readNote('Budget is around £25,000', 91, 'browser')).toMatch(/can’t see “₹”/)
    expect(readNote('Budget is around £25,000', null, 'ai')).toBeNull() // the AI can read ₹ itself
  })
})

describe('building the request', () => {
  it('puts typed text first, then each image with text, labelled by its card number', () => {
    const parts = buildParts('Hi, see screenshots', [img('Need a shop'), img(''), img('Budget 20k')])
    expect(parts).toEqual([
      { label: null, text: 'Hi, see screenshots' },
      { label: 'Image 1', text: 'Need a shop' },
      { label: 'Image 3', text: 'Budget 20k' }, // image 2 was empty: numbers still match the cards
    ])
    expect(joinParts(parts)).toBe('Hi, see screenshots\n\nNeed a shop\n\nBudget 20k')
    expect(buildParts('  ', [img('Only image')])).toEqual([{ label: 'Image 1', text: 'Only image' }])
  })

  it('waits for images still being read and refuses an empty or too long request', () => {
    expect(checkIntake('Need app', [img('', 'reading')])).toMatch(/still being read/)
    expect(checkIntake('', [])).toMatch(/Paste a client request/)
    expect(checkIntake('', [img('')])).toMatch(/No text to review yet/)
    expect(checkIntake('', [img('Need a shop')])).toBeNull()
    expect(checkIntake('a'.repeat(9000), [img('b'.repeat(6000))])).toMatch(/with the images.*limit is 15,000/)
    expect(checkIntake('Need app', [])).toBeNull()
  })
})

describe('where each sentence came from', () => {
  const sentences = [
    { id: 'S1', text: 'Hi' },
    { id: 'S2', text: 'Need a shop', origin: 'Image 1' },
    { id: 'S3', text: 'with a blog', origin: 'Image 1' },
    { id: 'S4', text: 'Budget 20k', origin: 'Image 2' },
  ]

  it('groups neighbouring sentences by source, with “Image 2 · S4” style labels', () => {
    expect(sourceGroups(sentences).map((g) => g.label)).toEqual(['Typed message · S1', 'Image 1 · S2–S3', 'Image 2 · S4'])
    expect(sentenceLabel(sentences, 'S4')).toBe('Image 2 · S4')
    expect(sentenceLabel(sentences, 'S1')).toBe('S1')
  })
})
