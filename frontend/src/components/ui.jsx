import { AlertCircle, AlertTriangle, ChevronDown, Clock, CloudOff, Info } from 'lucide-react'

/** Shared building blocks (Pehchaan redesign): 48 px buttons with radius 8, one petrol primary per screen,
    white groups with hairlines, no shadows. */

const BTN = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-control px-5 text-base font-semibold transition-colors duration-150 ease-out disabled:cursor-not-allowed [&_svg]:size-[18px]'
const VARIANTS = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover disabled:bg-raised disabled:text-ink-3',
  secondary: 'border border-control bg-card text-ink hover:bg-raised disabled:border-hairline disabled:text-ink-3',
  dark: 'bg-accent text-on-accent hover:bg-accent-hover',
  danger: 'border border-danger bg-card text-danger hover:bg-danger-soft',
  text: 'min-h-11 px-1 font-semibold text-link hover:underline hover:underline-offset-4',
}

/** Link styled like a Button (same variants). */
export function ButtonLink({ variant = 'secondary', className = '', children, ...props }) {
  return (
    <a className={`${BTN} no-underline ${VARIANTS[variant]} ${className}`} {...props}>
      {children}
    </a>
  )
}

/** Kept for old call sites: renders the word as plain heading text. */
export function Hand({ children }) {
  return <span className="hand">{children}</span>
}

/** Page opening: small section label, the screen title, one line of plain sub-copy. */
export function PageHead({ eyebrow, children, sub, as: Tag = 'h1', size = 'page', className = '' }) {
  const sizes = {
    page: 'text-2xl lg:text-3xl',
    section: 'text-xl',
  }
  return (
    <div className={`reveal space-y-2 ${className}`}>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <Tag className={`font-semibold text-ink ${sizes[size]}`}>{children}</Tag>
      {sub && <p className="max-w-2xl text-base text-ink-2">{sub}</p>}
    </div>
  )
}

/** Tinted panel: sage = good/privacy, lav = neutral note, peach = petrol-50, warning = caution (safety only). */
export function Tint({ tone = 'sage', className = '', children }) {
  const tones = {
    sage: 'border border-hairline bg-card text-ink [&_.tint-ink]:text-sage-ink',
    lav: 'border border-hairline bg-card text-ink [&_.tint-ink]:text-ink-2',
    peach: 'border border-hairline bg-accent-soft text-ink [&_.tint-ink]:text-link',
    warning: 'border border-warning-line bg-warning-soft text-ink [&_.tint-ink]:text-warning',
  }
  return <div className={`rounded-card p-4 sm:p-5 ${tones[tone]} ${className}`}>{children}</div>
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
    <Tag className={`rounded-card border border-hairline bg-card ${className}`} {...props}>
      {children}
    </Tag>
  )
}

export function CardBody({ className = '', children }) {
  return <div className={`space-y-4 p-4 sm:p-6 ${className}`}>{children}</div>
}

/** Tag (22 px, radius 4, sentence case): where a value came from, or a status. */
export function Source({ children, tone = 'neutral', className = '' }) {
  const tones = {
    neutral: 'border-transparent bg-raised text-ink-2',
    good: 'border-transparent bg-success-soft text-success',
    warning: 'border-transparent bg-warning-soft text-warning',
    poor: 'border-transparent bg-danger-soft text-danger',
  }
  return (
    <span className={`inline-flex items-center whitespace-nowrap h-[22px] rounded-tag border px-2 text-xs font-medium leading-5 ${tones[tone]} ${className}`}>
      {children}
    </span>
  )
}

const BANNERS = {
  info: { icon: Info, cls: 'border-hairline bg-card', ic: 'text-link' },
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
      <summary className="flex min-h-12 items-center gap-2 py-2 font-semibold text-link">
        {Icon && <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
        <span>{title}</span>
        {hint && <span className="text-sm font-normal text-ink-3">{hint}</span>}
        <ChevronDown className="chev ml-auto size-[18px] transition-transform duration-150" strokeWidth={1.75} aria-hidden="true" />
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  )
}

export function Disclaimer({ children }) {
  return (
    <p className="flex gap-2 rounded-control border border-warning-line bg-warning-soft p-3 text-sm text-ink">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" strokeWidth={1.75} aria-hidden="true" />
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
