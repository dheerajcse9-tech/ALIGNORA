// FR-41 / NFR-12: the page a client opens from a proposal link. No account needed.
// It shows one version only. Typing a name and clicking "I accept this scope" locks that version for good.
import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { proposalsApi, type PublicProposal } from '../lib/proposalApi'
import { daysText, money, proposalToDoc } from '../lib/proposal'
import { ApiError } from '../lib/api'
import { shortDate } from '../lib/brief'
import { useTitle } from '../lib/useTitle'
import { BrandingContext } from '../lib/billing'
import { Logo } from '../components/ui'
import { DocumentView } from '../components/DocumentView'
import { usePrintDoc } from '../components/PrintDoc'
import { AlertIcon, CheckIcon } from '../components/icons'

export function ProposalAccept() {
  const { token = '' } = useParams()
  const [data, setData] = useState<PublicProposal | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const { print, portal } = usePrintDoc()
  const what = data?.kind === 'change' ? 'Change request' : 'Proposal'
  useTitle(data ? `${what} · ${data.snapshot.projectName}` : 'Proposal · ALIGNORA')

  useEffect(() => {
    proposalsApi
      .open(token)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not open the proposal. Please try again.'))
  }, [token])

  const doc = data
    ? proposalToDoc(data.snapshot, {
        preparedBy: data.freelancer || null,
        version: data.number,
        accepted: data.accepted_at ? { name: data.accepted_name ?? '', at: data.accepted_at } : null,
      })
    : null

  const accept = async () => {
    setBusy(true)
    setFormError(null)
    try {
      setData(await proposalsApi.accept(token, name))
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : 'Could not save your acceptance. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <BrandingContext.Provider value={data?.branding ?? null}>
      <div className="min-h-screen bg-canvas">
        <header className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 px-4 pt-5 sm:px-6">
          <Logo />
          {data && doc && (
            <>
              <span className="text-sm text-muted">
                {what} v{data.number}
                {data.freelancer ? ` from ${data.freelancer}` : ''}
              </span>
              <button
                type="button"
                onClick={() => print(doc)}
                className="ml-auto rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Download PDF
              </button>
            </>
          )}
        </header>
        <main className="mx-auto max-w-4xl space-y-5 px-4 pt-5 pb-16 sm:px-6">
          {error ? (
            <div role="alert" className="mt-6 rounded-2xl border border-line bg-white p-6">
              <AlertIcon className="text-miss" />
              <p className="mt-3 font-display text-xl font-bold">This link can’t be used</p>
              <p className="mt-1 text-muted">{error}</p>
            </div>
          ) : data && doc ? (
            <>
              <section aria-label="Total" className="rounded-2xl border border-line bg-white p-5">
                <p className="text-sm text-muted">{data.kind === 'change' ? 'Effect of this change' : 'Total'}</p>
                <p className="font-display text-3xl font-bold tabular-nums">
                  {data.kind === 'change' ? `+${money(data.snapshot.total)}` : money(data.snapshot.total)}
                </p>
                <p className="text-sm text-muted">
                  {data.kind === 'change'
                    ? `+${daysText(data.snapshot.days)}`
                    : `about ${daysText(data.snapshot.days)} of work`}
                </p>
              </section>

              {data.status === 'accepted' ? (
                <p
                  role="status"
                  className="flex items-start gap-2 rounded-2xl border border-ok-line bg-ok-bg p-4 text-ok"
                >
                  <CheckIcon className="mt-0.5 shrink-0" />
                  <span>
                    <span className="font-semibold">
                      Accepted by {data.accepted_name} on {shortDate(data.accepted_at!)}.
                    </span>{' '}
                    This version is locked: nobody can change it. Any later change comes as a new change request.
                  </span>
                </p>
              ) : (
                <form
                  aria-label="Accept this scope"
                  className="rounded-2xl border border-brand-100 bg-white p-5"
                  onSubmit={(e) => {
                    e.preventDefault()
                    accept()
                  }}
                >
                  <p className="font-display text-lg font-bold">
                    Happy with this {data.kind === 'change' ? 'change' : 'scope'}?
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    Read it below first. When you accept, this version is locked with your name and the time, and it
                    can’t be edited by anyone. Points under “Priced once decided” are not part of the price yet.
                  </p>
                  <label htmlFor="accept-name" className="mt-3 block text-sm font-semibold">
                    Your full name
                  </label>
                  <input
                    id="accept-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    maxLength={80}
                    className="mt-1 w-full max-w-sm rounded-lg border border-line px-3 py-2"
                  />
                  {formError && (
                    <p role="alert" className="mt-2 text-sm font-semibold text-miss">
                      {formError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={busy || name.trim().length < 2}
                    className="mt-3 block rounded-lg bg-brand-600 px-4 py-2.5 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                  >
                    {busy ? 'Saving…' : 'I accept this scope'}
                  </button>
                </form>
              )}
              <DocumentView doc={doc} />
            </>
          ) : (
            <p role="status" className="mt-10 text-center text-muted">
              Opening the proposal…
            </p>
          )}
        </main>
        {portal}
      </div>
    </BrandingContext.Provider>
  )
}
