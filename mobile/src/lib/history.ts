/**
 * Scan history, kept only on this phone.
 * One SQLite table for every feature. The full backend result is stored as JSON text
 * (result_json), so a new or changed field never needs a table change.
 * Photos are copied into history/ and the table keeps their path relative to Documents,
 * because the absolute Documents path can change after an app update on iOS.
 */
import { Directory, File, Paths } from 'expo-file-system'
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite'

export type Feature = 'caption' | 'prescription' | 'product-label' | 'plants'

export type HistoryItem = {
  id: string
  feature: Feature
  title: string
  subtitle?: string
  thumbUri?: string
  createdAt: number
}

/** One saved scan plus its full result. `result` is whatever the backend sent; read it defensively. */
export type HistoryDetail = HistoryItem & { result: unknown; version: number }

export type Settings = { savePrescriptions: boolean }

/** Bump when the shape we write into result_json changes in a way old readers can't handle. */
const RESULT_VERSION = 1
const MAX_ITEMS = 200
const DEFAULT_SETTINGS: Settings = { savePrescriptions: true }
const FEATURE_KEYS: Feature[] = ['caption', 'prescription', 'product-label', 'plants']

const legacyIndexFile = () => new File(Paths.document, 'history.json')
const settingsFile = () => new File(Paths.document, 'settings.json')
const photoDir = () => new Directory(Paths.document, 'history')

type Row = {
  id: string
  feature: string
  title: string
  subtitle: string | null
  created_at: number
  photo_path: string | null
  result_json: string | null
  version: number | null
}

let db: SQLiteDatabase | null = null

function database(): SQLiteDatabase {
  if (db) return db
  const opened = openDatabaseSync('pehchaan.db')
  opened.execSync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS scans (
      id TEXT PRIMARY KEY NOT NULL,
      feature TEXT NOT NULL,
      title TEXT NOT NULL,
      subtitle TEXT,
      created_at INTEGER NOT NULL,
      photo_path TEXT,
      result_json TEXT,
      search_text TEXT,
      version INTEGER NOT NULL DEFAULT 1
    );
    CREATE INDEX IF NOT EXISTS scans_created_at ON scans (created_at DESC);
    CREATE INDEX IF NOT EXISTS scans_feature ON scans (feature, created_at DESC);
  `)
  db = opened
  migrateLegacyJson(opened)
  return opened
}

/** Absolute file URI → path relative to Documents ("history/abc.jpg"). */
function toRelative(uri?: string): string | null {
  if (!uri) return null
  const marker = '/history/'
  const at = uri.lastIndexOf(marker)
  return at >= 0 ? `history/${uri.slice(at + marker.length)}` : null
}

function toUri(path: string | null): string | undefined {
  if (!path) return undefined
  try {
    const file = new File(Paths.document, path)
    return file.exists ? file.uri : undefined
  } catch {
    return undefined
  }
}

function removePhoto(path: string | null) {
  if (!path) return
  try {
    const file = new File(Paths.document, path)
    if (file.exists) file.delete()
  } catch {
    // already gone
  }
}

/** One-time move from the old history.json list into SQLite. */
function migrateLegacyJson(target: SQLiteDatabase) {
  try {
    const file = legacyIndexFile()
    if (!file.exists) return
    const items = JSON.parse(file.textSync()) as HistoryItem[]
    if (Array.isArray(items)) {
      target.withTransactionSync(() => {
        for (const item of items) {
          if (!item?.id || !FEATURE_KEYS.includes(item.feature)) continue
          target.runSync(
            `INSERT OR IGNORE INTO scans (id, feature, title, subtitle, created_at, photo_path, result_json, search_text, version)
             VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
            [
              item.id,
              item.feature,
              item.title || 'Scan',
              item.subtitle ?? null,
              item.createdAt || Date.now(),
              toRelative(item.thumbUri),
              [item.title, item.subtitle].filter(Boolean).join(' ').toLowerCase(),
              RESULT_VERSION,
            ],
          )
        }
      })
    }
    file.delete()
  } catch (err) {
    console.warn('Old history not moved:', err)
  }
}

function toItem(row: Row): HistoryItem {
  return {
    id: row.id,
    feature: (FEATURE_KEYS.includes(row.feature as Feature) ? row.feature : 'caption') as Feature,
    title: row.title,
    subtitle: row.subtitle ?? undefined,
    thumbUri: toUri(row.photo_path),
    createdAt: row.created_at,
  }
}

function parseResult(json: string | null): unknown {
  if (!json) return null
  try {
    return JSON.parse(json)
  } catch {
    return null
  }
}

