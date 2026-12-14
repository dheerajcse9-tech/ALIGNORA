// FR-1 + FR-11: paste a request (or pick a sample) and start a review. No login.
// /new?sample=cafe fills the box with a sample (the landing page's "Try an example", the demo guide's "Try it").
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { DesignRef, ProjectType, ReadingAid, Step } from '../types'
import { AgentPipeline } from '../components/AgentPipeline'
import { MAX_CHARS, spellingAids } from '../lib/api'
import { SpellingHelp } from '../components/SpellingHelp'
import { buildParts, buildReferences, checkIntake, joinParts, type RequestPart } from '../lib/intake'
import { ImageIntake } from '../components/ImageIntake'
import { WhatsAppImport, type ImportedChat } from '../components/WhatsAppImport'
import { imageFiles, useImageIntake } from '../lib/useImageIntake'
import { countWords, findSample, sampleText, type LibrarySample } from '../lib/samples'
import { defaultProjectType, orderedSamples } from '../lib/profile'
import { useAuth } from '../state/auth'
import { PROJECT_TYPE_LABEL } from '../lib/categories'
import { LabelBadge } from '../components/ui'
import { SampleLibrary } from '../components/SampleLibrary'
import { findPicture, pictureFiles, type PictureSample } from '../lib/pictureSamples'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { useTitle } from '../lib/useTitle'
import { AlertIcon, ArrowRightIcon, ShieldIcon } from '../components/icons'

export interface ReviewRun {
  events: Step[]
  finished: boolean
  cached: boolean
  startedAt: number
}

interface Props {
  busy: boolean
  run: ReviewRun | null // FR-26: the live steps of the review that is running
  onPlayed: () => void
  error: string | null
  onSubmit: (
    text: string,
    projectType: ProjectType | 'auto',
    parts?: RequestPart[],
    aidsOff?: string[],
    references?: DesignRef[],
  ) => void
}

