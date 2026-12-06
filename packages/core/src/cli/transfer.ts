// `atelier export` / `atelier import`: all content in a portable archive, across database engines.
//
// The archive is NDJSON (gzipped when the file name ends in .gz): a header line, then one line per row,
// `{"table":"atelier_c_articles","row":{...}}`. Rows are keyed by the table definitions' property names,
// not by raw driver values, so a SQLite export imports into Postgres or MySQL unchanged. Both directions
// stream in pages, so memory doesn't grow with the size of the content.
//
// Exported: every table but sessions (a restore signs everyone out) and rate-limit counters; see
// runtime/server/backup.ts, which scheduled backups share.
import type { Readable, Writable } from 'node:stream'
import type { AtelierDriver } from '../runtime/server/db/driver'
import type { Db } from '../runtime/server/db/entries'
import type { ContentSchema } from '../runtime/server/db/tables'
import { createReadStream, createWriteStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { pipeline } from 'node:stream/promises'
import { createGunzip, createGzip } from 'node:zlib'
import { sql } from 'drizzle-orm'
import { withTransaction } from '../runtime/server/db/store'
import type { ArchiveHeader, ExportGroup } from '../runtime/server/backup'
import { ARCHIVE_FORMAT, ARCHIVE_VERSION, contentTables, exportContent, PAGE } from '../runtime/server/backup'

type Header = Partial<ArchiveHeader>

/** Writes every content row to `out` as NDJSON. Returns the row count per table. */
function exportTo(driver: AtelierDriver, schema: ContentSchema, out: Writable, exclude: readonly ExportGroup[]): Promise<Record<string, number>> {
  return exportContent(driver, schema, line => new Promise<void>((resolve, reject) =>
    out.write(line, error => error ? reject(error) : resolve())), exclude)
}

/**
 * Inserts an archive's rows into an empty database whose tables exist (`atelier migrate apply` first),
 * in one transaction: a failed import leaves the database empty. Returns the row count per table.
 */
export async function importContent(driver: AtelierDriver, schema: ContentSchema, input: Readable): Promise<Record<string, number>> {
  const tables = Object.fromEntries(contentTables(driver, schema))
  const lines = createInterface({ input, crlfDelay: Infinity })[Symbol.asyncIterator]()

  const first = await lines.next()
  const header = first.done ? undefined : JSON.parse(first.value) as Header
  if (header?.format !== ARCHIVE_FORMAT)
    throw new Error('[nuxt-atelier] Not a Nuxt Atelier export: the first line has no export header')
  if (header.version !== ARCHIVE_VERSION)
    throw new Error(`[nuxt-atelier] This export is format version ${header.version}; this version of nuxt-atelier reads version ${ARCHIVE_VERSION}`)
  const missing = (header.tables ?? []).filter(name => !tables[name])
  if (missing.length)
    throw new Error(`[nuxt-atelier] The export has content for tables this app's schema doesn't define: ${missing.join(', ')}. Add the collections, or migrate, before importing.`)

  return withTransaction(driver, 'Importing content', async (tx: Db) => {
    for (const [name, table] of Object.entries(tables)) {
      const [{ count }] = await tx.select({ count: sql<number>`count(*)` }).from(table)
      if (Number(count) > 0)
        throw new Error(`[nuxt-atelier] Import needs an empty database, but ${name} has ${count} rows`)
    }
    const counts: Record<string, number> = {}
    let batch: { name: string, rows: Record<string, unknown>[] } = { name: '', rows: [] }
    const flush = async () => {
      if (batch.rows.length)
        await tx.insert(tables[batch.name]).values(batch.rows)
      batch.rows = []
    }
    for (let line = await lines.next(); !line.done; line = await lines.next()) {
      if (!line.value.trim())
        continue
      const { table, row } = JSON.parse(line.value) as { table: string, row: Record<string, unknown> }
      if (table !== batch.name || batch.rows.length >= PAGE) {
        await flush()
        batch = { name: table, rows: [] }
      }
      batch.rows.push(row)
      counts[table] = (counts[table] ?? 0) + 1
    }
    await flush()
    return counts
  })
}

const gzipped = (file: string) => file.endsWith('.gz')

/** Exports to a file (gzipped for a .gz name), without the groups in `exclude`. */
export async function exportToFile(driver: AtelierDriver, schema: ContentSchema, file: string, exclude: readonly ExportGroup[] = []) {
  const out = createWriteStream(file)
  if (!gzipped(file)) {
    const counts = await exportTo(driver, schema, out, exclude)
    await new Promise(resolve => out.end(resolve))
    return counts
  }
  const gzip = createGzip()
  const done = pipeline(gzip, out)
  const counts = await exportTo(driver, schema, gzip, exclude)
  gzip.end()
  await done
  return counts
}

/** Imports from a file (gunzipped for a .gz name). */
export function importFromFile(driver: AtelierDriver, schema: ContentSchema, file: string) {
  const input = createReadStream(file)
  return importContent(driver, schema, gzipped(file) ? input.pipe(createGunzip()) : input)
}
