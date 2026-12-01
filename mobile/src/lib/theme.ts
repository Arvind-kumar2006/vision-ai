/** Design tokens mirrored from the web app (frontend/src/index.css). */
export interface Palette {
  page: string
  card: string
  raised: string
  hairline: string
  control: string
  ink: string
  ink2: string
  ink3: string
  accent: string
  accentHover: string
  accentSoft: string
  onAccent: string
  danger: string
  dangerSoft: string
  dangerLine: string
  warning: string
  warningSoft: string
  warningLine: string
  success: string
  successSoft: string
  successLine: string
}

export const palettes: { light: Palette } = {
  light: {
    page: '#f5f7fa',
    card: '#ffffff',
    raised: '#eceff4',
    hairline: 'rgba(17,24,39,0.10)',
    control: '#7b8495',
    ink: '#111827',
    ink2: '#4b5565',
    ink3: '#5f687a',
    accent: '#1e4f91',
    accentHover: '#173f75',
    accentSoft: '#e7eef8',
    onAccent: '#ffffff',
    danger: '#b42318',
    dangerSoft: '#fdecea',
    dangerLine: '#f1b5b0',
    warning: '#8a5300',
    warningSoft: '#fff4dc',
    warningLine: '#ebc77a',
    success: '#17703a',
    successSoft: '#e8f5ec',
    successLine: '#a8d6b8',
  },
}

export const fonts = {
  sans: 'IBM Plex Sans',
  mono: 'IBM Plex Mono',
}

/** Official Nutri-Score colours (Santé publique France), identical in both themes. */
export const nutriColors: Record<string, string> = {
  a: '#038141',
  b: '#85bb2f',
  c: '#fecb02',
  d: '#ee8100',
  e: '#e63e11',
}

export const nutriTextColor: Record<string, string> = {
  a: '#ffffff',
  b: '#111827',
  c: '#111827',
  d: '#ffffff',
  e: '#ffffff',
}