export function NewReview({ busy, run, onPlayed, error, onSubmit }: Props) {
  useTitle('New review · ALIGNORA')
  const [params] = useSearchParams()
  const [text, setText] = useState(() => sampleText(params.get('sample')))
  const { user } = useAuth()
  // FR-11: a sample from the library (also /new?sample=<id>) brings its project type and shows as selected
  const [selectedId, setSelectedId] = useState<string | null>(() => findSample(params.get('sample'))?.id ?? null)
  // FR-27: until the user picks one, the type follows their welcome answers (worked out on every render, because
  // after a full page load the account arrives from the server a moment after this page first draws)
  const [picked, setProjectType] = useState<ProjectType | 'auto' | null>(
    () => findSample(params.get('sample'))?.projectType ?? null,
  )
  const projectType = picked ?? defaultProjectType(user?.profile)
  const [touched, setTouched] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const selected = findSample(selectedId)
  const featured = orderedSamples(user?.profile).map((s) => findSample(s.id)!)

  // Fills the form only: nothing is sent and no project is made until "Review request" is pressed.
  const pickSample = (s: LibrarySample) => {
    if (pictureId) clearImages() // a text sample replaces a picture sample's images
    setPictureId(null)
    setText(s.text)
    setSelectedId(s.id)
    setProjectType(s.projectType)
    setTouched(false)
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    requestAnimationFrame(() => box.current?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }))
  }

  // FR-37: screenshots and photos, read in the browser; kept in this page's memory only
  const intake = useImageIntake()
  const { images, add } = intake
  useEffect(() => {
    // Pasting a screenshot anywhere on the page adds it (pasting text into the box works as before).
    const onPaste = (e: ClipboardEvent) => {
      const files = imageFiles(e.clipboardData)
      if (!files.length) return
      e.preventDefault()
      add(files)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [add])
  // FR-11 + FR-37: a picture sample replaces the images (and the typed words) in the form; the AI then reads them as
  // usual. Nothing is reviewed until "Review request".
  const [pictureId, setPictureId] = useState<string | null>(null)
  const [pictureError, setPictureError] = useState<string | null>(null)
  const clearImages = () => images.forEach((i) => intake.remove(i.id))
  const pickPicture = async (s: PictureSample) => {
    setPictureError(null)
    let files: File[]
    try {
      files = await pictureFiles(s)
    } catch {
      setPictureError('The picture sample could not be loaded. Please try again.')
      return
    }
    clearImages()
    setText(s.text ?? '')
    setSelectedId(null)
    setPictureId(s.id)
    setProjectType(s.projectType)
    setTouched(false)
    add(files)
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    requestAnimationFrame(() => box.current?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }))
  }
  // /new?sample=pic-… (from the demo guide) picks a picture sample once
  const startPicture = useRef(findPicture(params.get('sample')))
  useEffect(() => {
    const s = startPicture.current
    startPicture.current = undefined
    if (s) void pickPicture(s)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // FR-18: the client's messages from an imported WhatsApp chat (read on this device only)
  const [chat, setChat] = useState<ImportedChat | null>(null)
  const chatText = chat?.text ?? ''
  const withParts = images.length > 0 || !!chatText.trim()
  const parts = buildParts(text, images, chatText)
  const total = withParts ? joinParts(parts) : text

  // FR-38: spelling hints, worked out by code on the server a moment after typing stops
  const [aids, setAids] = useState<ReadingAid[]>([])
  const [aidsOff, setAidsOff] = useState<string[]>([])
  const partsKey = withParts ? JSON.stringify(parts) : ''
  useEffect(() => {
    let current = true
    const timer = setTimeout(() => {
      spellingAids(total, partsKey ? (JSON.parse(partsKey) as RequestPart[]) : undefined)
        .then((found) => current && setAids(found))
        .catch(() => current && setAids([])) // spelling help is optional: never block the form
    }, 600)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [total, partsKey])
  const toggleAid = (word: string) => {
    const key = word.toLowerCase()
    setAidsOff((off) => (off.includes(key) ? off.filter((w) => w !== key) : [...off, key]))
  }
  const offNow = aidsOff.filter((w) => aids.some((a) => a.word.toLowerCase() === w))

  const problem = touched ? checkIntake(text, images, chatText) : null
  const shown = error ?? problem
  const over = total.length > MAX_CHARS

  const submit = () => {
    setTouched(true)
    if (checkIntake(text, images, chatText)) return
    if (withParts) onSubmit(joinParts(parts), projectType, parts, offNow, buildReferences(images))
    else onSubmit(text, projectType, undefined, offNow)
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />

      <main className="mx-auto grid max-w-6xl gap-8 px-5 pt-8 pb-16 lg:grid-cols-[1.25fr_1fr] lg:gap-12 lg:pt-12">
        {busy && run ? (
          <AgentPipeline {...run} onPlayed={onPlayed} />
        ) : (
        <section aria-label="Start a review" className="min-w-0 rounded-2xl border border-line bg-white p-5 shadow-[0_8px_30px_-12px_rgba(16,19,42,0.15)] sm:p-6">
          {(
            <form
              onSubmit={(e) => {
                e.preventDefault()
                submit()
              }}
            >
              <label htmlFor="request" className="font-display text-lg font-bold">
                Paste the client’s request
              </label>
              <p className="mb-3 text-sm text-muted">A WhatsApp message, email or chat. Any length up to about 2,500 words.</p>
              <textarea
                id="request"
                ref={box}
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={9}
                placeholder="e.g. Hi! Need a modern website for my café, quickly pls. I'll send the logo."
                aria-invalid={!!shown}
                aria-describedby="request-help"
                className={`w-full resize-y rounded-xl border bg-canvas/50 p-3.5 text-[15px] leading-relaxed outline-none transition focus:bg-white focus:ring-4 ${
                  shown ? 'border-miss focus:ring-miss-bg' : 'border-line focus:border-brand-500 focus:ring-brand-100'
                }`}
              />
              <div id="request-help" className="mt-1.5 flex items-start justify-between gap-3 text-xs">
                <span className="flex items-start gap-1 text-miss" role={shown ? 'alert' : undefined}>
                  {shown && (
                    <>
                      <AlertIcon width={14} height={14} className="mt-px shrink-0" /> {shown}
                    </>
                  )}
                </span>
                <span className={`shrink-0 tabular-nums ${over ? 'font-semibold text-miss' : 'text-muted'}`}>
                  <span className="hidden sm:inline">{images.length > 0 ? 'With images: ' : chatText.trim() ? 'With the chat: ' : ''}</span>
                  {countWords(total).toLocaleString()} words · {total.length.toLocaleString()} / {MAX_CHARS.toLocaleString()}
                </span>
              </div>

              <SpellingHelp aids={aids} off={aidsOff} onToggle={toggleAid} />

              <WhatsAppImport value={chat} onChange={setChat} room={Math.max(1000, MAX_CHARS - text.length - 2)} />

              <ImageIntake api={intake} />

              <SampleLibrary
                featured={featured}
                selectedId={selectedId}
                edited={!!selected && text !== selected.text}
                onPick={pickSample}
                pictureId={pictureId}
                onPickPicture={(p) => void pickPicture(p)}
              />
              {pictureError && (
                <p role="alert" className="mt-2 flex items-center gap-1 text-xs text-miss">
                  <AlertIcon width={14} height={14} /> {pictureError}
                </p>
              )}

              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                <label className="flex items-center gap-2 text-sm text-muted">
                  Project type
                  <select
                    value={projectType}
                    onChange={(e) => setProjectType(e.target.value as ProjectType | 'auto')}
                    className="rounded-lg border border-line bg-white px-2 py-1.5 text-sm text-ink"
                  >
                    <option value="auto">Auto-detect</option>
                    {Object.entries(PROJECT_TYPE_LABEL).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-ink px-5 py-3 font-semibold text-white transition hover:bg-brand-700 sm:ml-auto"
                >
                  Review request <ArrowRightIcon />
                </button>
              </div>

              <p className="mt-4 flex items-center gap-1.5 text-xs text-muted">
                <ShieldIcon width={14} height={14} className="shrink-0" />
                {images.length
                  ? 'Phone numbers and emails in the text are hidden before the review; the AI sees images whole. Nothing is stored, images included.'
                  : 'Phone numbers and emails are masked before analysis. Nothing is stored, images included.'}
              </p>
            </form>
          )}
        </section>
        )}
        <aside className="order-first lg:order-last lg:pt-2">
          <h1 className="font-display text-3xl font-bold tracking-tight">New review</h1>
          <p className="mt-2 text-muted">
            Paste what the client sent. You’ll get every point labelled with the client’s own words, an editable brief,
            a deliverables checklist and the questions to ask.
          </p>
          <ul className="mt-6 space-y-3 text-[15px]">
            <li className="flex items-start gap-3">
              <LabelBadge label="confirmed" />
              <span className="text-muted">Clearly stated. Quoted, and checked against the original.</span>
            </li>
            <li className="flex items-start gap-3">
              <LabelBadge label="unclear" />
              <span className="text-muted">Mentioned, but too vague to act on, like “modern” or “quickly”.</span>
            </li>
            <li className="flex items-start gap-3">
              <LabelBadge label="missing" />
              <span className="text-muted">Not mentioned at all, but needed. It becomes a question, never a guess.</span>
            </li>
          </ul>
        </aside>
      </main>

      <SiteFooter />
    </div>
  )
}
