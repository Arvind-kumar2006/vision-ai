export const percent = (value: number | null | undefined): string =>
  value == null ? '—' : `${Math.round(value * 1000) / 10}%`

export const confidencePercent = (value: number | null | undefined): string =>
  value == null ? '—' : `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`

export const capitalize = (text: string): string =>
  text ? text.charAt(0).toUpperCase() + text.slice(1) : text

export const titleCase = (text: string): string =>
  text.replace(/[_-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

export const joinNonEmpty = (values: (string | null | undefined)[], separator = ' · '): string =>
  values.filter((v): v is string => Boolean(v && v.trim())).join(separator)

export const statusLabel = (status: string | undefined): string => {
  switch (status) {
    case 'ok':
      return 'Ready'
    case 'unreadable':
      return 'Nothing readable'
    case 'no_medicines':
      return 'No medicines found'
    case 'ai_busy':
      return 'AI busy'
    case 'no_match':
      return 'No match'
    case 'busy':
      return 'AI busy'
    case 'unavailable':
      return 'Unavailable'
    case 'matched':
      return 'Matched'
    case 'verify':
      return 'Check this one'
    case 'known_brand':
      return 'Known brand'
    case 'unmatched':
      return 'Not in database'
    default:
      return status ? titleCase(status) : 'Unknown'
  }
}
