// FR-16: "My work", every saved project with its readiness and status. Delete removes it with all its data.
import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { projects, STATUS_LABEL, STATUS_STYLE, timeAgo, type ProjectSummary } from '../lib/account'
import { ApiError } from '../lib/api'
import { PROJECT_TYPE_LABEL } from '../lib/categories'
import { useTitle } from '../lib/useTitle'
import { useAuth } from '../state/auth'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { ArrowRightIcon } from '../components/icons'

function ProjectCard({ p, onDelete }: { p: ProjectSummary; onDelete: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false)
  const bar = p.readiness >= 80 ? 'bg-ok' : p.readiness >= 50 ? 'bg-warn-line' : 'bg-[#c2580e]'
  return (
    <li className="group relative flex flex-col rounded-2xl border border-line bg-white p-5 transition hover:border-brand-500 hover:shadow-[0_8px_30px_-14px_rgba(16,19,42,0.25)]">
      <div className="flex items-start justify-between gap-3">
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[p.status]}`}>
          {STATUS_LABEL[p.status]}
        </span>
        <span className="text-xs text-muted">{timeAgo(p.updated_at)}</span>
      </div>
      <h2 className="mt-3 font-display text-lg leading-snug font-bold">
        {/* The whole card is clickable through this link (a common accessible pattern). */}
        <Link to={`/p/${p.id}`} className="after:absolute after:inset-0 after:rounded-2xl">
          {p.name}
        </Link>
      </h2>
      <p className="text-sm text-muted">
        {PROJECT_TYPE_LABEL[p.project_type as keyof typeof PROJECT_TYPE_LABEL] ?? 'Project'}
      </p>
      <div className="mt-4 flex items-center gap-2 text-sm">
        <div
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-line"
          role="progressbar"
          aria-valuenow={p.readiness}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Readiness"
        >
          <div className={`h-full rounded-full ${bar}`} style={{ width: `${Math.max(p.readiness, 3)}%` }} />
        </div>
        <span className="font-semibold tabular-nums">{p.readiness}%</span>
        <span className="text-muted">ready</span>
      </div>
      <div className="relative z-10 mt-4 flex items-center justify-end gap-2 border-t border-line pt-3 text-sm">
        {confirming ? (
          <>
            <span className="mr-auto text-muted">Delete for good?</span>
            <button type="button" onClick={() => setConfirming(false)} className="rounded-lg px-2.5 py-1 font-medium hover:bg-canvas">
              Cancel
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="rounded-lg bg-miss px-2.5 py-1 font-semibold text-white hover:opacity-90"
            >
              Delete
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label={`Delete ${p.name}`}
            className="rounded-lg px-2.5 py-1 text-muted hover:bg-miss-bg hover:text-miss"
          >
            Delete
          </button>
        )}
      </div>
    </li>
  )
}

export function Dashboard() {
  useTitle('My work · ALIGNORA')
  const { user, ready } = useAuth()
  const [list, setList] = useState<ProjectSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    projects
      .list()
      .then(setList)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load your projects.'))
  }, [user])

  if (ready && !user) return <Navigate to="/login?next=/dashboard" replace />

  const remove = async (id: string) => {
    try {
      await projects.remove(id)
      setList((l) => l?.filter((p) => p.id !== id) ?? null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not delete the project.')
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pt-10 pb-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted">Hi {user?.name.split(' ')[0]} 👋</p>
            <h1 className="font-display text-3xl font-bold tracking-tight">My work</h1>
          </div>
          <Link
            to="/new"
            className="inline-flex items-center gap-2 rounded-xl bg-ink px-5 py-3 font-semibold text-white hover:bg-brand-700"
          >
            New review <ArrowRightIcon />
          </Link>
        </div>

        {error && (
          <p role="alert" className="mt-6 rounded-xl bg-miss-bg px-4 py-3 text-sm text-miss">
            {error}
          </p>
        )}

        {list === null && !error && <p className="mt-10 text-muted">Loading your projects…</p>}

        {list?.length === 0 && (
          <div className="mt-10 rounded-2xl border border-dashed border-line bg-white p-10 text-center">
            <p className="font-display text-xl font-bold">No saved projects yet</p>
            <p className="mx-auto mt-1 max-w-md text-muted">
              Paste a client’s message to start. Every review you make while logged in is saved here automatically.
            </p>
            <Link to="/new" className="mt-5 inline-block rounded-xl bg-ink px-5 py-3 font-semibold text-white hover:bg-brand-700">
              Start your first review
            </Link>
          </div>
        )}

        {list && list.length > 0 && (
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Saved projects">
            {list.map((p) => (
              <ProjectCard key={p.id} p={p} onDelete={() => remove(p.id)} />
            ))}
          </ul>
        )}
      </main>
      <SiteFooter />
    </div>
  )
}
