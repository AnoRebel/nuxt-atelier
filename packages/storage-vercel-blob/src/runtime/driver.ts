// Media in Vercel Blob. Every file is stored private and served by Nuxt Atelier's own handler, so a private
// item can't be fetched past it from a public blob URL. Large files go up as multipart uploads.
import type { StorageDriver } from 'nuxt-atelier/storage'
import * as blob from '@vercel/blob'

export interface VercelBlobOptions {
  /** The store's read-write token (BLOB_READ_WRITE_TOKEN). */
  token: string
}

/** The SDK functions the driver uses: the real ones, or a stand-in in tests. */
export type BlobSdk = Pick<typeof blob, 'put' | 'get' | 'head' | 'del' | 'list' | 'BlobNotFoundError'>

export function createVercelBlobDriver(options: VercelBlobOptions, sdk: BlobSdk = blob): StorageDriver {
  const { token } = options
  const { put, get, head, del } = sdk
  const missing = (error: unknown) => error instanceof sdk.BlobNotFoundError
  return {
    name: 'vercel-blob',
    async put(key, body, info) {
      await put(key, body, { access: 'private', token, contentType: info.contentType, addRandomSuffix: false, allowOverwrite: true, multipart: true })
    },
    async get(key, range) {
      try {
        const headers = range ? { range: `bytes=${range.start}-${range.end}` } : undefined
        const result = await get(key, { access: 'private', token, headers })
        if (!result || result.statusCode !== 200)
          return undefined
        // a range is answered 206, which the SDK reports as 200: the slice's length is its content-length
        return { stream: result.stream, size: range ? Number(result.headers.get('content-length')) : result.blob.size }
      }
      catch (error) {
        if (missing(error))
          return undefined
        throw error
      }
    },
    async head(key) {
      try {
        return { size: (await head(key, { token })).size }
      }
      catch (error) {
        if (missing(error))
          return undefined
        throw error
      }
    },
    async delete(key) {
      await del(key, { token })
    },
    async list(prefix) {
      const files: { key: string, size: number }[] = []
      let cursor: string | undefined
      do {
        const page = await sdk.list({ prefix, token, cursor })
        files.push(...page.blobs.map(b => ({ key: b.pathname, size: b.size })))
        cursor = page.hasMore ? page.cursor : undefined
      } while (cursor)
      return files
    },
    async deletePrefix(prefix) {
      let cursor: string | undefined
      do {
        const page = await sdk.list({ prefix, token, cursor })
        if (page.blobs.length)
          await del(page.blobs.map(b => b.url), { token })
        cursor = page.hasMore ? page.cursor : undefined
      } while (cursor)
    },
  }
}
