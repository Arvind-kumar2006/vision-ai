/**
 * Scan history. Kept in SQLite on the phone and synced to the user's account
 * (POST /api/history/sync), so it shows on every phone they log in on. Photos are not synced:
 * they stay on the phone that took them.
 * One SQLite table for every feature. The full backend result is stored as JSON text
 * (result_json), so a new or changed field never needs a table change.
 * Photos are copied into history/ and the table keeps their path relative to Documents,
 * because the absolute Documents path can change after an app update on iOS.
 */
import { Directory, File, Paths } from 'expo-file-system'
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite'
import { AppState } from 'react-native'
import { historySync, type SyncedScan } from '@/api/client'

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
  search_text: string | null
  updated_at: number
  deleted: number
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
  migrate(opened)
  db = opened
  migrateLegacyJson(opened)
  return opened
}

/**
 * Schema version 1 adds sync columns:
 * updated_at (newest wins between phones), dirty (not yet sent to the server) and
 * deleted (a delete waiting to be sent; such rows are hidden and removed once sent).
 */
function migrate(target: SQLiteDatabase) {
  const version = target.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0
  if (version >= 1) return
  target.withTransactionSync(() => {
    target.execSync(`
      ALTER TABLE scans ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE scans ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE scans ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;
      UPDATE scans SET updated_at = created_at;
      CREATE TABLE IF NOT EXISTS sync_state (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
      PRAGMA user_version = 1;
    `)
  })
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

function toItem(row: Pick<Row, 'id' | 'feature' | 'title' | 'subtitle' | 'created_at' | 'photo_path'>): HistoryItem {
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
    const where: string[] = ['deleted = 0']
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
    const rows = database().getAllSync<Pick<Row, 'id' | 'feature' | 'title' | 'subtitle' | 'created_at' | 'photo_path'>>(
      `SELECT id, feature, title, subtitle, created_at, photo_path, version FROM scans
       WHERE ${where.join(' AND ')}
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
    const row = database().getFirstSync<Row>('SELECT * FROM scans WHERE id = ? AND deleted = 0', [id])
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
    const now = Date.now()
    const id = `${now}-${Math.random().toString(36).slice(2, 8)}`
    const search = [title, subtitle, searchText].filter(Boolean).join(' ').toLowerCase()
    const target = database()
    target.runSync(
      `INSERT INTO scans (id, feature, title, subtitle, created_at, photo_path, result_json, search_text, version, updated_at, dirty, deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)`,
      [id, feature, title || 'Scan', subtitle ?? null, now, copyPhoto(id, photoUri), serialize(result), search, RESULT_VERSION, now],
    )
    trim(target)
    changed()
    return id
  } catch (err) {
    console.warn('History not saved:', err)
    return null
  }
}

/** Replace the saved result of one scan (e.g. once a slower part of the answer arrives). */
export function updateHistoryResult(id: string, result: unknown) {
  try {
    database().runSync(
      `UPDATE scans SET result_json = ?, updated_at = max(?, updated_at + 1), dirty = 1 WHERE id = ? AND deleted = 0`,
      [serialize(result), Date.now(), id],
    )
    changed()
  } catch (err) {
    console.warn('History not updated:', err)
  }
}

/** Keep the newest MAX_ITEMS on the phone. The server keeps the same number, so this is not synced. */
function trim(target: SQLiteDatabase) {
  const old = target.getAllSync<{ id: string; photo_path: string | null }>(
    'SELECT id, photo_path FROM scans WHERE deleted = 0 ORDER BY created_at DESC LIMIT -1 OFFSET ?',
    [MAX_ITEMS],
  )
  for (const row of old) {
    removePhoto(row.photo_path)
    target.runSync('DELETE FROM scans WHERE id = ?', [row.id])
  }
}

/** Hide the scan now; it is removed for good once the delete has reached the server. */
const TOMBSTONE = `deleted = 1, dirty = 1, title = '', subtitle = NULL, result_json = NULL, search_text = '',
  photo_path = NULL, updated_at = max(?, updated_at + 1)`

export function deleteHistory(id: string) {
  try {
    const target = database()
    const row = target.getFirstSync<{ photo_path: string | null }>('SELECT photo_path FROM scans WHERE id = ?', [id])
    removePhoto(row?.photo_path ?? null)
    target.runSync(`UPDATE scans SET ${TOMBSTONE} WHERE id = ? AND deleted = 0`, [Date.now(), id])
    changed()
  } catch (err) {
    console.warn('History item not deleted:', err)
  }
}

/** Clears the history on this phone and in the account (so on every phone). */
export function clearHistory() {
  try {
    database().runSync(`UPDATE scans SET ${TOMBSTONE} WHERE deleted = 0`, [Date.now()])
    const dir = photoDir()
    if (dir.exists) dir.delete()
    changed()
  } catch (err) {
    console.warn('History not cleared:', err)
  }
}

// --- sync with the account ---------------------------------------------------------------

/** Server limits (backend/app/db.py). A field over a limit would make the server refuse the whole batch. */
const LIMITS = { title: 300, subtitle: 500, search: 4000, result: 250_000 }
const PUSH_BATCH = 25
const PUSH_BYTES = 800_000
const MAX_ROUNDS = 20

const listeners = new Set<() => void>()
let activeUser: string | null = null
let running: Promise<void> | null = null
let again = false
let watchingAppState = false

/** Called when scans change, here or from another phone. Returns an unsubscribe function. */
export function onHistoryChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

function notify() {
  listeners.forEach((fn) => {
    try {
      fn()
    } catch {
      // a screen's problem must not stop the others
    }
  })
}

function changed() {
  notify()
  void syncHistory()
}

function getState(key: string): string | null {
  return database().getFirstSync<{ value: string }>('SELECT value FROM sync_state WHERE key = ?', [key])?.value ?? null
}

function setState(key: string, value: string | null) {
  if (value === null) database().runSync('DELETE FROM sync_state WHERE key = ?', [key])
  else database().runSync('INSERT OR REPLACE INTO sync_state (key, value) VALUES (?, ?)', [key, value])
}

/** Cut by characters, not UTF-16 units, so an emoji is never split in half. */
function cut(text: string, max: number): string {
  if (text.length <= max) return text
  return Array.from(text).slice(0, max).join('')
}

function toSynced(row: Row): SyncedScan {
  const deleted = row.deleted === 1
  return {
    client_id: row.id,
    feature: row.feature,
    title: deleted ? '' : cut(row.title, LIMITS.title),
    subtitle: deleted || row.subtitle === null ? null : cut(row.subtitle, LIMITS.subtitle),
    search_text: deleted ? '' : cut(row.search_text ?? '', LIMITS.search),
    // A result too big for the server is not synced; the other phone still gets the title.
    result_json: deleted || !row.result_json || row.result_json.length > LIMITS.result ? null : row.result_json,
    version: row.version ?? RESULT_VERSION,
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted,
  }
}

/** Apply scans that changed on another phone. The newest updated_at wins. */
function merge(target: SQLiteDatabase, items: SyncedScan[]): boolean {
  let any = false
  target.withTransactionSync(() => {
    for (const item of items) {
      const local = target.getFirstSync<{ updated_at: number; photo_path: string | null }>(
        'SELECT updated_at, photo_path FROM scans WHERE id = ?',
        [item.client_id],
      )
      if (local && local.updated_at >= item.updated_at) continue
      any = true
      if (item.deleted) {
        removePhoto(local?.photo_path ?? null)
        target.runSync('DELETE FROM scans WHERE id = ?', [item.client_id])
        continue
      }
      target.runSync(
        `INSERT INTO scans (id, feature, title, subtitle, created_at, photo_path, result_json, search_text, version, updated_at, dirty, deleted)
         VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 0, 0)
         ON CONFLICT(id) DO UPDATE SET feature = excluded.feature, title = excluded.title, subtitle = excluded.subtitle,
           created_at = excluded.created_at, result_json = excluded.result_json, search_text = excluded.search_text,
           version = excluded.version, updated_at = excluded.updated_at, dirty = 0, deleted = 0`,
        [
          item.client_id,
          item.feature,
          item.title || 'Scan',
          item.subtitle ?? null,
          item.created_at,
          item.result_json ?? null,
          item.search_text ?? '',
          item.version ?? RESULT_VERSION,
          item.updated_at,
        ],
      )
    }
    if (any) trim(target)
  })
  return any
}

async function syncRounds(user: string) {
  const target = database()
  let anyChange = false
  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const candidates = target.getAllSync<Row>('SELECT * FROM scans WHERE dirty = 1 ORDER BY updated_at LIMIT ?', [PUSH_BATCH])
      const changes: SyncedScan[] = []
      let bytes = 0
      for (const row of candidates) {
        const change = toSynced(row)
        const size = (change.result_json?.length ?? 0) + change.search_text.length + 500
        if (changes.length && bytes + size > PUSH_BYTES) break
        changes.push(change)
        bytes += size
      }
      const response = await historySync({ cursor: getState('cursor'), changes })
      if (activeUser !== user) return // logged out (or someone else logged in) while waiting

      target.withTransactionSync(() => {
        for (const change of changes) {
          // Only if the scan was not changed again while the request was out.
          if (change.deleted) {
            target.runSync('DELETE FROM scans WHERE id = ? AND updated_at = ? AND deleted = 1', [change.client_id, change.updated_at])
          } else {
            target.runSync('UPDATE scans SET dirty = 0 WHERE id = ? AND updated_at = ?', [change.client_id, change.updated_at])
          }
        }
      })
      if (merge(target, response.items)) anyChange = true
      setState('cursor', response.cursor)
      if (!response.more && changes.length === candidates.length && candidates.length < PUSH_BATCH) break
    }
  } finally {
    if (anyChange) notify()
  }
}

/**
 * Send this phone's changes and fetch the other phones'. Safe to call often: calls made while a
 * sync runs are folded into one more round. Never throws; an offline phone just tries again later.
 */
export function syncHistory(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  const user = activeUser
  if (!user) return Promise.resolve()
  running = (async () => {
    try {
      do {
        again = false
        await syncRounds(user)
      } while (again && activeUser === user)
    } catch (err) {
      console.warn('History not synced:', err instanceof Error ? err.message : err)
    } finally {
      running = null
    }
  })()
  return running
}

/**
 * Start syncing for this account. If another account used this phone before, its scans are
 * removed from the phone first (they stay in that account). Scans from before sync existed
 * go to the first account that logs in.
 */
export function startHistorySync(userId: string) {
  if (!userId) return
  try {
    const owner = getState('owner')
    if (owner !== userId) {
      if (owner) {
        database().runSync('DELETE FROM scans')
        const dir = photoDir()
        if (dir.exists) dir.delete()
        notify()
      }
      setState('cursor', null)
      setState('owner', userId)
    }
  } catch (err) {
    console.warn('History sync not started:', err)
    return
  }
  activeUser = userId
  if (!watchingAppState) {
    watchingAppState = true
    AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncHistory()
    })
  }
  void syncHistory()
}

/** At app start, before the server has confirmed the login: sync for the account that owns this phone's history. */
export function resumeHistorySync() {
  try {
    const owner = getState('owner')
    if (owner) startHistorySync(owner)
  } catch {
    // starts once the login is confirmed
  }
}

/** Stop syncing (logout). The scans stay on the phone until another account logs in. */
export function stopHistorySync() {
  activeUser = null
}

export const FEATURES: Record<Feature, { label: string; icon: 'image-outline' | 'medkit-outline' | 'barcode-outline' | 'leaf-outline'; route: `/${Feature}`; text: string }> = {
  caption: { label: 'Caption', icon: 'image-outline', route: '/caption', text: 'Describe any photo in one line' },
  prescription: { label: 'Prescription', icon: 'medkit-outline', route: '/prescription', text: 'Read medicines and doses' },
  'product-label': { label: 'Food label', icon: 'barcode-outline', route: '/product-label', text: 'Health score and allergens' },
  plants: { label: 'Plants', icon: 'leaf-outline', route: '/plants', text: 'Name a plant and its uses' },
}
