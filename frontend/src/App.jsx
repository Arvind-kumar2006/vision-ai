import { Moon, ScanEye, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import About from './pages/About'
import Caption from './pages/Caption'
import FoodLabel from './pages/FoodLabel'
import Home from './pages/Home'
import Plant from './pages/Plant'
import Prescription from './pages/Prescription'

// Hash routes, so a page can be linked and survives a reload (no router needed).
const ROUTES = {
  '#/caption': 'caption',
  '#/prescription': 'prescription',
  '#/product-label': 'label',
  '#/plant': 'plant',
  '#/about': 'about',
}
const pageFromHash = () => ROUTES[window.location.hash] ?? 'home'

const TOOLS = [
  { page: 'caption', href: '#/caption', short: 'Caption' },
  { page: 'prescription', href: '#/prescription', short: 'Prescription' },
  { page: 'label', href: '#/product-label', short: 'Food label' },
  { page: 'plant', href: '#/plant', short: 'Plant' },
]

function useTheme() {
  const [theme, setTheme] = useState(() => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'))
  useEffect(() => {
    if (theme === 'dark') document.documentElement.dataset.theme = 'dark'
    else delete document.documentElement.dataset.theme
    try {
      localStorage.setItem('theme', theme)
    } catch {
      // storage blocked: the choice lasts for this visit only
    }
  }, [theme])
  return [theme, () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))]
}

function Header({ page, theme, onToggleTheme }) {
  const link = (active) =>
    `inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-medium no-underline transition-colors duration-150 ${
      active ? 'bg-accent-soft text-ink' : 'text-ink-2 hover:bg-raised hover:text-ink'
    }`
  return (
    <header className="sticky top-0 z-20 border-b border-hairline bg-page/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 px-4 sm:px-6">
        <a href="#/" className="flex min-h-16 items-center gap-2.5 text-lg font-semibold text-ink no-underline">
          <span className="grid size-9 place-items-center rounded-full bg-accent text-on-accent">
            <ScanEye className="size-[18px]" strokeWidth={2} aria-hidden="true" />
          </span>
          Pehchaan
        </a>
        <nav
          aria-label="Main"
          className="order-3 -mx-4 flex w-[calc(100%+2rem)] gap-1 overflow-x-auto px-4 pb-3 md:order-none md:mx-0 md:ml-auto md:w-auto md:overflow-visible md:px-0 md:pb-0"
        >
          {TOOLS.map(({ page: p, href, short }) => (
            <a key={p} href={href} aria-current={p === page ? 'page' : undefined} className={link(p === page)}>
              {short}
            </a>
          ))}
          <a href="#/about" aria-current={page === 'about' ? 'page' : undefined} className={link(page === 'about')}>
            How it works
          </a>
        </nav>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="ml-auto grid size-11 place-items-center rounded-full border border-hairline bg-card text-ink-2 transition-colors duration-150 hover:text-ink md:ml-2"
        >
          {theme === 'dark' ? (
            <Sun className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Moon className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </div>
    </header>
  )
}

function Footer() {
  return (
    <footer className="mx-auto mt-12 w-full max-w-6xl border-t border-hairline px-4 py-6 text-sm text-ink-2 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <span>
          <span className="font-medium text-ink">Pehchaan</span> · Photo lo, pehchaano.
        </span>
        <span className="font-mono text-xs uppercase tracking-[0.08em] text-ink-3">Free · photos not kept</span>
      </div>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-3">
        <span>A student project, not a medical device</span>
        <a href="#/about" className="text-link underline underline-offset-4">
          How it works
        </a>
        <span>Additive names from Open Food Facts (ODbL)</span>
      </p>
    </footer>
  )
}

export default function App() {
  const [page, setPage] = useState(pageFromHash)
  const [theme, toggleTheme] = useTheme()

  useEffect(() => {
    const onHash = () => {
      setPage(pageFromHash())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  return (
    <div className="flex min-h-dvh flex-col">
      {/* A button, not href="#main": the hash is the router */}
      <button
        type="button"
        onClick={() => document.getElementById('main')?.focus()}
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-10 focus:rounded-control focus:bg-card focus:px-3 focus:py-2"
      >
        Skip to content
      </button>
      <Header page={page} theme={theme} onToggleTheme={toggleTheme} />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        {page === 'home' && <Home />}
        {page === 'caption' && <Caption />}
        {page === 'prescription' && <Prescription />}
        {page === 'label' && <FoodLabel />}
        {page === 'plant' && <Plant />}
        {page === 'about' && <About />}
      </main>
      <Footer />
    </div>
  )
}
