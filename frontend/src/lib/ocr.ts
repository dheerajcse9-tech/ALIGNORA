// FR-37: reads the text in an image INSIDE the browser (Tesseract.js), so the image never leaves the device.
// The reader (about 7 MB) is downloaded from our own site the first time someone adds an image, then reused.
import type { Worker } from 'tesseract.js'
import { moneyDoubt, type OcrLine, tidyLines } from './ocrLayout'

let worker: Promise<Worker> | null = null
let listener: ((progress: number) => void) | null = null
let queue: Promise<unknown> = Promise.resolve()

function ocrBase(): string {
  return new URL(`${import.meta.env.BASE_URL}ocr/`, window.location.origin).href
}

function getWorker(): Promise<Worker> {
  if (!worker) {
    worker = import('tesseract.js')
      .then(({ createWorker, OEM }) =>
        createWorker('eng', OEM.LSTM_ONLY, {
          workerPath: `${ocrBase()}worker.min.js`,
          corePath: ocrBase(),
          langPath: ocrBase().replace(/\/$/, ''),
          gzip: true,
          logger: (m) => {
            if (m.status === 'recognizing text') listener?.(m.progress)
          },
        }),
      )
      .catch((e) => {
        worker = null // let a later image try again
        throw e
      })
  }
  return worker
}

/** Grey levels of an image drawn `scale` times bigger, with the canvas to write the result back to. */
function greyPixels(bitmap: ImageBitmap, scale: number) {
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = new OffscreenCanvas(w, h)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('no canvas')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, w, h)
  const img = ctx.getImageData(0, 0, w, h)
  const g = new Float32Array(w * h)
  for (let i = 0; i < g.length; i++) g[i] = 0.299 * img.data[i * 4] + 0.587 * img.data[i * 4 + 1] + 0.114 * img.data[i * 4 + 2]
  return { canvas, ctx, img, g, w, h }
}

/**
 * Share of pixels that have the image's most common grey (±2). A screenshot has flat, one-colour backgrounds
 * (0.34 or more in our test images, even after WhatsApp's compression); a photo of a screen or paper has uneven
 * light and noise (about 0.15). Only photos are cleaned up: on screenshots the clean-up made reading worse.
 */
export function flatShare(g: Float32Array): number {
  const hist = new Uint32Array(256)
  for (const x of g) hist[Math.max(0, Math.min(255, x | 0))]++
  let best = 0
  for (let i = 0; i < 256; i++) {
    let sum = 0
    for (let j = Math.max(0, i - 2); j <= Math.min(255, i + 2); j++) sum += hist[j]
    best = Math.max(best, sum)
  }
  return best / Math.max(g.length, 1)
}
const PHOTO_BELOW = 0.25

/** The average of the square of side 2r+1 around each pixel (a summed-area table): the local background. */
function boxBlur(g: Float32Array, w: number, h: number, r: number): Float32Array {
  const sat = new Float64Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      row += g[y * w + x]
      sat[(y + 1) * (w + 1) + x + 1] = sat[y * (w + 1) + x + 1] + row
    }
  }
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r)
    const y1 = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r)
      const x1 = Math.min(w, x + r + 1)
      const sum = sat[y1 * (w + 1) + x1] - sat[y0 * (w + 1) + x1] - sat[y1 * (w + 1) + x0] + sat[y0 * (w + 1) + x0]
      out[y * w + x] = sum / ((y1 - y0) * (x1 - x0))
    }
  }
  return out
}

/**
 * A photo is made flat and sharp before reading: each pixel is divided by its local background, so uneven light
 * and shadows disappear (dark-mode parts are turned around first, so the text is always dark on light), then the
 * contrast is stretched. Small images are drawn bigger. The user's file itself is never changed.
 */
async function prepare(image: Blob): Promise<Blob> {
  try {
    if (typeof OffscreenCanvas === 'undefined') return image
    const bitmap = await createImageBitmap(image)
    const photo = flatShare(greyPixels(bitmap, Math.min(1, 400 / bitmap.width)).g) < PHOTO_BELOW
    const enlarge = Math.min(3, 1600 / Math.max(bitmap.width, 1))
    if (!photo) {
      const scale = Math.floor(enlarge)
      if (scale < 2) return image
      const canvas = new OffscreenCanvas(bitmap.width * scale, bitmap.height * scale) // bigger only; colours kept
      const ctx = canvas.getContext('2d')
      if (!ctx) return image
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      bitmap.close()
      return await canvas.convertToBlob({ type: 'image/png' })
    }
    const { canvas, ctx, img, g, w, h } = greyPixels(bitmap, Math.max(1, enlarge))
    bitmap.close()
    const bg = boxBlur(g, w, h, Math.max(8, Math.round(Math.min(w, h) / 40)))
    const v = new Float32Array(w * h)
    for (let i = 0; i < v.length; i++) {
      const dark = bg[i] < 110
      const p = dark ? 255 - g[i] : g[i]
      const b = dark ? 255 - bg[i] : bg[i]
      v[i] = Math.min(255, (p / Math.max(b, 1)) * 255)
    }
    // stretch: the darkest 1% becomes black and the lightest 5% white
    const hist = new Uint32Array(256)
    for (const x of v) hist[x | 0]++
    let lo = 0
    let hi = 255
    for (let i = 0, acc = 0; i < 256; i++) if ((acc += hist[i]) > v.length * 0.01) { lo = i; break }
    for (let i = 255, acc = 0; i >= 0; i--) if ((acc += hist[i]) > v.length * 0.05) { hi = i; break }
    const span = Math.max(hi - lo, 1)
    for (let i = 0; i < v.length; i++) {
      const x = Math.max(0, Math.min(255, ((v[i] - lo) / span) * 255))
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = x
      img.data[i * 4 + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
    return await canvas.convertToBlob({ type: 'image/png' })
  } catch {
    return image // anything unusual: read the image as it is
  }
}

export interface BrowserRead {
  text: string
  confidence: number // the reader's own score, 0–100
  moneyDoubt: boolean // a money amount may have lost its "₹"
}

/** Reads one image at a time, in the order they were added, and returns its tidied text. */
export function readInBrowser(image: Blob, onProgress: (p: number) => void): Promise<BrowserRead> {
  const job = queue.then(async () => {
    const w = await getWorker()
    listener = onProgress
    try {
      const { data } = await w.recognize(await prepare(image), {}, { text: true, blocks: true })
      const lines: OcrLine[] = (data.blocks ?? []).flatMap((b) =>
        b.paragraphs.flatMap((p) =>
          p.lines.map((l) => ({
            ...l.bbox,
            words: l.words.map((wd) => ({ text: wd.text, height: wd.bbox.y1 - wd.bbox.y0, confidence: wd.confidence })),
          })),
        ),
      )
      return {
        text: lines.length ? tidyLines(lines) : data.text,
        confidence: data.confidence,
        moneyDoubt: moneyDoubt(lines) || /[£€¥]/.test(data.text),
      }
    } finally {
      listener = null
    }
  })
  queue = job.catch(() => {})
  return job
}
