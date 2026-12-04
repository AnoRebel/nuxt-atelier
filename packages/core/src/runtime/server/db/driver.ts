// Database drivers, picked by URL scheme. Each driver package is imported only when its scheme is used,
// so `pg` and `mysql2` are optional peer dependencies.
import type { AnyD1Database, DrizzleD1Database } from 'drizzle-orm/d1'
import type { LibSQLDatabase } from 'drizzle-orm/libsql'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'

export type Dialect = 'sqlite' | 'postgres' | 'mysql'

interface Connection {
  /**
   * What the database supports. Cloudflare D1 has no interactive transactions: saves run as one atomic
   * `batch()` instead, and operations that need a transaction fail with UnsupportedOperationError.
   */
  capabilities: { transactions: boolean }
  /** Runs `select 1`; rejects when the database is unreachable. */
  ping: () => Promise<void>
  close: () => Promise<void>
}

export type AtelierDriver
  = | Connection & { dialect: 'sqlite', db: LibSQLDatabase | DrizzleD1Database }
    | Connection & { dialect: 'postgres', db: NodePgDatabase }
    | Connection & { dialect: 'mysql', db: MySql2Database }

/**
 * How to load each driver. In a Nuxt build only the drivers the app installed are included
 * (`#atelier-drivers`), so a Worker build doesn't bundle Node drivers; the CLI and tests load them all
 * (./loaders.ts).
 */
export interface DriverLoaders {
  libsql?: () => Promise<[typeof import('@libsql/client'), typeof import('drizzle-orm/libsql')]>
  pg?: () => Promise<[typeof import('pg'), typeof import('drizzle-orm/node-postgres')]>
  mysql2?: () => Promise<[typeof import('mysql2/promise'), typeof import('drizzle-orm/mysql2')]>
  d1?: () => Promise<typeof import('drizzle-orm/d1')>
}

export interface ConnectOptions {
  loaders: DriverLoaders
  /** Maximum pooled connections (Postgres, MySQL). */
  poolSize?: number
  /** The D1 binding for a `d1:<binding>` URL. Defaults to the binding of that name in the Worker's env. */
  d1?: AnyD1Database
  /** Called with every query run: for counting them (tests) or logging. */
  logQuery?: (query: string, params: unknown[]) => void
}

/** The database can't run this operation (e.g. a multi-statement transaction on D1). Nothing was changed. */
export class UnsupportedOperationError extends Error {}

const DIALECTS: Record<string, Dialect> = {
  file: 'sqlite',
  d1: 'sqlite',
  libsql: 'sqlite',
  postgres: 'postgres',
  postgresql: 'postgres',
  mysql: 'mysql',
  mariadb: 'mysql',
}

export function dialectOf(url: string): Dialect {
  const dialect = DIALECTS[/^([a-z][a-z0-9]*):/.exec(url)?.[1] ?? '']
  if (!dialect)
    throw new Error(`[nuxt-atelier] Unsupported database URL scheme in "${redact(url)}"; accepted: ${Object.keys(DIALECTS).map(s => `${s}:`).join(', ')}`)
  return dialect
}

