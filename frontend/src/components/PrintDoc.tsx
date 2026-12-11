// FR-40: "Download PDF" uses the browser's own Print → Save as PDF (no PDF library, nothing sent anywhere).
// The document is drawn into a separate box outside the app, and print CSS (index.css) hides everything else.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { DocModel } from '../lib/documents'
import { DocumentView } from './DocumentView'

export function usePrintDoc() {
  const [doc, setDoc] = useState<DocModel | null>(null)

  useEffect(() => {
    if (!doc) return
    const before = document.title
    document.title = `${doc.title} - ${doc.projectName}` // the PDF's suggested file name
    document.body.classList.add('printing')
    const done = () => {
      document.body.classList.remove('printing')
      document.title = before
      setDoc(null)
    }
    window.addEventListener('afterprint', done, { once: true })
    const t = setTimeout(() => window.print(), 60) // let the box render first
    return () => {
      clearTimeout(t)
      window.removeEventListener('afterprint', done)
    }
  }, [doc])

  const portal = doc
    ? createPortal(
        <div className="print-root" data-testid="print-root">
          <DocumentView doc={doc} />
        </div>,
        document.body,
      )
    : null
  return { print: setDoc, portal }
}
