import { describe, expect, it, vi } from 'vitest'
import { afterReply, beginChat, CHAT_TEXT, isLanguage, LANGUAGES, optionsNow, replyText, say, type ChatFollowUp, type ChatStart } from './chat'
import { mockReview } from './mockReview'
import { questionsToMarkdownIn } from './markdown'
import { splitForReview } from './questions'
import { clientUrl } from './clientForm'
import { reviewReducer } from '../state/reviewReducer'
import type { ReviewState } from '../types'

const start = (language: ChatStart['language'] = 'hi'): ChatStart => ({
  language,
  translated: language !== 'en',
  version: 1,
  freelancer: 'Asha',
  project_name: 'Café website',
  questions: [
    {
      id: 'q1',
      text: language === 'en' ? 'When do you need it?' : 'आपको यह कब चाहिए?',
      original: 'When do you need it?',
      options: [{ value: 'Within 1 week', label: '1 हफ़्ते में' }],
    },
    { id: 'q2', text: 'Which pages?', original: 'Which pages?', options: [], follow_up_to: { question: 'Pages?', your_answer: 'home' } },
  ],
})

const followUp: ChatFollowUp = {
  kind: 'vague',
  text: 'जब आप “जल्दी” कहते हैं…',
  word: 'जल्दी',
  options: [{ value: '2–3 weeks', label: '2–3 हफ़्ते' }],
  use_question_options: false,
}

describe('Clarify Chat (FR-39)', () => {
  it('has every line of the chat in every language, with the same blanks', () => {
    for (const [key, lines] of Object.entries(CHAT_TEXT)) {
      const blanks = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()
      for (const l of LANGUAGES) {
        if (key !== 'inEnglish') expect(lines[l.id], `${key} ${l.id}`).not.toBe('')
        expect(blanks(lines[l.id]), `${key} ${l.id}`).toBe(blanks(lines.en))
      }
    }
    expect(say('progress', 'te', { n: 2, total: 5 })).toBe('ప్రశ్న 2 / 5')
  })

  it('opens with a hello, how to answer and the first question, with the English beside a translation', () => {
    const s = beginChat(start())
    expect(s.bubbles.map((b) => b.from)).toEqual(['bot', 'bot', 'bot'])
    expect(s.bubbles[0].text).toContain('Asha')
    expect(s.bubbles[0].text).toContain('2')
    expect(s.bubbles[2]).toMatchObject({ text: 'आपको यह कब चाहिए?', english: 'अंग्रेज़ी में: When do you need it?' })
    expect(beginChat(start('en')).bubbles[2].english).toBeUndefined()
    const none = beginChat({ ...start(), questions: [] })
    expect(none.done).toBe(true)
  })

  it('asks the server’s follow-up once, then moves on; a follow-up’s reply never brings another', () => {
    const s0 = beginChat(start())
    const s1 = afterReply(s0, start(), 'जल्दी', followUp)
    expect(s1.index).toBe(0)
    expect(s1.bubbles.slice(-2)).toEqual([{ from: 'client', text: 'जल्दी' }, { from: 'bot', text: followUp.text }])
    expect(optionsNow(s1, start())).toEqual(followUp.options)
    const s2 = afterReply(s1, start(), '2–3 हफ़्ते', followUp)
    expect(s2.followUp).toBeNull()
    expect(s2.index).toBe(1)
    expect(s2.bubbles.at(-1)?.note).toContain('“home”') // a follow-up question shows the earlier answer
    const s3 = afterReply(s2, start(), '(छोड़ दिया)', null)
    expect(s3.done).toBe(true)
    expect(s3.bubbles.at(-1)?.text).toBe('धन्यवाद! आपके जवाब Asha को भेज दिए गए।')
  })

  it('an answer with no decision gets the question’s own options again', () => {
    const s1 = afterReply(beginChat(start()), start(), 'ok', { ...followUp, kind: 'empty', options: [], use_question_options: true })
    expect(optionsNow(s1, start())).toEqual(start().questions[0].options)
  })

  it('shows the client’s reply as they gave it: tapped options in their language, then their words', () => {
    expect(replyText(['1 हफ़्ते में'], ' जल्दी ', false, 'hi')).toBe('1 हफ़्ते में, जल्दी')
    expect(replyText([], '', true, 'te')).toBe('ఇంకా తెలీదు')
    expect(replyText([], '', false, 'hinglish')).toBe('(skip kiya)')
  })
})

describe('Hinglish mode (FR-18)', () => {
  const review = mockReview('Hi! I need a modern website for my café, quickly pls. Budget is low. I will send the logo.')
  const state: ReviewState = { review, edits: { projectName: null, summary: null, sections: {} } }
  const shortlist = splitForReview(review).shortlist

  it('copies the questions in the client’s language, keeping English where a translation failed', () => {
    const [first, second] = shortlist
    const translated = [
      { id: first.id, text: 'Pehla sawaal?', options: first.options.map((o) => `${o} (H)`) },
      { id: second.id, text: 'Doosra sawaal?', options: ['only one'] }, // wrong number of options: English options
    ]
    const md = questionsToMarkdownIn(state, 'hinglish', translated)
    expect(md.split('\n')[0]).toContain('ke baare mein kuch chhote sawaal')
    expect(md).toContain('1. Pehla sawaal?')
    expect(md).toContain('2. Doosra sawaal?')
    if (second.options.length) expect(md).toContain(second.options.join(' / '))
    expect(md).toContain(`3. ${shortlist[2].text}`) // not translated: English
    expect(md.trim().endsWith('Chhote answers bhi perfect hain.')).toBe(true)
  })

  it('remembers the language in the review, English by default', () => {
    expect(state.clientLanguage).toBeUndefined()
    const hi = reviewReducer(state, { type: 'set_client_language', language: 'hi' })
    expect(hi.clientLanguage).toBe('hi')
    expect(reviewReducer(hi, { type: 'set_client_language', language: 'en' }).clientLanguage).toBeUndefined()
  })

  it('puts the language in the client link', () => {
    vi.stubGlobal('window', { location: { origin: 'https://alignora.test' } })
    expect(clientUrl('tok')).toMatch(/\/c\/tok$/)
    expect(clientUrl('tok', true, 'te')).toMatch(/\/c\/tok\?chat=1&lang=te$/)
    expect(clientUrl('tok', false, 'hinglish')).toMatch(/\/c\/tok\?lang=hinglish$/)
    expect(isLanguage('hi') && !isLanguage('fr') && !isLanguage(null)).toBe(true)
    vi.unstubAllGlobals()
  })

  it('has every new fixed line in every language', () => {
    for (const key of ['next', 'sendAll', 'tapMany', 'other', 'copyIntro', 'copyOptions', 'copyThanks'] as const)
      for (const l of LANGUAGES) expect(CHAT_TEXT[key][l.id].length).toBeGreaterThan(0)
  })
})
