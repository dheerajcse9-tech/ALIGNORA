// FR-37: the images added on /new, held in this page's memory only (never in storage). Each one is read in the
// browser as soon as it is added; "Understand with AI" sends one image to the server on the user's request.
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
      for (const img of added) {
        readInBrowser(files.current.get(img.id)!, (p) => patch(img.id, { progress: p }))
          .then(({ text, confidence, moneyDoubt }) => {
            const clean = cleanRead(text)
            patch(img.id, { status: 'done', progress: 1, text: clean, confidence, readBy: 'browser', note: readNote(clean, confidence, 'browser', moneyDoubt) })
          })
          .catch(() =>
            patch(img.id, {
              status: 'failed',
              readBy: null,
              note: 'This image could not be read on your device. Try “Understand with AI”, type its text, or remove it.',
            }),
          )
      }
    },
    [patch],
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

  const readWithAi = useCallback(
    async (id: string) => {
      const file = files.current.get(id)
      if (!file) return
      patch(id, { status: 'reading', progress: 0, note: null })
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
        patch(id, { status: 'done', note: e instanceof ApiError ? e.message : 'The AI could not read this image. Please try again.' })
      }
    },
    [patch],
  )

  const setText = useCallback((id: string, text: string) => patch(id, { text }), [patch])
  const setKind = useCallback((id: string, kind: IntakeImage['kind']) => patch(id, { kind }), [patch])

  return { images, errors, add, setText, remove, readWithAi, setKind }
}

/** Image files in a paste or drop (anything else is left alone, so pasting text still works). */
export function imageFiles(data: DataTransfer | null): File[] {
  return Array.from(data?.files ?? []).filter((f) => f.type.startsWith('image/'))
}