/** Newest first. `query` matches title, subtitle and the saved search text. */
export function listHistory({ feature, query, limit }: { feature?: Feature; query?: string; limit?: number } = {}): HistoryItem[] {
  try {
    const where: string[] = []
    const params: (string | number)[] = []
    if (feature) {
      where.push('feature = ?')
      params.push(feature)
    }
    const words = (query ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean)
    for (const word of words) {
      const like = `%${word.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
      where.push(`(lower(title) LIKE ? ESCAPE '\\' OR lower(ifnull(subtitle, '')) LIKE ? ESCAPE '\\' OR ifnull(search_text, '') LIKE ? ESCAPE '\\')`)
      params.push(like, like, like)
    }
    params.push(limit ?? MAX_ITEMS)
    const rows = database().getAllSync<Row>(
      `SELECT id, feature, title, subtitle, created_at, photo_path, NULL AS result_json, version FROM scans
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY created_at DESC LIMIT ?`,
      params,
    )
    return rows.map(toItem)
  } catch (err) {
    console.warn('History not loaded:', err)
    return []
  }
}

export function getHistoryItem(id: string): HistoryDetail | null {
  try {
    const row = database().getFirstSync<Row>('SELECT * FROM scans WHERE id = ?', [id])
    if (!row) return null
    return { ...toItem(row), result: parseResult(row.result_json), version: row.version ?? RESULT_VERSION }
  } catch (err) {
    console.warn('History item not loaded:', err)
    return null
  }
}

export function getSettings(): Settings {
  try {
    const file = settingsFile()
    if (!file.exists) return DEFAULT_SETTINGS
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(file.textSync()) as Partial<Settings>) }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function setSettings(next: Partial<Settings>): Settings {
  const merged = { ...getSettings(), ...next }
  try {
    const file = settingsFile()
    if (!file.exists) file.create()
    file.write(JSON.stringify(merged))
  } catch (err) {
    console.warn('Settings not saved:', err)
  }
  return merged
}

function copyPhoto(id: string, photoUri?: string): string | null {
  if (!photoUri) return null
  try {
    const dir = photoDir()
    if (!dir.exists) dir.create()
    const ext = photoUri.split('?')[0].split('.').pop()?.toLowerCase()
    const name = `${id}.${ext && /^[a-z0-9]{2,4}$/.test(ext) ? ext : 'jpg'}`
    new File(photoUri).copy(new File(dir, name))
    return `history/${name}`
  } catch {
    return null
  }
}

function serialize(result: unknown): string | null {
  if (result === undefined || result === null) return null
  try {
    return JSON.stringify(result)
  } catch {
    return null
  }
}

/**
 * Save one finished scan. Never throws: history must not break a result screen.
 * Returns the new id (or null when nothing was saved).
 */
export function addHistory({
  feature,
  title,
  subtitle,
  photoUri,
  result,
  searchText,
}: {
  feature: Feature
  title: string
  subtitle?: string
  photoUri?: string
  result?: unknown
  searchText?: string
}): string | null {
  try {
    if (feature === 'prescription' && !getSettings().savePrescriptions) return null
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const search = [title, subtitle, searchText].filter(Boolean).join(' ').toLowerCase()
    const target = database()
    target.runSync(
      `INSERT INTO scans (id, feature, title, subtitle, created_at, photo_path, result_json, search_text, version)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, feature, title || 'Scan', subtitle ?? null, Date.now(), copyPhoto(id, photoUri), serialize(result), search, RESULT_VERSION],
    )
    trim(target)
    return id
  } catch (err) {
    console.warn('History not saved:', err)
    return null
  }
}

/** Replace the saved result of one scan (e.g. once a slower part of the answer arrives). */
export function updateHistoryResult(id: string, result: unknown) {
  try {
    database().runSync('UPDATE scans SET result_json = ? WHERE id = ?', [serialize(result), id])
  } catch (err) {
    console.warn('History not updated:', err)
  }
}

function trim(target: SQLiteDatabase) {
  const old = target.getAllSync<{ id: string; photo_path: string | null }>(
    'SELECT id, photo_path FROM scans ORDER BY created_at DESC LIMIT -1 OFFSET ?',
    [MAX_ITEMS],
  )
  for (const row of old) {
    removePhoto(row.photo_path)
    target.runSync('DELETE FROM scans WHERE id = ?', [row.id])
  }
}

export function deleteHistory(id: string) {
  try {
    const target = database()
    const row = target.getFirstSync<{ photo_path: string | null }>('SELECT photo_path FROM scans WHERE id = ?', [id])
    removePhoto(row?.photo_path ?? null)
    target.runSync('DELETE FROM scans WHERE id = ?', [id])
  } catch (err) {
    console.warn('History item not deleted:', err)
  }
}

export function clearHistory() {
  try {
    database().runSync('DELETE FROM scans')
    const dir = photoDir()
    if (dir.exists) dir.delete()
  } catch (err) {
    console.warn('History not cleared:', err)
  }
}

export const FEATURES: Record<Feature, { label: string; icon: 'image-outline' | 'medkit-outline' | 'barcode-outline' | 'leaf-outline'; route: `/${Feature}`; text: string }> = {
  caption: { label: 'Caption', icon: 'image-outline', route: '/caption', text: 'Describe any photo in one line' },
  prescription: { label: 'Prescription', icon: 'medkit-outline', route: '/prescription', text: 'Read medicines and doses' },
  'product-label': { label: 'Food label', icon: 'barcode-outline', route: '/product-label', text: 'Health score and allergens' },
  plants: { label: 'Plants', icon: 'leaf-outline', route: '/plants', text: 'Name a plant and its uses' },
}
