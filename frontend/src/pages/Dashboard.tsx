// FR-16: "My work", every saved project with its readiness and status. Delete removes it with all its data.
// FR-22: team projects are listed too, with the team's name and who edited them last; a filter picks one workspace.
import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router'
import {
  account,
  editedBy,
  inWorkspace,
  projects,
  STATUS_LABEL,
  STATUS_STYLE,
  teams,
  timeAgo,
  type ProjectSummary,
  type Team,
  type Workspace,
} from '../lib/account'
import { ApiError } from '../lib/api'
import { PROJECT_TYPE_LABEL } from '../lib/categories'
import { orderedSamples, roleLine, tipsFor } from '../lib/profile'
import { useTitle } from '../lib/useTitle'
import { useAuth } from '../state/auth'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { ArrowRightIcon, SparkIcon } from '../components/icons'

function ProjectCard({
  p,
  me,
  canDelete,
  onDelete,
}: {
  p: ProjectSummary
  me?: string
  canDelete: boolean
  onDelete: () => Promise<void>
}) {
  const edited = editedBy(p, me)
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
        {p.team_name && (
          <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">
            {p.team_name}
          </span>
        )}
      </p>
      {edited && <p className="mt-1 text-xs text-muted">{edited}</p>}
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
        {!canDelete ? (
          <span className="mr-auto text-xs text-muted">Made by {p.owner_name?.split(' ')[0] ?? 'a teammate'}</span>
        ) : confirming ? (
          <>
            <span className="mr-auto text-muted">Delete for good?</span>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="rounded-lg px-2.5 py-1 font-medium hover:bg-canvas"
            >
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
  const [myTeams, setMyTeams] = useState<Team[]>([])
  const [emailOn, setEmailOn] = useState(false) // FR-24
  const [verifyNote, setVerifyNote] = useState<string | null>(null)
  const [ws, setWs] = useState<Workspace>('all')

  useEffect(() => {
    if (!user) return
    projects
      .list()
      .then(setList)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load your projects.'))
    teams
      .list()
      .then(setMyTeams)
      .catch(() => setMyTeams([]))
    account
      .providers()
      .then((p) => setEmailOn(!!p.email))
      .catch(() => setEmailOn(false))
  }, [user])

  const resend = async () => {
    try {
      setVerifyNote((await account.resendVerification()).message)
    } catch (e) {
      setVerifyNote(e instanceof ApiError ? e.message : 'Could not send the link.')
    }
  }
  const shown = list?.filter((p) => inWorkspace(p, ws)) ?? null

  if (ready && !user) return <Navigate to="/login?next=/dashboard" replace />
  const profile = user?.profile ?? null
  const tips = tipsFor(profile)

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
            <p className="mt-1 text-muted">
              {roleLine(profile)}{' '}
              {profile && (
                <Link
                  to="/welcome?next=/dashboard"
                  className="text-sm font-medium whitespace-nowrap text-brand-600 hover:underline"
                >
                  Change my answers
                </Link>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/teams"
              className="rounded-xl border border-line bg-white px-4 py-3 font-semibold hover:border-ink"
            >
              Teams
            </Link>
            <Link
              to="/new"
              className="inline-flex items-center gap-2 rounded-xl bg-ink px-5 py-3 font-semibold text-white hover:bg-brand-700"
            >
              New review <ArrowRightIcon />
            </Link>
          </div>
        </div>

        {user && emailOn && user.email_verified === false && (
          <div
            role="status"
            className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-warn-line bg-warn-bg px-4 py-3 text-sm"
          >
            <span className="font-semibold">Confirm your email</span>
            <span className="text-muted">
              {verifyNote ?? `We sent a link to ${user.email}. It lets you reset your password if you forget it.`}
            </span>
            <button type="button" onClick={resend} className="ml-auto font-semibold text-brand-700 hover:underline">
              Send the link again
            </button>
          </div>
        )}

        {user && profile === null && (
          <Link
            to="/welcome?next=/dashboard"
            className="mt-6 flex items-center gap-4 rounded-2xl border border-brand-100 bg-gradient-to-r from-brand-50 to-white p-4 hover:border-brand-500"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 shadow-sm">
              <SparkIcon width={20} height={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Make this dashboard yours</span>
              <span className="block text-sm text-muted">
                3 quick questions: who you are, what you build, where requests come from.
              </span>
            </span>
            <ArrowRightIcon className="shrink-0 text-brand-600" />
          </Link>
        )}

        {tips.length > 0 && (
          <section aria-label="Tips for you" className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tips.map((t) => (
              <div key={t.title} className="rounded-2xl border border-line bg-white p-4">
                <p className="text-xs font-semibold tracking-wide text-brand-600 uppercase">Tip · {t.title}</p>
                <p className="mt-1 text-sm">{t.text}</p>
              </div>
            ))}
          </section>
        )}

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
            <Link
              to="/new"
              className="mt-5 inline-block rounded-xl bg-ink px-5 py-3 font-semibold text-white hover:bg-brand-700"
            >
              Start your first review
            </Link>
            <p className="mt-8 text-sm font-medium">Or see how it works with a sample:</p>
            <div className="mx-auto mt-2 grid max-w-2xl gap-2 sm:grid-cols-3">
              {orderedSamples(profile).map((s) => (
                <Link
                  key={s.id}
                  to={`/new?sample=${s.id}`}
                  className="rounded-xl border border-line px-3 py-2 text-left transition hover:border-brand-500 hover:bg-brand-50"
                >
                  <span className="block text-sm font-semibold">{s.title}</span>
                  <span className="block text-xs text-muted">{s.hint}</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {list && list.length > 0 && myTeams.length > 0 && (
          <div role="group" aria-label="Show projects from" className="mt-8 flex flex-wrap gap-2">
            {(
              [['all', 'All'], ['personal', 'Personal'], ...myTeams.map((t) => [t.id, t.name])] as [string, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={ws === id}
                onClick={() => setWs(id)}
                className={`rounded-full border px-3 py-1 text-sm font-medium ${
                  ws === id ? 'border-ink bg-ink text-white' : 'border-line bg-white hover:border-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {shown && list && list.length > 0 && (
          <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Saved projects">
            {shown.map((p) => (
              <ProjectCard
                key={p.id}
                p={p}
                me={user?.id}
                canDelete={p.owner_id === user?.id || myTeams.some((t) => t.id === p.team_id && t.role === 'owner')}
                onDelete={() => remove(p.id)}
              />
            ))}
            {shown.length === 0 && <li className="text-muted">No projects here yet.</li>}
          </ul>
        )}
      </main>
      <SiteFooter />
    </div>
  )
}
