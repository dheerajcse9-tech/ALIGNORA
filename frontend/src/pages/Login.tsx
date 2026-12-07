// FR-16: log in or create an account (email + password). Reviewing never needs this: it only saves work.
// /login?mode=signup opens "Create account"; ?next=save saves the review you just made after you sign in.
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { account } from '../lib/account'
import { ApiError } from '../lib/api'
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
  const { setUser } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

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
      const user = signup ? await account.signup(name, email, password) : await account.login(email, password)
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
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </label>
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

            {error && (
              <p role="alert" className="flex items-start gap-1.5 text-sm text-miss">
                <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" /> {error}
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
              We don’t send any emails yet, so you can start right away. Email confirmation and password reset are coming
              in the next version.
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
