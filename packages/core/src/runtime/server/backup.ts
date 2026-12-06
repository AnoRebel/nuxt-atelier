// Content exports and scheduled backups. An export is NDJSON: a header line, then one line per row,
// `{"table":"atelier_c_articles","row":{...}}`, keyed by the table definitions' property names rather than raw
// driver values, so it imports into any engine (`atelier import`). Every table is exported except sessions
// (a restore signs everyone out), rate-limit counters, and groups left out on purpose. Exports read in pages, so memory doesn't grow
// with the content.
//
// A backup is a gzipped export written to the media storage under `atelier-backups/`, by the
// `atelier:backup` job (`backups.every`), newest `backups.keep` kept.
import type { AtelierDriver } from './db/driver'
import type { Db } from './db/entries'
import type { ContentSchema } from './db/tables'
import type { StorageDriver } from './media/storage'
import { getTableColumns } from 'drizzle-orm'
import { buildTables } from './db/tables'

export const ARCHIVE_FORMAT = 'nuxt-atelier-export'
export const ARCHIVE_VERSION = 1
export const PAGE = 500

export interface ArchiveHeader {
  format: typeof ARCHIVE_FORMAT
  version: number
  exportedAt: string
  dialect: string
  tables: string[]
}

/** What an export can leave out (`--exclude`, `backups.exclude`), by the tables each group holds. */
export const EXPORT_GROUPS = {
  /** comments, notifications, edit locks and presence */
  collaboration: ['atelier_comments', 'atelier_notifications', 'atelier_locks', 'atelier_presence'],
  /** form submissions */
  forms: ['atelier_form_submissions'],
  /** the job queue */
  jobs: ['atelier_jobs'],
  /** the audit log and the webhook delivery log */
  logs: ['atelier_audit', 'atelier_webhook_deliveries'],
  /** media details (the files are in the storage either way) */
  media: ['atelier_media', 'atelier_media_uploads'],
  /** revision history: without it, a restore keeps only the current versions */
  revisions: ['atelier_revisions'],
  /** settings and webhooks */
  settings: ['atelier_settings', 'atelier_webhooks'],
  /** users, their passkeys and API tokens, and roles */
  users: ['atelier_users', 'atelier_passkeys', 'atelier_tokens', 'atelier_roles', 'atelier_site_roles'],
} as const
export type ExportGroup = keyof typeof EXPORT_GROUPS
export const isExportGroup = (name: string): name is ExportGroup => name in EXPORT_GROUPS

/**
 * The tables an export holds, in a fixed order: every table but sessions, rate-limit counters and the
 * groups in `exclude`. Content (entries, singletons, relations, routes, redirects) is always in.
 */
export function contentTables(driver: AtelierDriver, schema: ContentSchema, exclude: readonly ExportGroup[] = []): [string, Db][] {
  const tables = buildTables(driver.dialect, schema)
  const left = new Set<string>(['atelier_sessions', 'atelier_rate_limits', ...exclude.flatMap(group => EXPORT_GROUPS[group])])
  return Object.entries(tables).filter(([name]) => !left.has(name)).toSorted(([a], [b]) => a.localeCompare(b))
}

/** Writes every exported row as NDJSON lines (each ending in "\n") to `write`. Returns the row count per table. */
export async function exportContent(driver: AtelierDriver, schema: ContentSchema, write: (line: string) => Promise<void>, exclude: readonly ExportGroup[] = []): Promise<Record<string, number>> {
  const db = driver.db as Db
  const tables = contentTables(driver, schema, exclude)
  const header: ArchiveHeader = { format: ARCHIVE_FORMAT, version: ARCHIVE_VERSION, exportedAt: new Date().toISOString(), dialect: driver.dialect, tables: tables.map(([name]) => name) }
  await write(`${JSON.stringify(header)}\n`)
  const counts: Record<string, number> = {}
  for (const [name, table] of tables) {
    // a stable order over every column, so pages never skip or repeat a row
    // ponytail: offset paging is O(n²) on huge tables; switch to keyset paging if exports get slow
    const order = Object.values(getTableColumns(table))
    counts[name] = 0
    for (let offset = 0; ; offset += PAGE) {
      const rows: Record<string, unknown>[] = await db.select().from(table).orderBy(...order).limit(PAGE).offset(offset)
      for (const row of rows)
        await write(`${JSON.stringify({ table: name, row })}\n`)
      counts[name] += rows.length
      if (rows.length < PAGE)
        break
    }
  }
  return counts
}

export const BACKUP_PREFIX = 'atelier-backups/'
export const BACKUP_JOB = 'atelier:backup'
/** A backup's file name: `atelier-2026-12-06T03-00-00-000Z.ndjson.gz`, so names sort by time. */
export const BACKUP_NAME = /^atelier-\d{4}-\d\d-\d\dT[\d-]+Z\.ndjson\.gz$/

export interface Backup {
  name: string
  size: number
}

/** The backups in storage, newest first. Undefined when the storage driver can't list files. */
export async function listBackups(storage: StorageDriver): Promise<Backup[] | undefined> {
  if (!storage.list)
    return undefined
  const files = await storage.list(BACKUP_PREFIX)
  return files.map(f => ({ name: f.key.slice(BACKUP_PREFIX.length), size: f.size }))
    .filter(b => BACKUP_NAME.test(b.name))
    .toSorted((a, b) => b.name.localeCompare(a.name))
}

/**
 * Writes a gzipped export to storage as a new backup (without the groups in `exclude`), then deletes all but
 * the newest `keep` (when the driver can list files). Returns its name and the row count per table.
 */
export async function writeBackup(driver: AtelierDriver, schema: ContentSchema, storage: StorageDriver, options: { keep: number, exclude?: readonly ExportGroup[] }): Promise<{ name: string, counts: Record<string, number> }> {
  const name = `atelier-${new Date().toISOString().replaceAll(/[:.]/g, '-')}.ndjson.gz`
  const lines = new TransformStream<Uint8Array, Uint8Array>()
  const gzipped = lines.readable.pipeThrough(new CompressionStream('gzip') as unknown as TransformStream<Uint8Array, Uint8Array>)
  const stored = storage.put(BACKUP_PREFIX + name, gzipped, { contentType: 'application/gzip' })
  const writer = lines.writable.getWriter()
  stored.catch(error => writer.abort(error).catch(() => {})) // a driver that fails without reading would leave writes waiting
  const encoder = new TextEncoder()
  let counts: Record<string, number>
  try {
    counts = await exportContent(driver, schema, line => writer.write(encoder.encode(line)), options.exclude)
    await writer.close()
  }
  catch (error) {
    await writer.abort(error).catch(() => {})
    await stored.catch(() => {})
    await storage.delete(BACKUP_PREFIX + name).catch(() => {})
    throw error
  }
  await stored
  for (const old of (await listBackups(storage))?.slice(options.keep) ?? [])
    await storage.delete(BACKUP_PREFIX + old.name)
  return { name, counts }
}
