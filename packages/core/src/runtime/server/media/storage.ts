// Where media files live: a driver behind one streaming interface (Web Streams), so files never have to
// fit in memory. The local driver writes under a directory (`.data/uploads` by default) that the app serves
// itself; nothing is linked into `public/`.
import { createReadStream } from 'node:fs'
import { mkdir, open, readdir, rename, rm, rmdir, stat } from 'node:fs/promises'
import { dirname, resolve, sep } from 'node:path'
import { Readable } from 'node:stream'

export interface StoredFile {
  stream: ReadableStream<Uint8Array>
  size: number
}

export interface ByteRange {
  start: number
  /** The last byte, included. */
  end: number
}

export interface StorageDriver {
  name: string
  /** Writes a file; resolves once all of it is stored. */
  put: (key: string, body: ReadableStream<Uint8Array>, info: { contentType: string }) => Promise<void>
  /**
   * The file, or undefined when there's none. With `range` (byte offsets, `end` included), only those bytes:
   * `size` is then the slice's. A driver that ignores it returns the whole file, which is served whole.
   */
  get: (key: string, range?: ByteRange) => Promise<StoredFile | undefined>
  /** Its size, or undefined when there's none. */
  head: (key: string) => Promise<{ size: number } | undefined>
  /** Removes it; nothing happens when it's already gone. */
  delete: (key: string) => Promise<void>
  /** Removes every file whose key starts with `prefix` (an item's folder: its original and variants). */
  deletePrefix?: (prefix: string) => Promise<void>
  /** Every file whose key starts with `prefix`, a folder like `atelier-backups/`. Scheduled backups need it to delete old ones. */
  list?: (prefix: string) => Promise<{ key: string, size: number }[]>
}

/** The most an open-ended range (`bytes=a-`) is answered with. */
const OPEN_RANGE_MAX = 4 * 1024 * 1024

/**
 * The bytes a `Range` header asks for in a `size`-byte file: a range, 'unsatisfiable' (416), or undefined to
 * send the whole file (no header, another unit, several ranges, or nonsense, which RFC 9110 lets a server ignore).
 */
export function byteRange(header: string | null, size: number): ByteRange | 'unsatisfiable' | undefined {
  const match = header?.trim().match(/^bytes=(\d*)-(\d*)$/)
  if (!match || (!match[1] && !match[2]))
    return undefined
  if (!match[1]) { // the last n bytes
    const n = Number(match[2])
    return n && size ? { start: Math.max(0, size - n), end: size - 1 } : 'unsatisfiable'
  }
  const start = Number(match[1])
  if (start >= size)
    return 'unsatisfiable'
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : Math.min(start + OPEN_RANGE_MAX, size) - 1
  return end < start ? undefined : { start, end }
}

/** A storage key: `<id>/<file name>`, the name reduced to safe characters. */
export function storageKey(id: string, filename: string): string {
  const name = filename.normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/^[.-]+|-+$/g, '').slice(-120) || 'file'
  return `${id}/${name}`
}

/** Files on the server's disk, under `dir` (relative to the working directory). */
export function createLocalDriver(dir: string): StorageDriver {
  const root = resolve(dir)
  const path = (key: string) => {
    const file = resolve(root, key)
    if (!file.startsWith(root + sep) || key.includes('\0'))
      throw new Error(`Storage key "${key}" is outside the storage directory`)
    return file
  }
  return {
    name: 'local',
    async put(key, body) {
      const file = path(key)
      await mkdir(dirname(file), { recursive: true })
      const partial = `${file}.part`
      // opened first and closed before cleaning up, so a failed upload never leaves a file behind
      const handle = await open(partial, 'w')
      try {
        for await (const chunk of body as unknown as AsyncIterable<Uint8Array>)
          await handle.write(chunk)
        await handle.close()
        await rename(partial, file) // never a half-written file under its name
      }
      catch (error) {
        await handle.close().catch(() => {})
        await rm(partial, { force: true })
        await rmdir(dirname(file)).catch(() => {})
        throw error
      }
    },
    async get(key, range) {
      const file = path(key)
      const info = await stat(file).catch(() => undefined)
      if (!info?.isFile())
        return undefined
      const stream = Readable.toWeb(createReadStream(file, range)) as unknown as ReadableStream<Uint8Array>
      return { stream, size: range ? range.end - range.start + 1 : info.size }
    },
    async head(key) {
      const info = await stat(path(key)).catch(() => undefined)
      return info?.isFile() ? { size: info.size } : undefined
    },
    async delete(key) {
      const file = path(key)
      await rm(file, { force: true })
      await rmdir(dirname(file)).catch(() => {}) // the id's folder, when that left it empty
    },
    async deletePrefix(prefix) {
      await rm(path(prefix.replace(/\/$/, '')), { recursive: true, force: true })
    },
    async list(prefix) {
      const folder = prefix.endsWith('/') ? prefix : dirname(prefix) === '.' ? '' : `${dirname(prefix)}/`
      const names = await readdir(folder ? path(folder) : root, { recursive: true }).catch(() => [] as string[])
      const keys = names.map(n => folder + n.split(sep).join('/')).filter(k => k.startsWith(prefix) && !k.endsWith('.part'))
      const files = await Promise.all(keys.map(async key => ({ key, info: await stat(path(key)).catch(() => undefined) })))
      return files.filter(f => f.info?.isFile()).map(f => ({ key: f.key, size: f.info!.size }))
    },
  }
}
