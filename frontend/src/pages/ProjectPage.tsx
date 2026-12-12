// FR-16: a saved project at /p/:id. Same review screen; every edit is saved automatically (like Google Docs).
// FR-17: the Questions tab can send the questions to the client as a no-login form, and shows their answers.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import type { ReviewState } from '../types'
import { projects, STATUS_LABEL, type ProjectStatus } from '../lib/account'
import { ApiError } from '../lib/api'
import { useTitle } from '../lib/useTitle'
import { reviewReducer, type Action } from '../state/reviewReducer'
import { useAuth } from '../state/auth'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { Review } from './Review'
import { ClientLinkPanel } from '../components/ClientLinkPanel'
import { clientLinks, type ClientLink } from '../lib/clientForm'
import { threadFor } from '../lib/answers'
import { splitForReview } from '../lib/questions'

type SaveState = 'saved' | 'saving' | 'error'
const SAVE_DELAY_MS = 800 // wait until the user pauses typing, then save once

function NotFound({ message }: { message: string }) {
  useTitle('Project not found · ALIGNORA')
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto flex max-w-xl flex-1 flex-col items-start justify-center px-5 py-20">
        <p className="font-display text-3xl font-bold">{message}</p>
        <p className="mt-2 text-muted">It may have been deleted, or it belongs to another account.</p>
        <Link to="/dashboard" className="mt-6 rounded-xl bg-ink px-5 py-3 font-semibold text-white hover:bg-brand-700">
          Back to My work
        </Link>
      </main>
      <SiteFooter />
    </div>
  )
}

export function ProjectPage() {
  const { id = '' } = useParams()
  const { user, ready } = useAuth()
  const navigate = useNavigate()
  const [state, setState] = useState<ReviewState | null>(null)
  const [status, setStatus] = useState<ProjectStatus>('draft')
  const [save, setSave] = useState<SaveState>('saved')
  const [error, setError] = useState<string | null>(null)
  const saved = useRef<ReviewState | null>(null) // the version the server has
  const [links, setLinks] = useState<ClientLink[]>([])

  // Client answers: load now, then check again every 30 s and whenever the user comes back to this tab.
  const loadLinks = useCallback(() => {
    clientLinks
      .list(id)
      .then((l) => {
        setLinks(l)
        if (l.some((x) => x.answered_at)) setStatus((st) => (st === 'draft' || st === 'questions_sent' ? 'client_answered' : st))
        else if (l.length > 0) setStatus((st) => (st === 'draft' ? 'questions_sent' : st))
      })
      .catch(() => {})
  }, [id])
  useEffect(() => {
    if (!user) return
    loadLinks()
    const t = setInterval(loadLinks, 30_000)
    window.addEventListener('focus', loadLinks)
    return () => {
      clearInterval(t)
      window.removeEventListener('focus', loadLinks)
    }
  }, [user, loadLinks])

  useEffect(() => {
    if (!user) return
    projects
      .get(id)
      .then((p) => {
        saved.current = p.state
        setState(p.state)
        setStatus(p.status)
      })
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? 'Project not found' : 'Could not open the project'))
  }, [id, user])

  // Autosave: after each change, wait for a short pause, then send the latest version once.
  useEffect(() => {
    if (!state || state === saved.current) return
    setSave('saving')
    const t = setTimeout(() => {
      projects
        .save(id, state)
        .then(() => {
          saved.current = state
          setSave('saved')
        })
        .catch(() => setSave('error'))
    }, SAVE_DELAY_MS)
    return () => clearTimeout(t)
  }, [state, id])

  // Leaving the page with an unsaved change: send it now instead of losing it.
  const latest = useRef(state)
  useEffect(() => {
    latest.current = state
  }, [state])
  useEffect(
    () => () => {
      if (latest.current && latest.current !== saved.current) projects.save(id, latest.current).catch(() => {})
    },
    [id],
  )

  if (ready && !user) return <Navigate to={`/login?next=/p/${id}`} replace />
  if (error) return <NotFound message={error} />
  if (!state)
    return (
      <div className="flex min-h-screen items-center justify-center text-muted" role="status">
        Opening your project…
      </div>
    )

  const dispatch = (a: Action) => setState((s) => (s ? reviewReducer(s, a) : s))

  const changeStatus = async (next: ProjectStatus) => {
    const before = status
    setStatus(next)
    await projects.setStatus(id, next).catch(() => setStatus(before))
  }

  const toolbar = (
    <>
      <Link to="/dashboard" className="rounded-lg px-2 py-1.5 font-medium text-muted hover:text-ink">
        ← My work
      </Link>
      <label className="flex items-center gap-1.5 text-muted">
        <span className="sr-only">Project status</span>
        <select
          value={status}
          onChange={(e) => changeStatus(e.target.value as ProjectStatus)}
          className="rounded-lg border border-line bg-white px-2 py-1.5 text-sm font-medium text-ink"
        >
          {Object.entries(STATUS_LABEL).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <span
        role="status"
        className={`text-xs whitespace-nowrap ${save === 'error' ? 'font-semibold text-miss' : 'text-muted'}`}
      >
        {save === 'saved' ? '✓ Saved' : save === 'saving' ? 'Saving…' : 'Not saved: check your connection'}
      </span>
    </>
  )

  const questionsExtra = {
    client: {
      projectId: id,
      thread: (questionId: string) => threadFor(links, questionId),
      onChange: loadLinks,
      panel: (
        <ClientLinkPanel
          projectId={id}
          projectName={state.edits.projectName ?? state.review.project_name}
          toSend={splitForReview(state.review).shortlist}
          links={links}
          onChange={loadLinks}
          language={state.clientLanguage ?? 'en'}
        />
      ),
    },
  }

  return (
    <Review
      state={state}
      dispatch={dispatch}
      onNew={() => navigate('/new')}
      toolbar={toolbar}
      questionsExtra={questionsExtra}
      documentsExtra={{ projectId: id, preparedBy: user?.name ?? null }}
      initialTab={status === 'client_answered' ? 'questions' : 'review'}
    />
  )
}
