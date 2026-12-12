// FR-23: the header and footer every public page shares, so the site feels like one real product.
import { Link, NavLink, useNavigate } from 'react-router'
import { LIVE } from '../lib/api'
import { useAuth } from '../state/auth'
import { Logo } from './ui'

const navLink = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-2 py-2 whitespace-nowrap hover:text-ink sm:px-3 ${isActive ? 'text-ink' : 'text-muted'}`

/** Signed in: "My work" + name + Log out. Guest: Log in. Nothing in demo mode (no server, no accounts). */
export function AccountLinks({ compact = false }: { compact?: boolean }) {
  const { user, ready, logout } = useAuth()
  const navigate = useNavigate()
  if (!LIVE || !ready) return null
  if (!user)
    return (
      <NavLink to="/login" className={navLink}>
        Log in
      </NavLink>
    )
  return (
    <>
      <NavLink to="/dashboard" className={navLink}>
        My work
      </NavLink>
      {!compact && (
        <span className="hidden max-w-32 truncate px-1 text-muted md:inline" title={user.email}>
          {user.name}
        </span>
      )}
      <button
        type="button"
        onClick={async () => {
          await logout()
          navigate('/')
        }}
        className="rounded-lg px-2 py-2 text-muted hover:text-ink sm:px-3"
      >
        Log out
      </button>
    </>
  )
}

export function SiteHeader() {
  const { user } = useAuth()
  return (
    <header className="sticky top-0 z-20 border-b border-line/70 bg-canvas/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-5 py-3.5 sm:gap-4">
        <Link to={user ? '/dashboard' : '/'} aria-label="ALIGNORA home" className="rounded-md">
          <Logo />
        </Link>
        <nav aria-label="Main" className="ml-auto flex items-center gap-0.5 text-sm font-medium sm:gap-1">
          {!user && (
            <>
              <a href="/#how" className="hidden rounded-lg px-3 py-2 text-muted hover:text-ink md:inline">
                How it works
              </a>
              <a href="/#who" className="hidden rounded-lg px-3 py-2 text-muted hover:text-ink md:inline">
                Who it’s for
              </a>
            </>
          )}
          {/* FR-34. On a phone a signed-in header is already full, so the guide is then reached from the footer. */}
          <NavLink to="/guide" className={(a) => `${navLink(a)} ${user ? 'hidden sm:inline' : ''}`}>
            <span className="sm:hidden">Guide</span>
            <span className="hidden sm:inline">Demo guide</span>
          </NavLink>
          <NavLink to="/pricing" className={(a) => `${navLink(a)} hidden md:inline`}>
            Pricing
          </NavLink>
          <AccountLinks />
          <NavLink
            to="/new"
            className="ml-1 rounded-lg bg-ink px-3 py-2 sm:px-3.5 font-semibold whitespace-nowrap text-white transition hover:bg-brand-700"
          >
            New review
          </NavLink>
        </nav>
      </div>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line py-8 text-center text-xs text-muted">
      <p className="font-display text-sm font-medium text-ink">From Vision to Clarity. From Clarity to Creation.</p>
      <p className="mt-3">
        <Link to="/guide" className="font-semibold text-brand-700 hover:underline">
          Hackathon Demo Guide
        </Link>
        <span aria-hidden> · </span>
        <Link to="/accuracy" className="font-semibold text-brand-700 hover:underline">
          Accuracy scorecard
        </Link>
        <span aria-hidden> · </span>
        <Link to="/pricing" className="font-semibold text-brand-700 hover:underline">
          Plans (test mode)
        </Link>
      </p>
      <p className="mt-1">
        Free to use · no sign-up needed · phone numbers and emails are hidden before analysis · built for CodeAstra
        India 2026
      </p>
    </footer>
  )
}
