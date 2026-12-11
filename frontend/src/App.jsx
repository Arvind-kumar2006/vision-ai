import { FileText, House, Image, Info, Leaf, Moon, Pill, ScanEye, ScanLine, Sun } from 'lucide-react'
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
  { page: 'caption', href: '#/caption', short: 'Caption', icon: Image },
  { page: 'prescription', href: '#/prescription', short: 'Prescription', icon: Pill },
  { page: 'label', href: '#/product-label', short: 'Food label', icon: FileText },
  { page: 'plant', href: '#/plant', short: 'Plants', icon: Leaf },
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

function Logo() {
  return (
    <a href="#/" className="flex min-h-11 items-center gap-2.5 text-lg font-semibold text-ink no-underline">
      <span className="grid size-8 place-items-center rounded-control bg-accent text-on-accent">
        <ScanEye className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
      </span>
      Pehchaan
    </a>
  )
}

function ThemeToggle({ theme, onToggle, className = '' }) {
  const Icon = theme === 'dark' ? Sun : Moon
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      className={`grid size-11 place-items-center rounded-control text-ink-2 transition-colors duration-150 hover:bg-raised hover:text-ink ${className}`}
    >
      <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
    </button>
  )
}

/** Desktop (1024 and up): 240 px white sidebar, as in the redesign. */
function Sidebar({ page, theme, onToggleTheme }) {
  const item = (active) =>
    `flex min-h-11 items-center gap-3 rounded-control px-3 text-[15px] no-underline transition-colors duration-150 ${
      active ? 'bg-accent-soft font-semibold text-link' : 'text-ink hover:bg-raised'
    }`
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-hairline bg-card px-4 py-5 lg:flex">
      <Logo />
      <a
        href="#/caption"
        className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-control bg-accent px-4 font-semibold text-on-accent no-underline transition-colors duration-150 hover:bg-accent-hover"
      >
        <ScanLine className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
        Scan a photo
      </a>
      <nav aria-label="Main" className="mt-6 flex flex-1 flex-col gap-1">
        <a href="#/" aria-current={page === 'home' ? 'page' : undefined} className={item(page === 'home')}>
          <House className="size-5 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          Home
        </a>
        <p className="eyebrow mt-5 mb-1 px-3">Tools</p>
        {TOOLS.map(({ page: p, href, short, icon: Icon }) => (
          <a key={p} href={href} aria-current={p === page ? 'page' : undefined} className={item(p === page)}>
            <Icon className="size-5 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
            {short}
          </a>
        ))}
        <a
          href="#/about"
          aria-current={page === 'about' ? 'page' : undefined}
          className={`mt-auto ${item(page === 'about')}`}
        >
          <Info className="size-5 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
          How it works
        </a>
      </nav>
      <div className="mt-3 flex items-center justify-between border-t border-hairline pt-3 text-sm text-ink-2">
        <span>{theme === 'dark' ? 'Dark' : 'Light'} theme</span>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>
    </aside>
  )
}

/** Below 1024: a white top bar with the logo and the tools as a scrollable row. */
function TopBar({ page, theme, onToggleTheme }) {
  const link = (active) =>
    `inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-medium no-underline transition-colors duration-150 ${
      active ? 'border-accent bg-accent text-on-accent' : 'border-control bg-card text-ink hover:bg-raised'
    }`
  return (
    <header className="sticky top-0 z-20 border-b border-hairline bg-card lg:hidden">
      <div className="flex min-h-14 items-center gap-2 px-4">
        <Logo />
        <ThemeToggle theme={theme} onToggle={onToggleTheme} className="ml-auto" />
      </div>
      <nav aria-label="Main" className="flex gap-2 overflow-x-auto px-4 pb-3">
        {TOOLS.map(({ page: p, href, short }) => (
          <a key={p} href={href} aria-current={p === page ? 'page' : undefined} className={link(p === page)}>
            {short}
          </a>
        ))}
        <a href="#/about" aria-current={page === 'about' ? 'page' : undefined} className={link(page === 'about')}>
          How it works
        </a>
      </nav>
    </header>
  )
}

function Footer() {
  return (
    <footer className="mx-auto mt-12 w-full max-w-[960px] border-t border-hairline px-4 py-6 text-sm text-ink-2 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <span>
          <span className="font-medium text-ink">Pehchaan</span> · Photo lo, pehchaano.
        </span>
        <span className="eyebrow">Free · photos not kept</span>
      </div>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-3">
        <span>A student project, not a medical device</span>
        <a href="#/about" className="font-medium text-link hover:underline">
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
    <div className="flex min-h-dvh">
      {/* A button, not href="#main": the hash is the router */}
      <button
        type="button"
        onClick={() => document.getElementById('main')?.focus()}
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-10 focus:rounded-control focus:bg-card focus:px-3 focus:py-2"
      >
        Skip to content
      </button>
      <Sidebar page={page} theme={theme} onToggleTheme={toggleTheme} />
      <div className="flex min-w-0 flex-1 flex-col">
      <TopBar page={page} theme={theme} onToggleTheme={toggleTheme} />
      <main id="main" tabIndex={-1} className={`mx-auto w-full max-w-[720px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10 ${['prescription', 'label', 'plant'].includes(page) ? 'lg:max-w-[1280px]' : 'lg:max-w-[960px]'}`}>
        {page === 'home' && <Home />}
        {page === 'caption' && <Caption />}
        {page === 'prescription' && <Prescription />}
        {page === 'label' && <FoodLabel />}
        {page === 'plant' && <Plant />}
        {page === 'about' && <About />}
      </main>
      <Footer />
      </div>
    </div>
  )
}
