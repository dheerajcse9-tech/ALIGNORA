// FR-39 Clarify Chat: the client answers the freelancer's questions in a short chat, in their language.
// Mirrors backend/app/chat.py. The server decides follow-ups (code rules) and saves every reply word for word;
// this file holds the fixed words of the chat (no AI) and the pure steps of the conversation, unit-tested.
import { apiCall } from './api'

export type ChatLanguage = 'en' | 'hi' | 'te' | 'hinglish'

export const LANGUAGES: { id: ChatLanguage; name: string; english: string }[] = [
  { id: 'en', name: 'English', english: 'English' },
  { id: 'hi', name: 'हिन्दी', english: 'Hindi' },
  { id: 'te', name: 'తెలుగు', english: 'Telugu' },
  { id: 'hinglish', name: 'Hinglish', english: 'Hinglish' },
]

export interface ChatOption {
  value: string // saved: the freelancer's own words
  label: string // shown: in the client's language
}

export interface ChatQuestion {
  id: string
  text: string // in the client's language
  original: string // the freelancer's words in English, always shown too
  options: ChatOption[]
  follow_up_to?: { question: string; your_answer: string } | null
}

export interface ChatStart {
  language: ChatLanguage
  translated: boolean
  version: number
  freelancer: string
  project_name: string
  questions: ChatQuestion[]
}

export interface ChatFollowUp {
  kind: 'vague' | 'more' | 'empty'
  text: string
  word: string | null
  options: ChatOption[]
  use_question_options: boolean
}

export interface ChatReply {
  version: number
  question_id: string
  reply: string
  choices: string[]
  not_sure: boolean
  follow_up: boolean
  language: ChatLanguage
}

const path = (token: string, step: string) => `/api/c/${encodeURIComponent(token)}/chat/${step}`
const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

export const chatApi = {
  start: (token: string, language: ChatLanguage) => apiCall<ChatStart>(path(token, 'start'), post({ language })),
  reply: (token: string, body: ChatReply) =>
    apiCall<{ saved: boolean; follow_up: ChatFollowUp | null }>(path(token, 'reply'), post(body)),
  finish: (token: string, version: number) => apiCall<{ summarized: number }>(path(token, 'finish'), post({ version })),
}

/** The chat's own words, in each language. A unit test checks that every language has every line. */
export const CHAT_TEXT = {
  hello: {
    en: 'Hi! I’m asking on behalf of {name}. {count} quick questions about your {project}.',
    hi: 'नमस्ते! मैं {name} की तरफ़ से पूछ रहा हूँ। आपके {project} के बारे में {count} छोटे सवाल।',
    te: 'నమస్కారం! నేను {name} తరఫున అడుగుతున్నాను. మీ {project} గురించి {count} చిన్న ప్రశ్నలు.',
    hinglish: 'Hi! Main {name} ki taraf se pooch raha hoon. Aapke {project} ke baare mein {count} chhote sawaal.',
  },
  tip: {
    en: 'Tap an answer or type in your own words. “Not sure yet” is fine too.',
    hi: 'कोई जवाब चुनें या अपने शब्दों में लिखें। “अभी पक्का नहीं” भी ठीक है।',
    te: 'ఒక జవాబు ఎంచుకోండి లేదా మీ మాటల్లో రాయండి. “ఇంకా తెలీదు” అన్నా పర్వాలేదు.',
    hinglish: 'Koi answer choose karo ya apne words mein likho. “Abhi pakka nahi” bhi chalega.',
  },
  inEnglish: { en: '', hi: 'अंग्रेज़ी में:', te: 'ఇంగ్లీష్‌లో:', hinglish: 'English mein:' },
  followUpTo: { en: 'About your answer:', hi: 'आपके जवाब के बारे में:', te: 'మీ జవాబు గురించి:', hinglish: 'Aapke answer ke baare mein:' },
  placeholder: {
    en: 'Type your answer…',
    hi: 'अपना जवाब लिखें…',
    te: 'మీ జవాబు రాయండి…',
    hinglish: 'Apna answer likho…',
  },
  send: { en: 'Send', hi: 'भेजें', te: 'పంపండి', hinglish: 'Bhejo' },
  notSure: { en: 'Not sure yet', hi: 'अभी पक्का नहीं', te: 'ఇంకా తెలీదు', hinglish: 'Abhi pakka nahi' },
  skip: { en: 'Skip', hi: 'छोड़ें', te: 'వదిలేయండి', hinglish: 'Skip karo' },
  skipped: { en: '(skipped)', hi: '(छोड़ दिया)', te: '(వదిలేశారు)', hinglish: '(skip kiya)' },
  progress: {
    en: 'Question {n} of {total}',
    hi: 'सवाल {n} / {total}',
    te: 'ప్రశ్న {n} / {total}',
    hinglish: 'Sawaal {n} / {total}',
  },
  thanks: {
    en: 'Thank you! Your answers were sent to {name}.',
    hi: 'धन्यवाद! आपके जवाब {name} को भेज दिए गए।',
    te: 'ధన్యవాదాలు! మీ జవాబులు {name}కి పంపబడ్డాయి.',
    hinglish: 'Thank you! Aapke answers {name} ko bhej diye gaye.',
  },
  noQuestions: {
    en: '{name} has everything needed from these questions. Thank you!',
    hi: '{name} के पास इन सवालों के सारे जवाब हैं। धन्यवाद!',
    te: 'ఈ ప్రశ్నలకు కావలసినవన్నీ {name} దగ్గర ఉన్నాయి. ధన్యవాదాలు!',
    hinglish: '{name} ke paas in sawaalon ke saare answers hain. Thank you!',
  },
} satisfies Record<string, Record<ChatLanguage, string>>

