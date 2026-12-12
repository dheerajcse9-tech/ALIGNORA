// FR-37 Smart Intake: the rules for images, checked without a browser or an AI.
import { describe, expect, it } from 'vitest'
import {
  buildParts,
  checkImage,
  checkIntake,
  cleanRead,
  joinParts,
  readNote,
  aiSize,
  buildReferences,
  looksLikeDesign,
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
  kind: 'message',
  design: null,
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
    expect(readNote('', 0, 'browser')).toMatch(/No text found.*Understand with AI/)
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

describe('design examples (a website or app the client wants theirs to look like)', () => {
  const design = { what: 'Home page of a clothing store', sections: ['Top menu'], style: ['White and orange'], elements: ['Search'], words: 'SUMMER SALE' }
  const example: IntakeImage = { ...img('SUMMER SALE\nShop now'), readBy: 'ai', kind: 'design', design }

  it('never puts the example’s words into the client’s message, but sends it as a reference with its card number', () => {
    expect(buildParts('Make my site like this', [img('Need a shop'), example])).toEqual([
      { label: null, text: 'Make my site like this' },
      { label: 'Image 1', text: 'Need a shop' },
    ])
    expect(buildReferences([img('Need a shop'), example])).toEqual([{ ...design, label: 'Image 2' }])
    // switched back to a message: its words are the client's again, and it is no longer a reference
    const asMessage = { ...example, kind: 'message' as const }
    expect(buildParts('', [asMessage])).toEqual([{ label: 'Image 1', text: 'SUMMER SALE\nShop now' }])
    expect(buildReferences([asMessage])).toEqual([])
  })

  it('needs some words from the client besides the example', () => {
    expect(checkIntake('', [example])).toMatch(/what the client wrote about the example/)
    expect(checkIntake('make it like this', [example])).toBeNull()
  })

  it('suggests “Understand with AI” for text that looks like a website screen, not for a chat', () => {
    // what the device really read from a shop's home page, and from two chat screenshots (12 Dec)
    const shop =
      'LOOMHOUSE Newin Women Men Sale Account Cart (2)\nSummer Collection\nLight cotton for warm days. Up to 40% off.\nBest sellers\nAl Dresses Kutas Under 999\nLinen Dress Cotton Kurta Printed Top Wide Pants 1,499 899 699 1,199\nFree shipping above 999 Subscribe to our newsletter WhatsApp us'
    expect(looksLikeDesign(shop)).toBe(true)
    expect(looksLikeDesign('Home\nShop\nNew Arrivals\nSale\nSearch\n₹1,299\nAdd to Cart\nSign In\nOrders\nHelp\nContact Us\nTrack Order')).toBe(true)
    const chat =
      'Priya (client)\nHil I need a website for my bakery\nCustomers should order cakes online and pay by UPI\n14tam\nBudget is around £25,000\nCall me on 98765 43210 for details'
    expect(looksLikeDesign(chat)).toBe(false)
    expect(looksLikeDesign('Hi! I need a website for my bakery\nCustomers should order cakes online and pay by UPI\nBudget is around 25,000\nNeed it before Diwali pls, call 98765 43210')).toBe(false)
    expect(looksLikeDesign('Home\nShop')).toBe(false) // too little to tell
  })
})

describe('images sent to the AI are made smaller', () => {
  it('keeps the shape, never enlarges, and caps the long side at 1600 px', () => {
    expect(aiSize(1280, 860)).toEqual({ width: 1280, height: 860 })
    expect(aiSize(2560, 1720)).toEqual({ width: 1600, height: 1075 })
    expect(aiSize(1080, 2400)).toEqual({ width: 720, height: 1600 }) // a tall phone screenshot
  })
})

describe('WhatsApp chat as a part (FR-18)', () => {
  it('comes after the typed message and before the images, with its own label', () => {
    const parts = buildParts('See the chat', [{ text: 'Budget 20k', kind: 'message' }], 'Need a website\nWith a menu')
    expect(parts.map((p) => p.label)).toEqual([null, 'WhatsApp chat', 'Image 1'])
    expect(buildParts('', [], '   ')).toEqual([])
  })
  it('counts the chat in the length limit', () => {
    expect(checkIntake('', [], 'x'.repeat(16000))).toMatch(/with the chat/)
    expect(checkIntake('', [], 'Need a website')).toBeNull()
  })
})
