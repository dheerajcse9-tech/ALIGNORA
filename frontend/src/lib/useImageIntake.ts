// FR-37: the images added on /new, held in this page's memory only (never in storage). Each one goes to the AI as soon
// as it is added (owner's choice, 12 Dec): it copies a message's words or describes a design example, the way
// ChatGPT or Gemini looks at a picture. If the AI is busy or down, the reader on the device reads it instead, so the
// user always gets text to check. "Understand with AI" tries the AI again for one image.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, readImageWithAi } from './api'
import { checkImage, cleanRead, fileToBase64, readNote, shrinkForAi, type IntakeImage } from './intake'
import { readInBrowser } from './ocr'

export interface ImageIntakeApi {
  images: IntakeImage[]
  errors: string[]
  add: (files: File[]) => void
  setText: (id: string, text: string) => void
  remove: (id: string) => void
  readWithAi: (id: string) => Promise<void>
  setKind: (id: string, kind: IntakeImage['kind']) => void
}

let nextId = 0

export function useImageIntake(): ImageIntakeApi {
  const [images, setImages] = useState<IntakeImage[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const files = useRef(new Map<string, File>())
  const count = useRef(0) // images accepted so far, counted at once (several files can arrive together)
  const urls = useRef(new Set<string>())

  const patch = useCallback((id: string, change: Partial<IntakeImage>) => {
    setImages((all) => all.map((img) => (img.id === id ? { ...img, ...change } : img)))
  }, [])

  // Free the thumbnails' memory when the page closes.
  useEffect(() => {
    const own = urls.current
    return () => own.forEach((u) => URL.revokeObjectURL(u))
  }, [])

  // The reader on the device: the backup when the AI can't help. `why` says why it was used.
  const readOnDevice = useCallback(
    (id: string, why: string) => {
      const file = files.current.get(id)
      if (!file) return
      patch(id, { status: 'reading', progress: 0, readBy: 'browser', note: null })
      readInBrowser(file, (p) => patch(id, { progress: p }))
        .then(({ text, confidence, moneyDoubt }) => {
          const clean = cleanRead(text)
          if (!files.current.has(id)) return
          const note = readNote(clean, confidence, 'browser', moneyDoubt)
          patch(id, { status: 'done', progress: 1, text: clean, confidence, readBy: 'browser', kind: 'message', design: null, note: note ? `${why} ${note}` : why })
        })
        .catch(() =>
          patch(id, {
            status: 'failed',
            readBy: null,
            note: `${why} The reader on your device could not read it either. Type its text, try again, or remove it.`,
          }),
        )
    },
    [patch],
  )

  // The AI looks at the image (made smaller first: big images are refused). Falls back to the device.
  const understand = useCallback(
    async (id: string) => {
      const file = files.current.get(id)
      if (!file) return
      patch(id, { status: 'reading', progress: 0, readBy: 'ai', note: null })
      try {
        const read = await readImageWithAi(await fileToBase64(await shrinkForAi(file)), file.name)
        const text = cleanRead(read.text)
        if (!files.current.has(id)) return
        patch(id, {
          status: 'done',
          progress: 1,
          text,
          confidence: null,
          readBy: 'ai',
          kind: read.kind,
          design: read.design,
          note: read.kind === 'design' ? null : readNote(text, null, 'ai'),
        })
      } catch (e) {
        if (!files.current.has(id)) return
        const message = e instanceof ApiError ? e.message : ''
        const why = /too many images/i.test(message)
          ? 'Many images in one minute, so this one was read on your device.'
          : /preview/i.test(message)
            ? 'This preview has no server, so the image was read on your device.'
            : 'The AI couldn’t look at this image right now, so it was read on your device.'
        readOnDevice(id, why)
      }
    },
    [patch, readOnDevice],
  )

  const add = useCallback(
    (list: File[]) => {
      const problems: string[] = []
      const added: IntakeImage[] = []
      for (const file of list) {
        const problem = checkImage(file, count.current)
        if (problem) {
          problems.push(problem)
          continue
        }
        count.current += 1
        const id = `img-${++nextId}`
        const url = URL.createObjectURL(file)
        urls.current.add(url)
        files.current.set(id, file)
        added.push({ id, name: file.name || 'Pasted image', url, status: 'reading', progress: 0, text: '', confidence: null, readBy: null, note: null, kind: 'message', design: null })
      }
      setErrors(problems)
      if (!added.length) return
      setImages((all) => [...all, ...added])
      for (const img of added) void understand(img.id)
    },
    [understand],
  )

  const remove = useCallback((id: string) => {
    setImages((all) => {
      const img = all.find((i) => i.id === id)
      if (img) {
        URL.revokeObjectURL(img.url)
        urls.current.delete(img.url)
      }
      return all.filter((i) => i.id !== id)
    })
    if (files.current.delete(id)) count.current -= 1
    setErrors([])
  }, [])

  const readWithAi = understand
  const setText = useCallback((id: string, text: string) => patch(id, { text }), [patch])
  const setKind = useCallback((id: string, kind: IntakeImage['kind']) => patch(id, { kind }), [patch])

  return { images, errors, add, setText, remove, readWithAi, setKind }
}

/** Image files in a paste or drop (anything else is left alone, so pasting text still works). */
export function imageFiles(data: DataTransfer | null): File[] {
  return Array.from(data?.files ?? []).filter((f) => f.type.startsWith('image/'))
}