export type ChatTextKey = keyof typeof CHAT_TEXT

/** One line of the chat's fixed words, with {name}-style blanks filled in. */
export function say(key: ChatTextKey, language: ChatLanguage, fill: Record<string, string | number> = {}): string {
  return CHAT_TEXT[key][language].replace(/\{(\w+)\}/g, (_, k: string) => String(fill[k] ?? `{${k}}`))
}

export interface Bubble {
  from: 'bot' | 'client'
  text: string
  english?: string // the freelancer's English question, under a translated one
  note?: string // e.g. which earlier answer a follow-up is about
}

export interface ChatState {
  index: number // the question being asked
  followUp: ChatFollowUp | null // the follow-up being asked, if any
  bubbles: Bubble[]
  done: boolean
}

function ask(q: ChatQuestion, language: ChatLanguage): Bubble {
  const translated = q.text !== q.original
  return {
    from: 'bot',
    text: q.text,
    english: translated ? `${say('inEnglish', language)} ${q.original}`.trim() : undefined,
    note: q.follow_up_to
      ? `${say('followUpTo', language)} “${q.follow_up_to.your_answer || q.follow_up_to.question}”`
      : undefined,
  }
}

/** The opening of the chat: a hello, how to answer, and the first question. */
export function beginChat(start: ChatStart): ChatState {
  const { language, questions } = start
  if (questions.length === 0)
    return { index: 0, followUp: null, done: true, bubbles: [{ from: 'bot', text: say('noQuestions', language, { name: start.freelancer }) }] }
  return {
    index: 0,
    followUp: null,
    done: false,
    bubbles: [
      {
        from: 'bot',
        text: say('hello', language, { name: start.freelancer, count: questions.length, project: start.project_name }),
      },
      { from: 'bot', text: say('tip', language) },
      ask(questions[0], language),
    ],
  }
}

/** What the client's bubble says: the options they tapped (as they saw them) and their own words. */
export function replyText(labels: string[], typed: string, notSure: boolean, language: ChatLanguage): string {
  if (notSure) return say('notSure', language)
  const words = [...labels, typed.trim()].filter(Boolean).join(', ')
  return words || say('skipped', language)
}

/**
 * The next step after the client answered (or skipped): ask the server's follow-up once, otherwise the next
 * question, otherwise the end. A reply to a follow-up never brings another follow-up.
 */
export function afterReply(
  state: ChatState,
  start: ChatStart,
  shown: string,
  followUp: ChatFollowUp | null,
): ChatState {
  const bubbles: Bubble[] = [...state.bubbles, { from: 'client', text: shown }]
  if (followUp && !state.followUp) {
    return { ...state, followUp, bubbles: [...bubbles, { from: 'bot', text: followUp.text }] }
  }
  const index = state.index + 1
  if (index >= start.questions.length) {
    return { index, followUp: null, done: true, bubbles: [...bubbles, { from: 'bot', text: say('thanks', start.language, { name: start.freelancer }) }] }
  }
  return { index, followUp: null, done: false, bubbles: [...bubbles, ask(start.questions[index], start.language)] }
}

/** The options to show now: the question's, or the follow-up's (an empty reply gets the question's again). */
export function optionsNow(state: ChatState, start: ChatStart): ChatOption[] {
  const q = start.questions[state.index]
  if (!q) return []
  if (state.followUp) return state.followUp.use_question_options ? q.options : state.followUp.options
  return q.options
}
