// FR-37: reads the text in an image INSIDE the browser (Tesseract.js), so the image never leaves the device.
// The reader (about 7 MB) is downloaded from our own site the first time someone adds an image, then reused.
import type { Worker } from 'tesseract.js'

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

/**
 * The reader is most accurate on large text. A small screenshot (e.g. taken on a computer, or cropped) is drawn
 * twice or three times as big first; the user's file itself is not changed.
 */
async function enlarged(image: Blob): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(image)
    const scale = Math.min(3, Math.floor(1600 / Math.max(bitmap.width, 1)))
    if (scale < 2 || typeof OffscreenCanvas === 'undefined') return image
    const canvas = new OffscreenCanvas(bitmap.width * scale, bitmap.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return image
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    return await canvas.convertToBlob({ type: 'image/png' })
  } catch {
    return image // anything unusual: read the image as it is
  }
}

/** Text and the reader's own confidence (0–100). One image at a time, in the order they were added. */
export function readInBrowser(image: Blob, onProgress: (p: number) => void): Promise<{ text: string; confidence: number }> {
  const job = queue.then(async () => {
    const w = await getWorker()
    listener = onProgress
    try {
      const { data } = await w.recognize(await enlarged(image))
      return { text: data.text, confidence: data.confidence }
    } finally {
      listener = null
    }
  })
  queue = job.catch(() => {})
  return job
}
