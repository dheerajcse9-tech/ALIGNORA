// FR-40 / NFR-12: the page a client or developer opens from a shared document link. No account needed.
// It shows exactly one document of one saved version: never the request, the review, notes or other versions.
import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { documentsApi, type SharedDoc } from '../lib/documents'
import { ApiError } from '../lib/api'
import { shortDate } from '../lib/brief'
import { useTitle } from '../lib/useTitle'
import { BrandingContext } from '../lib/billing'
import { Logo } from '../components/ui'
import { DocumentView } from '../components/DocumentView'
import { usePrintDoc } from '../components/PrintDoc'
import { AlertIcon } from '../components/icons'

export function SharedDocument() {
  const { token = '' } = useParams()
  const [shared, setShared] = useState<SharedDoc | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { print, portal } = usePrintDoc()
  useTitle(shared ? `${shared.document.title} · ${shared.document.projectName}` : 'Shared document · ALIGNORA')

  useEffect(() => {
    documentsApi
      .open(token)
      .then(setShared)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not open the document. Please try again.'))
  }, [token])

  return (
    <BrandingContext.Provider value={shared?.branding ?? null}>
      <div className="min-h-screen bg-canvas">
        <header className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 px-4 pt-5 sm:px-6">
          <Logo />
          {shared && (
            <>
              <span className="text-sm text-muted">
                Version v{shared.version} · saved {shortDate(shared.saved_at)} · read-only
              </span>
              <button
                type="button"
                onClick={() => print(shared.document)}
                className="ml-auto rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Download PDF
              </button>
            </>
          )}
        </header>
        <main className="mx-auto max-w-4xl px-4 pt-5 pb-16 sm:px-6">
          {error ? (
            <div role="alert" className="mt-6 rounded-2xl border border-line bg-white p-6">
              <AlertIcon className="text-miss" />
              <p className="mt-3 font-display text-xl font-bold">This link can’t be used</p>
              <p className="mt-1 text-muted">{error}</p>
            </div>
          ) : shared ? (
            <DocumentView doc={shared.document} />
          ) : (
            <p role="status" className="mt-10 text-center text-muted">
              Opening the document…
            </p>
          )}
        </main>
        {portal}
      </div>
    </BrandingContext.Provider>
  )
}
