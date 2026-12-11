/** Design tokens mirrored from the web app (frontend/src/index.css), per Pehchaan redesign.pdf:
 *  one petrol accent, hairlines instead of shadows, Inter throughout. */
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
    page: '#f6f7f7',
    card: '#ffffff',
    raised: '#eef0f1',
    hairline: '#e3e6e8',
    control: '#cfd5da',
    ink: '#14191f',
    ink2: '#5b6570',
    ink3: '#8a939c',
    accent: '#12505e',
    accentHover: '#0d3f4a',
    accentSoft: '#eef3f4',
    onAccent: '#ffffff',
    danger: '#b42318',
    dangerSoft: '#fcebe9',
    dangerLine: '#f0c4bf',
    warning: '#8a5a12',
    warningSoft: '#fbf3e4',
    warningLine: '#ecd3a3',
    success: '#1f7a4d',
    successSoft: '#e5f2ea',
    successLine: '#b9dcc7',
  },
}

/**
 * Inter is linked into the native build by the expo-font plugin (app.json) as one family with
 * 400/500/600/700 faces, so `fontWeight` picks the right face on Android and iOS.
 * "mono" is kept as a name for figures; Inter with tabular figures replaces the old mono face.
 */
export const fonts = {
  sans: 'Inter',
  mono: 'Inter',
}

/** Spacing and radii from the design system (PDF p.13). */
export const radii = { tag: 4, media: 6, control: 8, card: 10 }

/** Tabular figures, for numbers that line up. */
export const tabular = { fontVariant: ['tabular-nums' as const] }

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
