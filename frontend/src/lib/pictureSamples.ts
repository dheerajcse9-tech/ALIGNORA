// FR-11 + FR-37: picture samples in the Sample Library. Made-up screenshots and photos of client messages (served
// from /public/samples and /public/demo), from very vague to nearly complete, like the text samples. Picking one only
// fills the form: its images are added (and read by the AI as usual), with any typed words and the project type.
// Nothing is reviewed until "Review request". As with the text samples, the labels describe the REQUEST, never what
// the review will find. Nothing in the pictures is a real person's data.
import type { ProjectType } from '../types'
import { fetchFile } from './demoFiles'
import type { DetailLevel } from './samples'

export interface PictureFile {
  path: string
  name: string
  type: string
}

export interface PictureSample {
  id: string
  title: string
  hint: string
  kind: string // what the picture is, in plain words
  projectType: ProjectType | 'auto'
  detail: DetailLevel
  summary: string
  tests: string // "What this sample tests": the capability, not the expected answer
  files: PictureFile[]
  text?: string // words the freelancer types beside the picture (only for the design example)
}

const png = (path: string): PictureFile => ({ path, name: path.split('/').pop()!, type: 'image/png' })

export const PICTURE_SAMPLES: PictureSample[] = [
  {
    id: 'pic-tuition',
    title: 'Tuition classes',
    hint: 'WhatsApp screenshot · very vague',
    kind: 'Chat screenshot',
    projectType: 'auto',
    detail: 'low',
    summary: 'A tutor wants “something online” for parents, app or website, simple and cheap.',
    tests:
      'Reading a chat screenshot, keeping only the client’s words, and asking foundational questions (even the platform) instead of guessing.',
    files: [png('/samples/tuition-chat.png')],
  },
  {
    id: 'pic-bakery',
    title: 'Bakery website',
    hint: 'WhatsApp screenshot · some decisions made',
    kind: 'Chat screenshot',
    projectType: 'website',
    detail: 'medium',
    summary: 'A bakery wants online orders with UPI or card, a gallery and a contact form, with a budget and a date.',
    tests:
      'Reading a chat with “₹”, emoji and message times; confirming what is settled and flagging vague words like “modern” and “not too costly”.',
    files: [png('/demo/demo-chat-screenshot.png')],
  },
  {
    id: 'pic-dental',
    title: 'Dental clinic website',
    hint: 'Email screenshot · detailed',
    kind: 'Email screenshot',
    projectType: 'website',
    detail: 'high',
    summary: 'A clinic lists its pages, booking form, colours, budget and payment terms, deadline and who approves.',
    tests:
      'A long email read from a picture. Tests whether ALIGNORA confirms the many settled decisions with quotes and asks little that is already answered.',
    files: [png('/samples/dental-email.png')],
  },
  {
    id: 'pic-notes',
    title: 'Gym app call notes',
    hint: 'Photo of notes · Hinglish',
    kind: 'Phone photo of paper notes',
    projectType: 'app',
    detail: 'medium',
    summary: 'A freelancer’s tilted photo of call notes: members, trainers, fees by UPI, “jaldi”, “budget kam hai”.',
    tests: 'Reading a soft, tilted photo and Hinglish words such as “jaldi” and “Diwali se pehle”, which stay vague instead of becoming a date.',
    files: [{ path: '/samples/gym-notes-photo.jpg', name: 'gym-notes-photo.jpg', type: 'image/jpeg' }],
  },
  {
    id: 'pic-design',
    title: 'Store “like this”',
    hint: 'Website screenshot · design example',
    kind: 'Screenshot of a website + one line',
    projectType: 'website',
    detail: 'low',
    summary: 'The client sends a screenshot of another shop and writes only “Make my clothing store like this”.',
    tests:
      'Understanding a picture as a design example: described as ALIGNORA’s, never quoted as the client’s words, and the client is asked which parts they want.',
    files: [png('/demo/demo-website-example.png')],
    text: 'Make my clothing store like this.',
  },
  {
    id: 'pic-restaurant',
    title: 'Restaurant ordering',
    hint: 'Two screenshots of one chat',
    kind: '2 chat screenshots',
    projectType: 'website',
    detail: 'high',
    summary: 'A restaurant wants online ordering with menu, cart, UPI or cash, a 5 km delivery area and a menu editor.',
    tests:
      'Joining two screenshots into one request: every point shows which image it came from (“Image 2 · S3”), and quotes are checked against each image’s text.',
    files: [png('/samples/restaurant-chat-1.png'), png('/samples/restaurant-chat-2.png')],
  },
]

/** The three shown on /new: one of each detail level. */
export const FEATURED_PICTURES = ['pic-tuition', 'pic-bakery', 'pic-dental'].map((id) => findPicture(id)!)

export function findPicture(id: string | null | undefined): PictureSample | undefined {
  return PICTURE_SAMPLES.find((s) => s.id === id)
}

/** The sample's pictures as Files, as if the user had picked them. */
export function pictureFiles(s: PictureSample): Promise<File[]> {
  return Promise.all(s.files.map(fetchFile))
}
