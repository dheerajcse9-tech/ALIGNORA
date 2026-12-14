// FR-37 Smart Intake: add screenshots or photos on /new. Each image goes to the AI as soon as it is added (owner's
// choice, 12 Dec; the page says so before anything is picked): it copies a message's words, or tells a design example
// (a website or app screenshot: "make it like this") apart and describes it, shown as ALIGNORA's words, never the
// client's. If the AI can't, the reader on the device reads it. The user checks the result before anything is
// reviewed. Images live in this page's memory only, never in storage.
import { useRef, useState } from 'react'
import { DESIGN_HINT, looksLikeDesign, type IntakeImage } from '../lib/intake'
import { demoFile, type DemoKey } from '../lib/demoFiles'
import type { DesignInfo } from '../types'
import type { ImageIntakeApi } from '../lib/useImageIntake'
import { AlertIcon, ImageIcon, SparkIcon, TrashIcon } from './icons'

export function ImageIntake({ api }: { api: ImageIntakeApi }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [demoError, setDemoError] = useState<string | null>(null)
  const { images, errors, add } = api
  const tryDemo = async (key: DemoKey) => {
    setDemoError(null)
    try {
      add([await demoFile(key)])
    } catch (e) {
      setDemoError(e instanceof Error ? e.message : 'The demo file could not be loaded.')
    }
  }

  return (
    <section aria-labelledby="images-heading" className="mt-5">
      <div
        onDragOver={(e) => {
          if (Array.from(e.dataTransfer.types).includes('Files')) {
            e.preventDefault()
            setOver(true)
          }
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          add(Array.from(e.dataTransfer.files))
        }}
        className={`rounded-xl border border-dashed p-4 transition ${over ? 'border-brand-500 bg-brand-50' : 'border-line bg-canvas/40'}`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <ImageIcon width={22} height={22} className="hidden shrink-0 text-muted sm:block" />
          <div className="min-w-0 flex-1">
            <h3 id="images-heading" className="text-sm font-semibold">
              Or add screenshots and photos
            </h3>
            <p className="text-xs text-muted">
              Up to 5 PNG, JPEG or WebP images, 5 MB each: chats, emails, notes, or a website the client wants yours to
              look like. The AI looks at each image to read and understand it, so it sees everything in it, phone
              numbers included. Images are never stored, and you check the result before anything is reviewed.
            </p>
            <p className="mt-1.5 text-xs">
              <span className="text-muted">No screenshot to hand? Try a made-up one: </span>
              <button type="button" disabled={images.length >= 5} onClick={() => void tryDemo('chat')} className="font-semibold text-brand-600 hover:underline disabled:opacity-50">
                Demo chat screenshot
              </button>
              <span className="text-muted"> · </span>
              <button type="button" disabled={images.length >= 5} onClick={() => void tryDemo('website')} className="font-semibold text-brand-600 hover:underline disabled:opacity-50">
                Demo website to copy
              </button>
            </p>
            {demoError && (
              <p role="alert" className="mt-1 text-xs text-miss">
                {demoError}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={images.length >= 5}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold hover:border-brand-500 disabled:opacity-50"
          >
            <ImageIcon width={15} height={15} /> Add images
          </button>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="sr-only"
            tabIndex={-1}
            aria-label="Choose images"
            onChange={(e) => {
              add(Array.from(e.target.files ?? []))
              e.target.value = '' // the same file can be picked again after removing it
            }}
          />
        </div>
        {errors.length > 0 && (
          <ul role="alert" className="mt-3 space-y-1 text-xs text-miss">
            {errors.map((e) => (
              <li key={e} className="flex items-start gap-1">
                <AlertIcon width={14} height={14} className="mt-px shrink-0" /> {e}
              </li>
            ))}
          </ul>
        )}
      </div>

      {images.length > 0 && (
        <ol className="mt-3 space-y-3" aria-label="Images added">
          {images.map((img, n) => (
            <ImageCard key={img.id} img={img} number={n + 1} api={api} />
          ))}
        </ol>
      )}
    </section>
  )
}

function ImageCard({ img, number, api }: { img: IntakeImage; number: number; api: ImageIntakeApi }) {
  const label = `Image ${number}`
  const asDesign = img.kind === 'design' && img.design !== null
  const status =
    img.status === 'reading'
      ? img.readBy === 'ai'
        ? 'Understanding with AI…'
        : `Reading on your device… ${Math.round(img.progress * 100)}%`
      : img.status === 'failed'
        ? 'Could not read'
        : asDesign
          ? 'Design example · understood by AI'
          : img.readBy === 'ai'
            ? 'Read by AI'
            : 'Read on your device'
  const hint = img.status === 'done' && img.readBy === 'browser' && !img.note && looksLikeDesign(img.text)

  return (
    <li aria-label={label} className="rounded-xl border border-line bg-white p-3">
      <div className="flex gap-3">
        <img src={img.url} alt={`${label}: ${img.name}`} className="h-20 w-20 shrink-0 rounded-lg border border-line bg-canvas object-contain sm:h-24 sm:w-24" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="text-sm font-semibold">
              {label} <span className="font-normal text-muted">· {img.name}</span>
            </p>
            <span className={`text-xs ${img.status === 'failed' ? 'text-miss' : 'text-muted'}`} aria-live="polite">
              {status}
            </span>
          </div>
          {img.note && (
            <p className="mt-1.5 flex items-start gap-1 rounded-md bg-warn-bg px-2 py-1.5 text-xs text-ink">
              <AlertIcon width={14} height={14} className="mt-px shrink-0 text-warn" /> {img.note}
            </p>
          )}
          {hint && (
            <p className="mt-1.5 flex items-start gap-1 rounded-md bg-brand-50 px-2 py-1.5 text-xs text-ink">
              <SparkIcon width={14} height={14} className="mt-px shrink-0 text-brand-600" /> {DESIGN_HINT}
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            {img.readBy !== 'ai' && img.status !== 'reading' && (
              <button
                type="button"
                onClick={() => void api.readWithAi(img.id)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50"
              >
                <SparkIcon width={13} height={13} /> Understand with AI
              </button>
            )}
            {img.design && (
              <button
                type="button"
                onClick={() => api.setKind(img.id, asDesign ? 'message' : 'design')}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-muted hover:bg-canvas hover:text-ink"
              >
                {asDesign ? 'Use its words as the client’s message instead' : 'Use it as a design example'}
              </button>
            )}
            <button
              type="button"
              onClick={() => api.remove(img.id)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-muted hover:bg-canvas hover:text-miss"
            >
              <TrashIcon width={13} height={13} /> Remove {label.toLowerCase()}
            </button>
          </div>
        </div>
      </div>
      {asDesign && img.design ? (
        <DesignCard label={label} design={img.design} />
      ) : (
        <>
      <label className="mt-3 block text-xs font-semibold text-muted" htmlFor={`${img.id}-text`}>
        Text from {label.toLowerCase()}: check it and fix any mistakes
      </label>
      {img.readBy === 'browser' && (
        <p className="text-xs text-muted">The reader on your device can’t see “₹”: check names, numbers and money amounts.</p>
      )}
      <textarea
        id={`${img.id}-text`}
        value={img.text}
        onChange={(e) => api.setText(img.id, e.target.value)}
        disabled={img.status === 'reading'}
        rows={Math.min(8, Math.max(3, img.text.split('\n').length + 1))}
        placeholder={img.status === 'reading' ? 'Reading…' : 'Type what this image says'}
        className="mt-1 w-full resize-y rounded-lg border border-line bg-canvas/50 p-2.5 text-sm leading-relaxed outline-none focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-100 disabled:opacity-60"
      />
        </>
      )}
    </li>
  )
}

/** The AI's description of a design example. Shown as ALIGNORA's words: it is never quoted or Confirmed. */
export function DesignCard({ label, design, compact = false }: { label: string; design: DesignInfo; compact?: boolean }) {
  const rows: [string, string[]][] = [
    ['Sections, top to bottom', design.sections],
    ['Look', design.style],
    ['Things a visitor can use', design.elements],
  ]
  return (
    <div role="group" aria-label={`${label}: design example`} className={`${compact ? 'mt-2' : 'mt-3'} rounded-lg border border-brand-100 bg-brand-50/60 p-3 text-xs`}>
      <p className="font-semibold text-ink">
        {compact ? `${label} · ` : ''}Design example · {design.what || 'a design the client shared'}
      </p>
      <p className="mt-0.5 text-muted">
        ALIGNORA’s description of the picture, not the client’s words. It helps the review understand “like this”;
        nothing in it is marked Confirmed, and the client is asked which parts they want.
      </p>
      <dl className="mt-2 space-y-1.5">
        {rows
          .filter(([, list]) => list.length > 0)
          .map(([name, list]) => (
            <div key={name}>
              <dt className="font-semibold text-muted">{name}</dt>
              <dd>
                <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-ink">
                  {list.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </dd>
            </div>
          ))}
      </dl>
    </div>
  )
}
