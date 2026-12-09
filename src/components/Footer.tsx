import { Link, useLocation } from 'react-router-dom'

const NAV_LINKS = [
  { label: 'Generator', to: '/' },
  { label: 'Sandwiches', to: '/sandwiches' },
  { label: 'Community', to: '/community' },
  { label: 'Blog', to: '/blog' },
  { label: 'About', to: '/about' },
  { label: 'Privacy Policy', to: '/privacy' },
  { label: 'Terms of Service', to: '/terms' },
] as const

const SUGGEST_PATH = '/suggest'

const suggestLinkFrom = (pathname: string): string =>
  pathname === SUGGEST_PATH ? SUGGEST_PATH : `${SUGGEST_PATH}?from=${encodeURIComponent(pathname)}`

const linkClass = 'text-sm text-neutral-600 hover:text-primary'

export default function Footer() {
  const { pathname } = useLocation()

  return (
    <footer className="border-t border-neutral-200 bg-neutral-50 py-8">
      <div className="px-6">
        <p className="font-display text-sm font-bold text-neutral-900">Between the Bread</p>
        <nav className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
          {NAV_LINKS.map(({ label, to }) => (
            <Link key={label} to={to} className={linkClass}>
              {label}
            </Link>
          ))}
          <Link to={suggestLinkFrom(pathname)} className={linkClass}>
            Suggest a feature
          </Link>
        </nav>
        <p className="mt-6 text-center text-xs text-neutral-500">
          © 2026 Between the Bread. All rights reserved.
        </p>
      </div>
    </footer>
  )
}
