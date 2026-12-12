// FR-16: log in or create an account (email + password, or Google: FR-35). Reviewing never needs this: it only saves work.
// /login?mode=signup opens "Create account"; ?next=save saves the review you just made after you sign in.
// Google sends the browser back to /login?google=ok|cancelled|failed|unavailable (&new=1 for a new account).
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { account, googleMessage, type EmailHint } from '../lib/account'
import { ApiError, LIVE } from '../lib/api'
import { useTitle } from '../lib/useTitle'
import { useAuth } from '../state/auth'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { AlertIcon } from '../components/icons'

const input =
  'mt-1 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100'

export function Login({ onDone }: { onDone: (next: string | null, isNew: boolean) => Promise<void> }) {
  const [params, setParams] = useSearchParams()
  const signup = params.get('mode') === 'signup'
  const next = params.get('next')
  useTitle(`${signup ? 'Create account' : 'Log in'} · ALIGNORA`)
  const google = params.get('google')
  const { user, ready, setUser } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(googleMessage(google))
  const [busy, setBusy] = useState(false)
  const [googleOn, setGoogleOn] = useState(false)
  const [emailOn, setEmailOn] = useState(false) // FR-24: the site can send emails (reset, confirmation)
  const [hint, setHint] = useState<EmailHint | null>(null) // FR-36: "Did you mean …?"
  const [keepEmail, setKeepEmail] = useState(false)
  const finished = useRef(false)

  // Show "Continue with Google" only when the server has its keys.
  useEffect(() => {
    if (!LIVE) return
    account
      .providers()
      .then((p) => {
        setGoogleOn(p.google)
        setEmailOn(!!p.email)
      })
      .catch(() => setGoogleOn(false))
  }, [])

  // Back from Google, signed in: finish what the person was doing (save a guest review, welcome questions…).
  useEffect(() => {
    if (google !== 'ok' || !ready || !user || finished.current) return
    finished.current = true
    void onDone(next, params.get('new') === '1')
  }, [google, ready, user, next, params, onDone])
  // Google said yes but the server has no session for us (e.g. cookies blocked): say so.
  const shown = error ?? (google === 'ok' && ready && !user ? googleMessage('failed') : null)

  const checkEmail = async (value: string) => {
    if (!signup || !LIVE || !value.includes('@')) return setHint(null)
    const result = await account.checkEmail(value).catch(() => null)
    setHint(result && !result.ok ? result : null)
  }

  const switchMode = (toSignup: boolean) => {
    setError(null)
    const p = new URLSearchParams(params)
    if (toSignup) p.set('mode', 'signup')
    else p.delete('mode')
    setParams(p, { replace: true })
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const user = signup ? await account.signup(name, email, password, keepEmail) : await account.login(email, password)
      setUser(user)
      await onDone(next, signup)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.')
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-md flex-1 px-5 pt-10 pb-16">
        {next === 'save' && (
          <p role="status" className="mb-4 rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-700">
            Log in or create a free account to save this review to <b>My work</b>. Your review is kept.
          </p>
        )}
        <div className="rounded-2xl border border-line bg-white p-6 shadow-[0_8px_30px_-12px_rgba(16,19,42,0.15)]">
          <div role="tablist" aria-label="Log in or create an account" className="mb-5 grid grid-cols-2 rounded-xl bg-canvas p-1 text-sm font-semibold">
            {[false, true].map((s) => (
              <button
                key={String(s)}
                type="button"
                role="tab"
                aria-selected={signup === s}
                onClick={() => switchMode(s)}
                className={`rounded-lg py-2 transition ${signup === s ? 'bg-white shadow-sm' : 'text-muted hover:text-ink'}`}
              >
                {s ? 'Create account' : 'Log in'}
              </button>
            ))}
          </div>

          <h1 className="font-display text-2xl font-bold">{signup ? 'Create your free account' : 'Welcome back'}</h1>
          <p className="mt-1 text-sm text-muted">
            {signup ? 'Save your reviews and come back to them any time.' : 'Log in to see your saved work.'}
          </p>

          {googleOn && (
            <>
              <a
                href={account.googleStart(next)}
                className="mt-5 flex w-full items-center justify-center gap-3 rounded-xl border border-line bg-white py-2.5 font-semibold transition hover:bg-canvas focus-visible:ring-4 focus-visible:ring-brand-100"
              >
                <GoogleMark /> Continue with Google
              </a>
              <div className="mt-5 flex items-center gap-3 text-xs text-muted" aria-hidden="true">
                <span className="h-px flex-1 bg-line" /> or with email <span className="h-px flex-1 bg-line" />
              </div>
            </>
          )}

          {google === 'ok' && !shown && (
            <p role="status" className="mt-5 text-sm text-muted">
              Signing you in…
            </p>
          )}

          <form onSubmit={submit} className="mt-5 space-y-4">
            {signup && (
              <label className="block text-sm font-medium">
                Your name
                <input className={input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
              </label>
            )}
            <label className="block text-sm font-medium">
              Email
              <input
                className={input}
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  setHint(null)
                  setKeepEmail(false)
                }}
                onBlur={(e) => void checkEmail(e.target.value)}
                autoComplete="email"
                aria-describedby={hint ? 'email-hint' : undefined}
                required
              />
            </label>
            {hint && !keepEmail && (
              <div id="email-hint" role="status" className="-mt-2 rounded-xl bg-warn-bg px-3 py-2 text-sm text-warn">
                <p>{hint.message}</p>
                {hint.code === 'typo' && hint.suggestion && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEmail(hint.suggestion!)
                        setHint(null)
                      }}
                      className="rounded-lg bg-white px-2.5 py-1 font-semibold text-ink shadow-sm hover:bg-canvas"
                    >
                      Use {hint.suggestion}
                    </button>
                    <button
                      type="button"
                      onClick={() => setKeepEmail(true)}
                      className="rounded-lg px-2.5 py-1 font-semibold underline-offset-2 hover:underline"
                    >
                      No, mine is right
                    </button>
                  </div>
                )}
              </div>
            )}
            <label className="block text-sm font-medium">
              Password
              <input
                className={input}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={signup ? 'new-password' : 'current-password'}
                minLength={signup ? 8 : undefined}
                required
              />
              {signup && <span className="mt-1 block text-xs font-normal text-muted">At least 8 characters.</span>}
            </label>
            {!signup && (
              <p className="-mt-2 text-right text-sm">
                <Link to="/forgot" className="font-medium text-brand-600 hover:underline">
                  Forgot password?
                </Link>
              </p>
            )}

            {shown && (
              <p role="alert" className="flex items-start gap-1.5 text-sm text-miss">
                <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" /> {shown}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-ink py-3 font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
            >
              {busy ? 'Please wait…' : signup ? 'Create account' : 'Log in'}
            </button>
          </form>

          {signup && (
            <p className="mt-4 text-xs text-muted">
              {emailOn
                ? 'We’ll email you a link to confirm your address. You can start right away.'
                : 'This site doesn’t send emails yet, so you can start right away; keep your password safe.'}
              {googleOn ? ' Signing in with Google needs no password at all.' : ''}
            </p>
          )}
        </div>
        <p className="mt-5 text-center text-sm text-muted">
          Just want to try it?{' '}
          <Link to="/new" className="font-semibold text-brand-600 hover:underline">
            Review a request without an account
          </Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  )
}

/** Google's "G", as Google's sign-in button guidelines ask. */
function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.2z" />
      <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.8l7.9-6.2z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-10l-7.9 6.2C6.6 42.6 14.6 48 24 48z" />
    </svg>
  )
}
