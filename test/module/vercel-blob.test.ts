// The Vercel Blob driver against a stand-in for the SDK: what it asks of Vercel Blob, and how it reads back
import type { BlobSdk } from '../../packages/storage-vercel-blob/src/runtime/driver'
import { beforeEach, describe, expect, it } from 'vitest'
import { createVercelBlobDriver } from '../../packages/storage-vercel-blob/src/runtime/driver'

const blobs = new Map<string, { bytes: Uint8Array<ArrayBuffer>, contentType: string, access: string }>()
const calls: { op: string, key: string, options: Record<string, unknown> }[] = []

class BlobNotFoundError extends Error {}
const sdk = {
  BlobNotFoundError,
  async put(key: string, body: ReadableStream<Uint8Array>, options: { contentType: string, access: string }) {
    calls.push({ op: 'put', key, options })
    blobs.set(key, { bytes: new Uint8Array(await new Response(body).arrayBuffer()), contentType: options.contentType, access: options.access })
    return { url: `https://store.private.blob.vercel-storage.com/${key}`, pathname: key }
  },
  async get(key: string, options: Record<string, unknown>) {
    calls.push({ op: 'get', key, options })
    const blob = blobs.get(key)
    if (!blob)
      return null
    // as Vercel Blob answers a Range header: those bytes, with their content-length
    const range = /bytes=(\d+)-(\d+)/.exec((options.headers as Record<string, string> | undefined)?.range ?? '')
    const bytes = range ? blob.bytes.slice(Number(range[1]), Number(range[2]) + 1) : blob.bytes
    return { statusCode: 200, stream: new Response(bytes).body, headers: new Headers({ 'content-length': String(bytes.length) }), blob: { size: blob.bytes.length } }
  },
  async head(key: string, options: Record<string, unknown>) {
    calls.push({ op: 'head', key, options })
    const blob = blobs.get(key)
    if (!blob)
      throw new BlobNotFoundError()
    return { size: blob.bytes.length }
  },
  async del(keys: string | string[], options: Record<string, unknown>) {
    for (const key of [keys].flat()) {
      calls.push({ op: 'del', key, options })
      blobs.delete(key.replace('https://store.private.blob.vercel-storage.com/', ''))
    }
  },
  async list({ prefix }: { prefix: string }) {
    const keys = [...blobs.keys()].filter(key => key.startsWith(prefix))
    return { blobs: keys.map(key => ({ url: `https://store.private.blob.vercel-storage.com/${key}`, pathname: key, size: blobs.get(key)!.bytes.length })), hasMore: false }
  },
} as unknown as BlobSdk

describe('Vercel Blob storage driver', () => {
  const driver = createVercelBlobDriver({ token: 'vercel_blob_rw_test' }, sdk)
  beforeEach(() => {
    blobs.clear()
    calls.length = 0
  })

  it('stores files private, under their key, as multipart uploads', async () => {
    const data = new TextEncoder().encode('a picture')
    await driver.put('9f1c/photo.png', new Response(data).body!, { contentType: 'image/png' })
    expect(calls[0]).toEqual({ op: 'put', key: '9f1c/photo.png', options: { access: 'private', token: 'vercel_blob_rw_test', contentType: 'image/png', addRandomSuffix: false, allowOverwrite: true, multipart: true } })
    expect(await driver.head('9f1c/photo.png')).toEqual({ size: data.length })
    const stored = (await driver.get('9f1c/photo.png'))!
    expect([stored.size, await new Response(stored.stream).text()]).toEqual([data.length, 'a picture'])
    expect(calls.find(c => c.op === 'get')!.options).toMatchObject({ access: 'private', token: 'vercel_blob_rw_test' })
    const slice = (await driver.get('9f1c/photo.png', { start: 2, end: 8 }))!
    expect([slice.size, await new Response(slice.stream).text()]).toEqual([7, 'picture'])
    expect(calls.at(-1)!.options.headers).toEqual({ range: 'bytes=2-8' })
  })

  it('reads a missing file as none, and deletes', async () => {
    expect(await driver.get('nope/x.png')).toBeUndefined()
    expect(await driver.head('nope/x.png')).toBeUndefined()
    await driver.put('a/b.png', new Response('x').body!, { contentType: 'image/png' })
    await driver.delete('a/b.png')
    expect(blobs.has('a/b.png')).toBe(false)
    for (const key of ['id1/photo.png', 'id1/variants/w320.webp', 'id2/keep.png'])
      await driver.put(key, new Response('x').body!, { contentType: 'image/png' })
    await driver.deletePrefix!('id1/')
    expect([...blobs.keys()]).toEqual(['id2/keep.png'])
    await driver.put('id2/more.png', new Response('xyz').body!, { contentType: 'image/png' })
    expect(await driver.list!('id2/')).toEqual([{ key: 'id2/keep.png', size: 1 }, { key: 'id2/more.png', size: 3 }])
  })
})
