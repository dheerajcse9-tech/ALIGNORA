// FR-40: Dual Documents. A Project Scope Document for the client and an SRS for the developer, both built by code
// from this review (never by the AI), so they always match the brief. Everyone can preview, copy and print to PDF;
// a saved project can also keep numbered versions and share a no-login link to one document of one version.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReviewState } from '../types'
import {
  buildDoc,
  docToMarkdown,
  documentsApi,
  documentUrl,
  DOC_TITLE,
  type DocKind,
  type DocShareLink,
  type DocVersion,
  type DocVersionSummary,
} from '../lib/documents'
import { ApiError } from '../lib/api'
import { shortDate } from '../lib/brief'
import { copyText } from '../lib/clipboard'
import { DocumentView } from './DocumentView'
import { usePrintDoc } from './PrintDoc'
import { CopyIcon, DocIcon } from './icons'

interface Props {
  state: ReviewState
  onToast: (message: string) => void
  /** Set for a saved project (signed in): versions and share links. */
  projectId?: string
  preparedBy?: string | null
}

const KINDS: { id: DocKind; label: string; who: string }[] = [
  { id: 'client', label: 'Project Scope Document', who: 'For your client' },
  { id: 'srs', label: 'SRS', who: 'For the developer' },
]

const KIND_KEY = 'alignora:doc-kind'

const time = (iso: string) =>
  `${shortDate(iso)}, ${new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`

export function DocumentsTab({ state, onToast, projectId, preparedBy }: Props) {
  // Remember the chosen document while the user moves between tabs
  const [kind, setKindState] = useState<DocKind>(() => (sessionStorage.getItem(KIND_KEY) === 'srs' ? 'srs' : 'client'))
  const setKind = (k: DocKind) => {
    sessionStorage.setItem(KIND_KEY, k)
    setKindState(k)
  }
  const [versions, setVersions] = useState<DocVersionSummary[]>([])
  const [viewing, setViewing] = useState<DocVersion | null>(null) // a saved version instead of the live draft
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { print, portal } = usePrintDoc()

  const draft = useMemo(() => buildDoc(kind, state, { preparedBy }), [kind, state, preparedBy])
  const doc = viewing ? viewing[kind] : draft

  const load = useCallback(() => {
    if (!projectId) return
    documentsApi
      .list(projectId)
      .then(setVersions)
      .catch(() => {})
  }, [projectId])
  useEffect(load, [load])

  const run = async (job: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await job()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    const ok = await copyText(docToMarkdown(doc))
    onToast(ok ? `Copied the ${DOC_TITLE[kind]}. Paste it into email, Notion or Google Docs.` : 'Copy failed: select the text and copy it manually.')
  }

  const saveVersion = () =>
    run(async () => {
      const v = await documentsApi.save(projectId!, buildDoc('client', state, { preparedBy }), buildDoc('srs', state, { preparedBy }))
      setViewing(null)
      load()
      onToast(`Saved both documents as v${v.number}.`)
    })

  const open = (v: DocVersionSummary) => run(async () => setViewing(await documentsApi.get(projectId!, v.id)))

  const share = (v: DocVersionSummary) =>
    run(async () => {
      const link = await documentsApi.share(projectId!, v.id, kind)
      load()
      const ok = await copyText(documentUrl(link.token))
      onToast(ok ? `Link to v${v.number} copied. Anyone with it can read this document, no account needed.` : 'Link created.')
    })

  const cancel = (v: DocVersionSummary, link: DocShareLink) =>
    run(async () => {
      await documentsApi.cancel(projectId!, v.id, link.id)
      load()
      onToast('Link cancelled. It no longer opens.')
    })

  const copyLink = async (link: DocShareLink) => {
    const ok = await copyText(documentUrl(link.token))
    onToast(ok ? 'Link copied.' : 'Copy failed: select the link and copy it manually.')
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">
        Two documents built by code from this review, so they always match the brief. Only the client’s own words
        (from the message or an answer they gave) are written as agreed; your choices are marked as yours; everything
        else says “To be confirmed”.
      </p>

      <div role="radiogroup" aria-label="Which document" className="grid gap-2 sm:grid-cols-2">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            role="radio"
            aria-checked={kind === k.id}
            onClick={() => setKind(k.id)}
            className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
              kind === k.id ? 'border-ink bg-white shadow-sm' : 'border-line bg-white/60 hover:border-muted'
            }`}
          >
            <DocIcon width={20} height={20} className={kind === k.id ? 'text-brand-600' : 'text-muted'} />
            <span>
              <span className="block text-xs text-muted">{k.who}</span>
              <span className="block font-semibold">{k.label}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold hover:border-ink"
        >
          <CopyIcon width={14} height={14} /> Copy as Markdown
        </button>
        <button
          type="button"
          onClick={() => print(doc)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold hover:border-ink"
          title="Opens the print window: choose “Save as PDF”"
        >
          Download PDF
        </button>
        {projectId && (
          <button
            type="button"
            onClick={saveVersion}
            disabled={busy}
            className="rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            Save as v{(versions[0]?.number ?? 0) + 1}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-miss">
          {error}
        </p>
      )}

      {projectId ? (
        versions.length > 0 && (
          <section aria-label="Saved versions" className="rounded-xl border border-line bg-white">
            <p className="border-b border-line px-4 py-2.5 text-sm font-semibold">
              Saved versions <span className="font-normal text-muted">· a saved version never changes</span>
            </p>
            <ul className="divide-y divide-line">
              {versions.map((v) => {
                const live = v.links.find((l) => l.kind === kind && l.active)
                return (
                  <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 text-sm">
                    <span className="font-semibold">v{v.number}</span>
                    <span className="text-muted">{time(v.created_at)}</span>
                    {viewing?.id === v.id && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">Showing</span>}
                    <span className="ml-auto flex flex-wrap gap-2">
                      {viewing?.id !== v.id && (
                        <button type="button" onClick={() => open(v)} disabled={busy} className="font-medium text-brand-600 hover:underline">
                          View
                        </button>
                      )}
                      {live ? (
                        <>
                          <button type="button" onClick={() => copyLink(live)} className="font-medium text-brand-600 hover:underline">
                            Copy {kind === 'client' ? 'client' : 'SRS'} link
                          </button>
                          <button type="button" onClick={() => cancel(v, live)} disabled={busy} className="font-medium text-miss hover:underline">
                            Cancel link
                          </button>
                        </>
                      ) : (
                        <button type="button" onClick={() => share(v)} disabled={busy} className="font-medium text-brand-600 hover:underline">
                          Share {kind === 'client' ? 'client document' : 'SRS'}
                        </button>
                      )}
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      ) : (
        <p className="rounded-xl border border-brand-100 bg-brand-50/60 px-4 py-3 text-sm">
          Want numbered versions (v1, v2…) and a link your client can open without an account? Use{' '}
          <span className="font-semibold">Save to my work</span> at the top of the page.
        </p>
      )}

      {viewing && (
        <p className="flex flex-wrap items-center gap-2 rounded-lg bg-canvas px-3 py-2 text-sm" role="status">
          Showing saved version v{viewing.number} ({time(viewing.created_at)}).
          <button type="button" onClick={() => setViewing(null)} className="font-semibold text-brand-600 hover:underline">
            Back to the current draft
          </button>
        </p>
      )}

      <DocumentView doc={doc} />
      {portal}
    </div>
  )
}
