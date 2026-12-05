// FR-23: the header and footer every public page shares, so the site feels like one real product.
import { Link, NavLink } from 'react-router'
import { Logo } from './ui'

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line/70 bg-canvas/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-5 py-3.5">
        <Link to="/" aria-label="ALIGNORA home" className="rounded-md">
          <Logo />
        </Link>
        <nav aria-label="Main" className="ml-auto flex items-center gap-1 text-sm font-medium sm:gap-2">
          <a href="/#how" className="hidden rounded-lg px-3 py-2 text-muted hover:text-ink sm:inline">
            How it works
          </a>
          <a href="/#who" className="hidden rounded-lg px-3 py-2 text-muted hover:text-ink sm:inline">
            Who it’s for
          </a>
          <NavLink
            to="/new"
            className="rounded-lg bg-ink px-3.5 py-2 font-semibold text-white transition hover:bg-brand-700"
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
      <p className="mt-1">
        Free to use · no sign-up needed · phone numbers and emails are hidden before analysis · built for CodeAstra
        India 2026
      </p>
    </footer>
  )
}
