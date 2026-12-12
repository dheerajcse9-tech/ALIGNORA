import { describe, expect, it } from 'vitest'
import { dayLabel, fitFrom, parseChat, senderDays, senderText, unzipChat } from './whatsapp'

// Made-up chats in the two formats WhatsApp writes (with its invisible marks), not real people.
const ANDROID = [
  '12/12/26, 9:58 am - Messages and calls are end-to-end encrypted. Only people in this chat can read them.',
  '12/12/26, 10:00 am - Ravi Kumar: Hi! I need a website for my bakery',
  'with an order form',
  '12/12/26, 10:01 am - Asha: Sure, what pages do you need?',
  '12/12/26, 10:03 am - Ravi Kumar: <Media omitted>',
  '13/12/26, 6:15 pm - Ravi Kumar: Home, menu and contact. Budget 25k <This message was edited>',
  '13/12/26, 6:16 pm - Ravi Kumar: This message was deleted',
  '13/12/26, 6:20 pm - Asha changed the group description',
].join('\n')

const IPHONE = [
  '‎[05/01/27, 10:30:15 AM] Meera: ‎Messages and calls are end-to-end encrypted.',
  '[05/01/27, 10:30:40 AM] Meera: Need an app for my gym',
  '‎[05/01/27, 10:31:02 AM] Meera: ‎image omitted',
  '[06/01/27, 8:02:11 PM] Dev: Which phones?',
  '[06/01/27, 8:05:00 PM] Meera: Android first',
].join('\r\n')

describe('parseChat', () => {
  it('reads Android exports: senders, multi-line messages, notices and placeholders left out', () => {
    const chat = parseChat(ANDROID)
    expect(chat.messages.map((m) => [m.day, m.sender, m.text])).toEqual([
      ['2026-12-12', 'Ravi Kumar', 'Hi! I need a website for my bakery\nwith an order form'],
      ['2026-12-12', 'Asha', 'Sure, what pages do you need?'],
      ['2026-12-13', 'Ravi Kumar', 'Home, menu and contact. Budget 25k'],
    ])
    expect(chat.senders.map((s) => [s.name, s.count])).toEqual([
      ['Ravi Kumar', 2],
      ['Asha', 1],
    ])
  })

  it('reads iPhone exports with seconds, brackets and invisible marks', () => {
    const chat = parseChat(IPHONE)
    expect(senderText(chat.messages, 'Meera')).toBe('Need an app for my gym\nAndroid first')
    expect(senderDays(chat.messages, 'Meera')).toEqual(['2027-01-05', '2027-01-06'])
  })

  it('works out month-first dates from the file itself', () => {
    const us = '12/25/26, 9:00 PM - Sam: Need a logo\n12/26/26, 9:00 PM - Sam: Blue please'
    expect(senderDays(parseChat(us).messages, 'Sam')).toEqual(['2026-12-25', '2026-12-26'])
    const day = '25/12/2026, 21:00 - Sam: Need a logo' // 24-hour clock and four-digit year
    expect(parseChat(day).messages[0].day).toBe('2026-12-25')
  })

  it('never changes the words, and text that is not a chat gives no messages', () => {
    const chat = parseChat('12/12/26, 10:00 am - Ravi: Website chahiye jaldi, 2 din me!!  ')
    expect(chat.messages[0].text).toBe('Website chahiye jaldi, 2 din me!!')
    expect(parseChat('Just a pasted email.\nNo dates here.').messages).toEqual([])
  })
})

describe('long chats', () => {
  const lines = ['01/12/26, 10:00 am - C: ' + 'a'.repeat(50), '02/12/26, 10:00 am - C: ' + 'b'.repeat(50), '03/12/26, 10:00 am - C: ' + 'c'.repeat(50)]
  const msgs = parseChat(lines.join('\n')).messages

  it('keeps the newest days that fit', () => {
    expect(fitFrom(msgs, 'C', 1000)).toBe('2026-12-01')
    expect(fitFrom(msgs, 'C', 110)).toBe('2026-12-02')
    expect(senderText(msgs, 'C', '2026-12-02')).toBe('b'.repeat(50) + '\n' + 'c'.repeat(50))
    expect(fitFrom(msgs, 'C', 10)).toBe('2026-12-03') // even the newest day is too long: the user shortens it
  })

  it('labels days', () => {
    expect(dayLabel('2026-12-03')).toBe('3 Dec 2026')
    expect(dayLabel('')).toBe('Unknown date')
  })
})

// A zip file made by hand: local header + data, central directory, end record.
async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([new Uint8Array(data)]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

async function zip(name: string, data: Uint8Array, method: 0 | 8): Promise<Uint8Array> {
  const body = method === 8 ? await deflate(data) : data
  const n = new TextEncoder().encode(name)
  const local = new Uint8Array(30 + n.length)
  const lv = new DataView(local.buffer)
  lv.setUint32(0, 0x04034b50, true)
  lv.setUint16(8, method, true)
  lv.setUint32(18, body.length, true)
  lv.setUint32(22, data.length, true)
  lv.setUint16(26, n.length, true)
  local.set(n, 30)
  const central = new Uint8Array(46 + n.length)
  const cv = new DataView(central.buffer)
  cv.setUint32(0, 0x02014b50, true)
  cv.setUint16(10, method, true)
  cv.setUint32(20, body.length, true)
  cv.setUint32(24, data.length, true)
  cv.setUint16(28, n.length, true)
  cv.setUint32(42, 0, true)
  central.set(n, 46)
  const end = new Uint8Array(22)
  const ev = new DataView(end.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(8, 1, true)
  ev.setUint16(10, 1, true)
  ev.setUint32(12, central.length, true)
  ev.setUint32(16, local.length + body.length, true)
  const out = new Uint8Array(local.length + body.length + central.length + end.length)
  out.set(local, 0)
  out.set(body, local.length)
  out.set(central, local.length + body.length)
  out.set(end, local.length + body.length + central.length)
  return out
}

describe('unzipChat', () => {
  const text = new TextEncoder().encode(IPHONE)
  it('opens packed and stored zips', async () => {
    expect(await unzipChat(await zip('_chat.txt', text, 8))).toBe(IPHONE)
    expect(await unzipChat(await zip('_chat.txt', text, 0))).toBe(IPHONE)
  })
  it('says clearly when there is no chat inside', async () => {
    await expect(unzipChat(await zip('photo.jpg', text, 0))).rejects.toThrow('No chat text file')
    await expect(unzipChat(new Uint8Array([0x50, 0x4b, 1, 2]))).rejects.toThrow('broken')
  })
})
