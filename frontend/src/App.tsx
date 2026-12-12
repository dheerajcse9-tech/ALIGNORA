// App shell and pages (FR-23):  /  landing · /new  paste a request · /review  a guest's result ·
// /login · /dashboard  My work · /p/:id  a saved project (FR-16).
// A guest's review and edits are kept in sessionStorage, so a refresh does not lose work (FR-9).
// When logged in, every new review is saved to My work automatically.
import { useCallback, useEffect, useRef, useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import type { DesignRef, ProjectType, ReviewState } from './types'
import { ApiError, LIVE, reviewRequest, warmUp } from './lib/api'
import { projects } from './lib/account'
import { initialState, reviewReducer, type Action } from './state/reviewReducer'
import { Landing } from './pages/Landing'
import { NewReview, type ReviewRun } from './pages/NewReview'
import { replayEvents } from './lib/steps'
import type { RequestPart } from './lib/intake'
import { Review } from './pages/Review'
import { Login } from './pages/Login'
import { Dashboard } from './pages/Dashboard'
import { ProjectPage } from './pages/ProjectPage'
import { ClientForm } from './pages/ClientForm'
import { SharedDocument } from './pages/SharedDocument'
import { ProposalAccept } from './pages/ProposalAccept'
import { Welcome } from './pages/Welcome'
import { Guide } from './pages/Guide'
import { Accuracy } from './pages/Accuracy'
import { Pricing } from './pages/Pricing'
import { Teams } from './pages/Teams'
import { JoinTeam } from './pages/JoinTeam'
import { ForgotPassword, ResetPassword, VerifyEmail } from './pages/EmailPages'
import { AuthProvider } from './components/AuthProvider'
import { useAuth } from './state/auth'
import { SiteFooter, SiteHeader } from './components/SiteHeader'
import { useTitle } from './lib/useTitle'

const STORAGE_KEY = 'alignora:review:v1'

function load(): ReviewState | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as ReviewState) : null
  } catch {
    return null
  }
}

/** A new page starts at the top, like on any website. Links to a #section are left alone. */
function ScrollToTop() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

function NotFound() {
  useTitle('Page not found · ALIGNORA')
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto flex max-w-xl flex-1 flex-col items-start justify-center px-5 py-20">
        <p className="font-display text-5xl font-bold">404</p>
        <p className="mt-3 text-lg text-muted">This page doesn’t exist.</p>
        <Link to="/" className="mt-6 rounded-xl bg-ink px-5 py-3 font-semibold text-white hover:bg-brand-700">
          Go to the home page
        </Link>
      </main>
      <SiteFooter />
    </div>
  )
}