/** Hides the password in a connection URL, for error messages. */
export function redact(url: string): string {
  return url
    .replace(/\/\/([^:/@]+):[^/]*@/, '//$1:***@') // greedy: a password may contain @
    // a token or password in the query, like Turso's `?authToken=`
    .replace(/([?&](?:auth[_-]?token|token|password|secret|key)=)[^&#]*/gi, '$1***')
}

/** Turso's embedded replica in a `libsql:` URL: `?replica=<file>`, synced every `syncInterval` seconds (default 60). */
interface Replica { file: string, primary: string, authToken?: string, syncInterval: number }
const REPLICA_PARAMS = ['replica', 'syncInterval']

function replicaOf(url: string): Replica | undefined {
  if (!url.startsWith('libsql:') || !/[?&]replica=/.test(url))
    return undefined
  const parsed = new URL(url)
  const file = parsed.searchParams.get('replica')!
  const syncInterval = Number(parsed.searchParams.get('syncInterval') ?? 60)
  if (!file || !Number.isFinite(syncInterval) || syncInterval < 0)
    throw new Error(`[nuxt-atelier] Expected a file in ?replica= and seconds in ?syncInterval= in "${redact(url)}"`)
  const authToken = parsed.searchParams.get('authToken') ?? undefined
  // the replica syncs over HTTP: a local libSQL server without TLS (`?tls=0`) is plain http
  const primary = `${parsed.searchParams.get('tls') === '0' ? 'http' : 'libsql'}://${parsed.host}${parsed.pathname === '/' ? '' : parsed.pathname}`
  return { file, primary, authToken, syncInterval }
}

/** The URL without its embedded replica: the primary database, as the `atelier` command reaches it. */
export function withoutReplica(url: string): string {
  if (!url.startsWith('libsql:'))
    return url
  const [base, query = ''] = url.split('?', 2) as [string, string?]
  const kept = new URLSearchParams(query)
  for (const key of REPLICA_PARAMS)
    kept.delete(key)
  return kept.size ? `${base}?${kept}` : base
}

async function load<T>(loaders: DriverLoaders, name: keyof DriverLoaders, pkg: string): Promise<T> {
  const loader = loaders[name]
  if (!loader)
    throw new Error(`[nuxt-atelier] This build has no driver for this database URL: install "${pkg}" in your app and rebuild`)
  try {
    return await loader() as T
  }
  catch (error) {
    if ((error as { code?: string }).code === 'ERR_MODULE_NOT_FOUND' && String(error).includes(`'${pkg}'`))
      throw new Error(`[nuxt-atelier] This database URL needs the "${pkg}" package: install it in your app`, { cause: error })
    throw error
  }
}

/** Opens a connection pool for the URL. Throws when the database can't be reached. */
export async function connect(url: string, options: ConnectOptions): Promise<AtelierDriver> {
  const dialect = dialectOf(url)
  const driver = url.startsWith('d1:') ? await openD1(url, options) : await open(dialect, url, options)
  try {
    await driver.ping()
  }
  catch (error) {
    await driver.close().catch(() => {})
    throw new Error(`[nuxt-atelier] Can't connect to the ${dialect} database at "${redact(url)}": ${(error as Error).message}`, { cause: error })
  }
  return driver
}

type LibsqlClient = ReturnType<typeof import('@libsql/client').createClient>

/**
 * A libSQL client whose statements, batches and transactions take turns on its one connection: a
 * transaction keeps its turn until it commits, rolls back or closes. (libSQL refuses a statement while a
 * transaction holds the connection, rather than waiting.)
 */
function inTurn(client: LibsqlClient): LibsqlClient {
  let last: Promise<unknown> = Promise.resolve()
  /** Waits for the turn before; resolves to the function ending this one. */
  const turn = () => {
    let end!: () => void
    const previous = last
    last = new Promise<void>((resolve) => {
      end = resolve
    })
    return previous.then(() => end)
  }
  const queued = <A extends unknown[], R>(fn: (...args: A) => Promise<R>) => async (...args: A) => {
    const end = await turn()
    try {
      return await fn(...args)
    }
    finally {
      end()
    }
  }
  return new Proxy(client, {
    get(target, prop) {
      if (prop === 'execute' || prop === 'batch' || prop === 'executeMultiple' || prop === 'migrate')
        return queued((...args: unknown[]) => (target[prop] as (...a: unknown[]) => Promise<unknown>)(...args))
      if (prop === 'transaction') {
        return async (...args: Parameters<LibsqlClient['transaction']>) => {
          const end = await turn()
          let tx: Awaited<ReturnType<LibsqlClient['transaction']>>
          try {
            tx = await target.transaction(...args)
          }
          catch (error) {
            end()
            throw error
          }
          const settle = <F extends (...a: never[]) => unknown>(fn: F) => async (...a: Parameters<F>) => {
            try {
              return await fn(...a)
            }
            finally {
              end() // idempotent: resolving twice does nothing
            }
          }
          return new Proxy(tx, {
            get(t, p) {
              const value = Reflect.get(t, p, t)
              if (p === 'commit' || p === 'rollback')
                return settle(value.bind(t))
              if (p === 'close') {
                return () => {
                  try {
                    return value.call(t)
                  }
                  finally {
                    end()
                  }
                }
              }
              return typeof value === 'function' ? value.bind(t) : value
            },
          })
        }
      }
      const value = Reflect.get(target, prop, target)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
}

async function open(dialect: Dialect, url: string, { loaders, poolSize = 10, logQuery }: ConnectOptions): Promise<AtelierDriver> {
  const logger = logQuery ? { logQuery } : undefined
  if (dialect === 'sqlite') {
    const [{ createClient }, { drizzle }] = await load<NonNullable<Awaited<ReturnType<NonNullable<DriverLoaders['libsql']>>>>>(loaders, 'libsql', '@libsql/client')
    const replica = replicaOf(url)
    if (replica) {
      // reads from the local file, writes to the primary (then in the file too: a save reads back what it
      // wrote), and the file catches up with others' writes every syncInterval seconds. One connection, as
      // for any local file (below).
      await ensureDir(replica.file)
      const client = inTurn(createClient({ url: `file:${replica.file}`, syncUrl: replica.primary, authToken: replica.authToken, syncInterval: replica.syncInterval || undefined, concurrency: 1, timeout: 5000 }))
      let synced = false
      return {
        dialect,
        capabilities,
        db: drizzle({ client, logger }),
        // the first check brings the file up to date, before anything reads it
        ping: async () => {
          if (!synced) {
            await client.sync()
            synced = true
          }
          await client.execute('select 1')
        },
        close: async () => client.close(),
      }
    }
    if (url.startsWith('file:'))
      await ensureDir(url.slice('file:'.length))
    // A local file gets one connection: SQLite has one writer, and libSQL waits for a lock synchronously, so
    // two connections in one process would block each other (a transaction can't commit while the thread
    // waits). The pool then queues statements and transactions in order. Another process (the CLI) is
    // waited for, up to 5 s.
    const opened = createClient({ url, ...url.startsWith('file:') ? { concurrency: 1, timeout: 5000 } : {} })
    const client = url.startsWith('file:') ? inTurn(opened) : opened
    return { dialect, capabilities, db: drizzle({ client, logger }), ping: async () => void await client.execute('select 1'), close: async () => client.close() }
  }
  if (dialect === 'postgres') {
    const [pg, { drizzle }] = await load<Awaited<ReturnType<NonNullable<DriverLoaders['pg']>>>>(loaders, 'pg', 'pg')
    const { Pool } = pg.default
    const client = new Pool({ connectionString: url, max: poolSize })
    return { dialect, capabilities, db: drizzle({ client, logger }), ping: async () => void await client.query('select 1'), close: () => client.end() }
  }
  const [{ createPool }, { drizzle }] = await load<Awaited<ReturnType<NonNullable<DriverLoaders['mysql2']>>>>(loaders, 'mysql2', 'mysql2')
  const client = createPool({ uri: url.replace(/^mariadb:/, 'mysql:'), connectionLimit: poolSize })
  return { dialect, capabilities, db: drizzle({ client, logger }), ping: async () => void await client.query('select 1'), close: () => client.end() }
}

const capabilities = { transactions: true }

/** Cloudflare D1: opt in with a `d1:<binding>` URL. */
async function openD1(url: string, { loaders, d1: binding, logQuery }: ConnectOptions): Promise<AtelierDriver> {
  const name = url.slice('d1:'.length)
  const d1 = binding ?? (globalThis as { __env__?: Record<string, AnyD1Database> }).__env__?.[name]
  if (!d1)
    throw new Error(`[nuxt-atelier] No D1 binding "${name}": add it to your wrangler config (d1_databases) or pass it to connect()`)
  const { drizzle } = await load<typeof import('drizzle-orm/d1')>(loaders, 'd1', 'drizzle-orm')
  return {
    dialect: 'sqlite',
    capabilities: { transactions: false },
    db: drizzle(d1, logQuery ? { logger: { logQuery } } : {}),
    ping: async () => void await d1.prepare('select 1').first(),
    close: async () => {}, // the binding is the Worker's, not ours to close
  }
}

/** libSQL doesn't create missing parent directories for a local file. */
async function ensureDir(path: string) {
  if (!path || path.startsWith(':memory:'))
    return
  const { mkdir } = await import('node:fs/promises')
  const { dirname } = await import('node:path')
  await mkdir(dirname(path.replace(/\?.*$/, '')), { recursive: true })
}

/** A deadlock or serialization failure (MySQL 1213, SQLSTATE 40001, Postgres 40P01): safe to retry. */
export const deadlocked = (error: unknown): boolean => {
  const e = error as { code?: string, errno?: number, cause?: unknown } | undefined
  return !!e && (e.errno === 1213 || e.code === 'ER_LOCK_DEADLOCK' || e.code === '40001' || e.code === '40P01' || deadlocked(e.cause))
}
