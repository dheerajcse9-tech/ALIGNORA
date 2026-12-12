// FR-24: the pages behind the emailed links. /forgot asks for the address (the answer never says whether it has an
// account), /reset?token= sets a new password (single use, 1 hour; other sessions end), /verify?token= confirms
// the address. Without email set up on the site, /forgot says so.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { account } from '../lib/account'
import { ApiError } from '../lib/api'
import { useTitle } from '../lib/useTitle'
import { useAuth } from '../state/auth'

const input = 'mt-1 w-full rounded-lg border border-line bg-white px-3 py-2.5 focus:border-brand-500 focus:outline-none'
const button =
  'w-full rounded-xl bg-ink py-3 font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60'
const message = (e: unknown, fallback: string) => (e instanceof ApiError && e.message ? e.message : fallback)

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-md flex-1 px-5 pt-14 pb-16">
        <div className="rounded-2xl border border-line bg-white p-6">
          <h1 className="font-display text-2xl font-bold">{title}</h1>
          {children}
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}

function Alert({ text }: { text: string }) {
  return (
    <p role="alert" className="mt-4 rounded-lg bg-miss-bg px-3 py-2 text-sm text-miss">
      {text}
    </p>
  )
}

export function ForgotPassword() {
  useTitle('Forgot password · ALIGNORA')
  const [email, setEmail] = useState('')
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      setDone((await account.forgot(email)).message)
    } catch (err) {
      setError(message(err, 'Could not send the link. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell title="Forgot your password?">
      {done ? (
        <p role="status" className="mt-3 text-muted">
          {done}
        </p>
      ) : (
        <form onSubmit={submit} className="mt-3 space-y-4">
          <p className="text-sm text-muted">Enter your account’s email address and we’ll email you a link.</p>
          <label className="block text-sm font-medium">
            Email
            <input
              className={input}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button type="submit" disabled={busy} className={button}>
            {busy ? 'Please wait…' : 'Email me a link'}
          </button>
        </form>
      )}
      {error && <Alert text={error} />}
      <p className="mt-5 text-sm">
        <Link to="/login" className="font-semibold text-brand-600 hover:underline">
          Back to log in
        </Link>
      </p>
    </Shell>
  )
}

export function ResetPassword() {
  useTitle('Choose a new password · ALIGNORA')
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const { setUser } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(token ? null : 'This link is incomplete. Ask for a new one.')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      setUser(await account.reset(token, password))
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(message(err, 'Could not change the password. Please try again.'))
      setBusy(false)
    }
  }

  return (
    <Shell title="Choose a new password">
      <form onSubmit={submit} className="mt-3 space-y-4">
        <p className="text-sm text-muted">After this, you are signed in here and signed out everywhere else.</p>
        <label className="block text-sm font-medium">
          New password
          <input
            className={input}
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <span className="mt-1 block text-xs font-normal text-muted">At least 8 characters.</span>
        </label>
        <button type="submit" disabled={busy || !token} className={button}>
          {busy ? 'Please wait…' : 'Save new password'}
        </button>
      </form>
      {error && <Alert text={error} />}
      {error && (
        <p className="mt-4 text-sm">
          <Link to="/forgot" className="font-semibold text-brand-600 hover:underline">
            Ask for a new link
          </Link>
        </p>
      )}
    </Shell>
  )
}

export function VerifyEmail() {
  useTitle('Confirm your email · ALIGNORA')
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const { user, setUser } = useAuth()
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(
    token ? null : { ok: false, text: 'This link is incomplete.' },
  )
  const sent = useRef(false) // the link works once: never send it twice (React may run effects twice in development)

  useEffect(() => {
    if (!token || sent.current) return
    sent.current = true
    account
      .verify(token)
      .then((r) => {
        setResult({ ok: true, text: `Thanks: ${r.email} is confirmed.` })
        // Signed in here: show the confirmed state right away (the dashboard note disappears).
        account
          .me()
          .then(setUser)
          .catch(() => {})
      })
      .catch((e) => setResult({ ok: false, text: message(e, 'Could not confirm the address.') }))
  }, [token, setUser])

  return (
    <Shell title="Confirm your email">
      {!result && (
        <p role="status" className="mt-3 text-muted">
          Checking the link…
        </p>
      )}
      {result?.ok && (
        <p role="status" className="mt-3">
          {result.text}
        </p>
      )}
      {result && !result.ok && <Alert text={`${result.text} You can ask for a new link from My work.`} />}
      <p className="mt-5 text-sm">
        <Link to={user ? '/dashboard' : '/login'} className="font-semibold text-brand-600 hover:underline">
          {user ? 'Go to My work' : 'Log in'}
        </Link>
      </p>
    </Shell>
  )
}
