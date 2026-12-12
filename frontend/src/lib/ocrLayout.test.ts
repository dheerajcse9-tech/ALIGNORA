import { describe, expect, it } from 'vitest'
import { moneyDoubt, type OcrLine, type OcrWord, tidyLines } from './ocrLayout'

// A line of words as the reader gives it: "word" is 33 px tall, "word@23" is 23 px, "word%0" has 0% confidence.
function line(text: string, y: number, x = 56): OcrLine {
  const words: OcrWord[] = text.split(' ').map((raw) => {
    const m = /^(.*?)(?:@(\d+))?(?:%(\d+))?$/.exec(raw)!
    return { text: m[1], height: m[2] ? Number(m[2]) : 33, confidence: m[3] ? Number(m[3]) : 95 }
  })
  return { words, x0: x, y0: y, x1: x + 700, y1: y + 42 }
}

describe('tidyLines (FR-37: the reader’s lines made into clean text)', () => {
  it('puts a wrapped chat bubble back on one line and drops the small time, am/pm and ticks', () => {
    const text = tidyLines([
      line('Hi, I run a', 0),
      line('small bakery called Sweet', 51),
      line('Crumbs. 10:12@23 am@18', 102),
      line('I need a website', 200),
      line('in mind? 10:14@23 am@18 vv@16', 251),
    ])
    expect(text).toBe('Hi, I run a small bakery called Sweet Crumbs.\nI need a website in mind?')
  })

  it('keeps a time the client wrote, which is as big as the other words', () => {
    const text = tidyLines([line('Can we talk tomorrow at', 0), line('10:30 am? 10:16@23 am@18', 51), line('Yes, 10:30 works for me.', 200)])
    expect(text).toBe('Can we talk tomorrow at 10:30 am?\nYes, 10:30 works for me.')
  })

  it('a message time ends the bubble: the next bubble starts a new line even when close', () => {
    expect(tidyLines([line('First message', 0), line('10:12@23 am@18', 45), line('second message', 90)])).toBe(
      'First message\nsecond message',
    )
  })

  it('starts a new line after a big gap or a different left edge', () => {
    expect(tidyLines([line('one bubble', 0), line('another bubble', 120)])).toBe('one bubble\nanother bubble')
    expect(tidyLines([line('their bubble', 0), line('my reply', 51, 400)])).toBe('their bubble\nmy reply')
  })

  it('leaves out the phone’s status bar and chat-app labels, but not a sentence that starts with one', () => {
    const text = tidyLines([
      line('9:41 4G A 86%', 0),
      line('online', 100),
      line('Today', 200),
      line('Today we need the site', 300),
      line('Message', 400),
    ])
    expect(text).toBe('Today we need the site')
  })

  it('reads a lone "|" as the word "I", joins a broken "e-" word and removes bullets', () => {
    expect(tidyLines([line('| need an e-', 0), line('commerce site', 51)])).toBe('I need an e-commerce site')
    expect(tidyLines([line('» App for gym members', 0), line('* Members book slots', 120)])).toBe(
      'App for gym members\nMembers book slots',
    )
  })

  it('drops emojis read as letters after a finished sentence, never a real last word', () => {
    expect(tidyLines([line('not too costly. A,@47 A,@47', 0)])).toBe('not too costly.')
    expect(tidyLines([line('Yes, works for me. 1;%0 0%20', 0)])).toBe('Yes, works for me.')
    expect(tidyLines([line('Call me at 5', 0)])).toBe('Call me at 5')
    expect(tidyLines([line('Pay by UP', 0)])).toBe('Pay by UP')
  })

  it('drops a time a photo misread ("10°15"), still only when it is small', () => {
    expect(tidyLines([line('new branch opening. 10°15@23 am@18', 0), line('Also pls add', 51)])).toBe(
      'new branch opening.\nAlso pls add',
    )
  })

  it('changes nothing in a plain note: every word stays as read', () => {
    const plain = ['Budget kam hai, around 60,000', 'Jaldi chahiye, Diwali se pehle launch']
    expect(tidyLines(plain.map((t, n) => line(t, n * 120)))).toBe(plain.join('\n'))
  })
})

describe('moneyDoubt', () => {
  it('flags an amount whose "₹" was misread or dropped (no confidence), not a clear number', () => {
    expect(moneyDoubt([line('Budget is around 25,000.%0', 0)])).toBe(true)
    expect(moneyDoubt([line('Budget is around ¥25,000', 0)])).toBe(true)
    expect(moneyDoubt([line('Budget is around %25,000', 0)])).toBe(true)
    expect(moneyDoubt([line('Budget is 25,000 and live by 2027', 0)])).toBe(false)
  })
})
