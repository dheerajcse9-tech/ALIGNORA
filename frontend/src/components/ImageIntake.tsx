// FR-37 Smart Intake: add screenshots or photos on /new. Each image is read in the browser first; the user checks
// and corrects its text before anything is reviewed. "Read again with AI" sends one image to the server, only
// after a note that the AI then sees the whole image. Images live in this page's memory only, never in storage.
import { useRef, useState } from 'react'
import type { IntakeImage } from '../lib/intake'
import type { ImageIntakeApi } from '../lib/useImageIntake'
import { AlertIcon, ImageIcon, SparkIcon, TrashIcon } from './icons'

export function ImageIntake({ api }: { api: ImageIntakeApi }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const { images, errors, add } = api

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
              Up to 5 PNG, JPEG or WebP images, 5 MB each. Drop them here, paste one, or pick files. They are read on
              your device, and you check the text before anything is reviewed.
            </p>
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
  const [asking, setAsking] = useState(false)
  const label = `Image ${number}`
  const status =
    img.status === 'reading'
      ? `Reading… ${Math.round(img.progress * 100)}%`
      : img.status === 'failed'
        ? 'Could not read'
        : img.readBy === 'ai'
          ? 'Read by AI'
          : 'Read on your device'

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
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setAsking(true)}
              disabled={img.status === 'reading'}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-50"
            >
              <SparkIcon width={13} height={13} /> Read again with AI
            </button>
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
      {asking && (
        <div role="group" aria-label="Send this image to the AI?" className="mt-3 rounded-lg border border-brand-100 bg-brand-50 p-3 text-xs">
          <p>
            <strong>The AI will see the whole image</strong>, including any names, phone numbers or emails in it.
            (Normally they are hidden before any AI reads the text.) The image is not stored. Use this for handwriting
            or a photo the device could not read.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => {
                setAsking(false)
                void api.readWithAi(img.id)
              }}
              className="rounded-lg bg-ink px-3 py-1.5 font-semibold text-white hover:bg-brand-700"
            >
              Send to the AI
            </button>
            <button type="button" onClick={() => setAsking(false)} className="rounded-lg px-3 py-1.5 font-semibold text-muted hover:bg-white">
              Cancel
            </button>
          </div>
        </div>
      )}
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
    </li>
  )
}
