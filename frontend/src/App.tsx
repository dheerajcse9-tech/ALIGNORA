// App shell: Home (paste) ↔ Review (result). The review and the user's edits are kept in
// sessionStorage, so a refresh does not lose work (FR-9). Nothing is sent anywhere else.
import { useEffect, useState } from 'react'
import type { ProjectType, ReviewState } from './types'
import { ApiError, reviewRequest, warmUp } from './lib/api'
import { initialState, reviewReducer, type Action } from './state/reviewReducer'
import { Home } from './pages/Home'
import { Review } from './pages/Review'

const STORAGE_KEY = 'alignora:review:v1'

function load(): ReviewState | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as ReviewState) : null
  } catch {
    return null
  }
}

export default function App() {
  const [state, setState] = useState<ReviewState | null>(load)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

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
      window.scrollTo(0, 0)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (state) return <Review state={state} dispatch={dispatch} onNew={() => setState(null)} />
  return <Home busy={busy} error={error} onSubmit={start} />
}