function Pages() {
  const [state, setState] = useState<ReviewState | null>(load)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const { user } = useAuth()
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(warmUp, [])

  useEffect(() => {
    if (state) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    else sessionStorage.removeItem(STORAGE_KEY)
  }, [state])

  const dispatch = (action: Action) => setState((s) => (s ? reviewReducer(s, action) : s))

  // FR-26: the live steps of the running review, and a way to wait until the screen has shown them all.
  const [run, setRun] = useState<ReviewRun | null>(null)
  const played = useRef<(() => void) | null>(null)
  const onPlayed = useCallback(() => played.current?.(), [])

  const start = async (
    text: string,
    projectType: ProjectType | 'auto',
    parts?: RequestPart[],
    aidsOff?: string[],
    references?: DesignRef[],
  ) => {
    setBusy(true)
    setError(null)
    setRun({ events: [], finished: false, cached: false, startedAt: Date.now() })
    try {
      let cached = false
      const review = await reviewRequest(
        text,
        projectType,
        (e) => {
          if (e.type === 'cached') cached = true
          else setRun((r) => r && { ...r, events: [...r.events, e.step] })
        },
        parts,
        aidsOff,
        references,
      )
      // A remembered review: show the steps recorded when it really ran.
      if (cached) setRun((r) => r && { ...r, cached: true, events: replayEvents(review.steps ?? []) })
      await new Promise<void>((resolve) => {
        played.current = resolve
        setRun((r) => r && { ...r, finished: true })
        setTimeout(resolve, 8000) // never wait forever for the animation
      })
      if (projectType !== 'auto') review.project_type = projectType
      const fresh = initialState(review)
      setState(fresh)
      if (user) {
        // Logged in: keep it in My work straight away. If saving fails, the review is still shown.
        const saved = await projects.create(fresh).catch(() => null)
        if (saved) return navigate(`/p/${saved.id}`)
      }
      navigate('/review')
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
      setRun(null)
      played.current = null
    }
  }

  /** Guest → "Save to my work". A brand-new account answers the welcome questions first (FR-27). */
  const saveGuestReview = async (welcome = false) => {
    if (!state) return
    setSaveError(null)
    try {
      const saved = await projects.create(state)
      setState(null) // it lives in My work now
      const to = `/p/${saved.id}`
      navigate(welcome ? `/welcome?next=${encodeURIComponent(to)}` : to, { replace: true })
    } catch (e) {
      setSaveError(e instanceof ApiError ? e.message : 'Could not save. Please try again.')
      navigate('/review', { replace: true })
    }
  }

  /** After logging in: finish what the user was doing. */
  const afterLogin = async (next: string | null, isNew: boolean) => {
    if (next === 'save' && state) return saveGuestReview(isNew)
    const to = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'
    navigate(isNew ? `/welcome?next=${encodeURIComponent(to)}` : to, { replace: true })
  }

  const guestToolbar = LIVE ? (
    <>
      <button
        type="button"
        onClick={() => (user ? saveGuestReview() : navigate('/login?next=save'))}
        className="rounded-lg border border-brand-500 bg-brand-50 px-3 py-2 font-semibold text-brand-700 hover:bg-brand-100"
      >
        Save to my work
      </button>
      {saveError && (
        <span role="alert" className="text-xs text-miss">
          {saveError}
        </span>
      )}
    </>
  ) : undefined

  const guestHint = LIVE ? (
    <p className="rounded-xl border border-brand-100 bg-brand-50/60 p-4 text-sm">
      <b>Want your client to answer in a simple form?</b> Save this review to My work, then send them a link: they tap
      their answers on a phone, no account needed.{' '}
      <button
        type="button"
        onClick={() => (user ? saveGuestReview() : navigate('/login?next=save'))}
        className="font-semibold text-brand-600 hover:underline"
      >
        Save to my work →
      </button>
    </p>
  ) : undefined

  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Landing hasReview={state !== null} />} />
        <Route path="/new" element={<NewReview busy={busy} run={run} onPlayed={onPlayed} error={error} onSubmit={start} />} />
        <Route
          path="/review"
          element={
            state ? (
              <Review
                state={state}
                dispatch={dispatch}
                onNew={() => navigate('/new')}
                toolbar={guestToolbar}
                questionsExtra={{ hint: guestHint }}
              />
            ) : (
              <Navigate to="/new" replace />
            )
          }
        />
        <Route path="/login" element={<Login onDone={afterLogin} />} />
        <Route path="/welcome" element={<Welcome />} />
        <Route path="/guide" element={<Guide />} />
        <Route path="/accuracy" element={<Accuracy />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/teams" element={<Teams />} />
        <Route path="/join/:token" element={<JoinTeam />} />
        <Route path="/forgot" element={<ForgotPassword />} />
        <Route path="/reset" element={<ResetPassword />} />
        <Route path="/verify" element={<VerifyEmail />} />
        <Route path="/p/:id" element={<ProjectPage />} />
        <Route path="/c/:token" element={<ClientForm />} />
        <Route path="/d/:token" element={<SharedDocument />} />
        <Route path="/q/:token" element={<ProposalAccept />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Pages />
      </AuthProvider>
    </BrowserRouter>
  )
}
