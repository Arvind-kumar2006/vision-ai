import { AlertCircle, AlertTriangle, ChevronDown, Clock, CloudOff, Info } from 'lucide-react'

/** Shared building blocks. Warm paper, peach pill buttons, soft round cards, one handwritten accent word. */

const BTN = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-medium transition-[background-color,box-shadow,transform] duration-150 ease-out active:translate-y-px disabled:cursor-not-allowed disabled:shadow-none'
const VARIANTS = {
  primary: 'bg-accent text-on-accent shadow-peach hover:bg-accent-hover disabled:bg-raised disabled:text-ink-3',
  secondary: 'border border-control bg-card text-ink hover:bg-raised disabled:border-hairline disabled:text-ink-3',
  dark: 'bg-dark text-on-dark hover:opacity-90 dark:border dark:border-hairline',
  text: 'min-h-11 px-1 text-link underline underline-offset-4 hover:opacity-80',
}

/** Link styled like a Button (same variants). */
export function ButtonLink({ variant = 'secondary', className = '', children, ...props }) {
  return (
    <a className={`${BTN} no-underline ${VARIANTS[variant]} ${className}`} {...props}>
      {children}
    </a>
  )
}

/** The one handwritten coral word in a heading. */
export function Hand({ children }) {
  return <span className="hand">{children}</span>
}

/** Page opening: mono eyebrow, heading with a <Hand> word, one line of plain sub-copy. */
export function PageHead({ eyebrow, children, sub, as: Tag = 'h1', size = 'page', className = '' }) {
  const sizes = {
    page: 'text-3xl sm:text-[2.75rem] sm:leading-[1.1]',
    section: 'text-2xl sm:text-3xl',
  }
  return (
    <div className={`reveal space-y-2 ${className}`}>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <Tag className={`font-semibold tracking-tight text-ink ${sizes[size]}`}>{children}</Tag>
      {sub && <p className="max-w-2xl text-lg text-ink-2">{sub}</p>}
    </div>
  )
}

/** Soft tinted panel: sage (privacy, calm), lavender (AI), peach (checks), warning. */
export function Tint({ tone = 'sage', className = '', children }) {
  const tones = {
    sage: 'bg-sage text-ink [&_.tint-ink]:text-sage-ink',
    lav: 'bg-lav text-ink [&_.tint-ink]:text-lav-ink',
    peach: 'bg-accent-soft text-ink [&_.tint-ink]:text-link',
    warning: 'border border-warning-line bg-warning-soft text-ink [&_.tint-ink]:text-warning',
  }
  return <div className={`rounded-card p-5 sm:p-6 ${tones[tone]} ${className}`}>{children}</div>
}

export function Button({ variant = 'secondary', className = '', children, ...props }) {
  return (
    <button type="button" className={`${BTN} ${VARIANTS[variant]} ${className}`} {...props}>
      {children}
    </button>
  )
}

export function Card({ as: Tag = 'section', className = '', children, ...props }) {
  return (
    <Tag className={`rounded-card border border-hairline bg-card shadow-card ${className}`} {...props}>
      {children}
    </Tag>
  )
}

export function CardBody({ className = '', children }) {
  return <div className={`space-y-4 p-5 sm:p-7 ${className}`}>{children}</div>
}

/** The signature: where a value or answer came from, in small mono text. */
export function Source({ children, tone = 'neutral', className = '' }) {
  const tones = {
    neutral: 'border-hairline text-ink-3',
    warning: 'border-warning-line bg-warning-soft text-warning',
  }
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-tag border px-2 font-mono text-xs leading-5 ${tones[tone]} ${className}`}>
      {children}
    </span>
  )
}

const BANNERS = {
  info: { icon: Info, cls: 'border-hairline bg-raised', ic: 'text-link' },
  warning: { icon: AlertTriangle, cls: 'border-warning-line bg-warning-soft', ic: 'text-warning' },
  error: { icon: AlertCircle, cls: 'border-danger-line bg-danger-soft', ic: 'text-danger' },
  limit: { icon: Clock, cls: 'border-warning-line bg-warning-soft', ic: 'text-warning' },
  offline: { icon: CloudOff, cls: 'border-warning-line bg-warning-soft', ic: 'text-warning' },
}

export function Banner({ kind = 'info', title, children, role = 'status', className = '' }) {
  const b = BANNERS[kind]
  const Icon = b.icon
  return (
    <div role={role} className={`flex gap-3 rounded-control border p-3 text-sm sm:px-4 ${b.cls} ${className}`}>
      <Icon className={`mt-0.5 size-[18px] shrink-0 ${b.ic}`} strokeWidth={1.75} aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        {title && <p className="font-medium text-ink">{title}</p>}
        {children && <div className="text-ink">{children}</div>}
      </div>
    </div>
  )
}

export function Disclosure({ title, hint, icon: Icon, defaultOpen = false, children }) {
  return (
    <details className="group border-t border-hairline" open={defaultOpen}>
      <summary className="flex min-h-12 items-center gap-2 py-2 font-medium">
        {Icon && <Icon className="size-[18px] text-ink-3" strokeWidth={1.75} aria-hidden="true" />}
        <span>{title}</span>
        {hint && <span className="text-sm font-normal text-ink-3">{hint}</span>}
        <ChevronDown className="chev ml-auto size-[18px] text-ink-3" strokeWidth={1.75} aria-hidden="true" />
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  )
}

export function Disclaimer({ children }) {
  return (
    <p className="flex gap-2 rounded-control bg-lav p-3 text-xs text-ink-2">
      <Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}

export function Spinner({ className = 'size-[18px]' }) {
  return (
    <span
      className={`inline-block animate-spin rounded-full border-2 border-current border-r-transparent ${className}`}
      aria-hidden="true"
    />
  )
}

export function Muted({ children, className = '' }) {
  return <p className={`text-sm text-ink-2 ${className}`}>{children}</p>
}
