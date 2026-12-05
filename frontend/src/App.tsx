// App shell and pages (FR-23):  /  landing · /new  paste a request · /review  the result.
// The review and the user's edits are kept in sessionStorage, so a refresh does not lose work (FR-9).
// Nothing is sent anywhere else.
import { useEffect, useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import type { ProjectType, ReviewState } from './types'
import { ApiError, reviewRequest, warmUp } from './lib/api'
import { initialState, reviewReducer, type Action } from './state/reviewReducer'
import { Landing } from './pages/Landing'
import { NewReview } from './pages/NewReview'
import { Review } from './pages/Review'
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

  useEffect(warmUp, [])

  useEffect(() => {
    if (state) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    else sessionStorage.removeItem(STORAGE_KEY)
  }, [state])

  const dispatch = (action: Action) => setState((s) => (s ? reviewReducer(s, action) : s))

  const start = async (text: string, projectType: ProjectType | 'auto') => {
    setBusy(true)
    setError(null)
    try {
      const review = await reviewRequest(text, projectType)
      if (projectType !== 'auto') review.project_type = projectType
      setState(initialState(review))
      navigate('/review')
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Landing hasReview={state !== null} />} />
        <Route path="/new" element={<NewReview busy={busy} error={error} onSubmit={start} />} />
        <Route
          path="/review"
          element={
            state ? (
              <Review state={state} dispatch={dispatch} onNew={() => navigate('/new')} />
            ) : (
              <Navigate to="/new" replace />
            )
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Pages />
    </BrowserRouter>
  )
}
