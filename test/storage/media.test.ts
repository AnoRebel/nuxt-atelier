import type { AtelierDriver } from '../../packages/core/src/runtime/server/db/driver'
import type { Filter } from '../../packages/core/src/runtime/server/db/query'
import type { MediaLibrary } from '../../packages/core/src/runtime/server/media/library'
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createMediaLibrary, UploadError } from '../../packages/core/src/runtime/server/media/library'
import { createEntryStore } from '../../packages/core/src/runtime/server/db/store'
import { createLocalDriver } from '../../packages/core/src/runtime/server/media/storage'
import * as f from '../../packages/core/src/runtime/shared/fields'
import { connectEngine, createTables, engines, resetDatabase } from './env'

const schemaFile = join(mkdtempSync(join(tmpdir(), 'atelier-media-')), 'schema.json')
const schema = {
  collections: { posts: { versioned: true, fields: { title: f.text(), cover: f.media(), gallery: f.repeater({ fields: { photo: f.media() } }), content: f.blocks() } } },
  singletons: {},
  blocks: { Hero: { name: 'Hero', fields: { image: f.media() }, options: {}, areas: { items: {} } } },
}
writeFileSync(schemaFile, JSON.stringify(schema))

const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), c => c.charCodeAt(0))
// a Windows executable's header, whatever the file is called
const EXE = (() => {
  const bytes = new Uint8Array(512)
  bytes.set([0x4D, 0x5A], 0) // MZ
  bytes.set([0x80, 0, 0, 0], 0x3C) // offset of the PE header
  bytes.set([0x50, 0x45, 0, 0], 0x80) // PE\0\0
  return bytes
})()

/** A stream of `bytes`, in chunks of 7, like a network body. */
const stream = (bytes: Uint8Array) => new ReadableStream<Uint8Array>({
  start(controller) {
    for (let i = 0; i < bytes.length; i += 7)
      controller.enqueue(bytes.slice(i, i + 7))
    controller.close()
  },
})

describe.each(engines)('%s media library', (_, url) => {
  let driver: AtelierDriver
  let library: MediaLibrary
  const dir = mkdtempSync(join(tmpdir(), 'atelier-uploads-'))

  beforeAll(async () => {
    driver = await connectEngine(url)
    await resetDatabase(driver)
    await createTables(driver, url, schemaFile)
    library = createMediaLibrary(driver, createLocalDriver(dir), { maxUploadSize: 1000 })
  }, 120_000)
  afterAll(() => driver?.close())

  it('stores an upload under its id, its type from its content', async () => {
    const item = await library.upload({ body: stream(PNG), filename: 'Team photo (final).jpg', createdBy: 'u1' })
    expect(item).toMatchObject({ mime: 'image/png', size: PNG.length, filename: 'Team photo (final).jpg', key: `${item.id}/Team-photo-final-.jpg`, folder: '', tags: [], private: false })
    expect([item.width, item.height, item.placeholder]).toEqual([1, 1, expect.any(Object)]) // measured here, not only by the upload endpoint
    expect(readFileSync(join(dir, item.key))).toEqual(Buffer.from(PNG))
    const stored = (await library.storage.get(item.key))!
    expect(stored.size).toBe(PNG.length)
    expect(new Uint8Array(await new Response(stored.stream).arrayBuffer())).toEqual(PNG)
    // still there for a new driver on the same directory, as after a restart
    const restarted = await createLocalDriver(dir).get(item.key)
    expect(new Uint8Array(await new Response(restarted!.stream).arrayBuffer())).toEqual(PNG)
  })

  it('refuses a disguised executable and a file past the size limit, keeping nothing', async () => {
    const before = readdirSync(dir).length
    await expect(library.upload({ body: stream(EXE), filename: 'photo.jpg', createdBy: null })).rejects.toMatchObject({ statusCode: 415, message: expect.stringContaining('application/x-msdownload files aren\'t allowed here') })
    await expect(library.upload({ body: stream(new TextEncoder().encode('just some text')), filename: 'notes.png', createdBy: null })).rejects.toMatchObject({ statusCode: 415 })
    const big = new Uint8Array(2000)
    big.set(PNG)
    await expect(library.upload({ body: stream(big), filename: 'big.png', createdBy: null })).rejects.toBeInstanceOf(UploadError)
    expect(readdirSync(dir).length).toBe(before)
    expect(readdirSync(dir).some(name => name.endsWith('.part'))).toBe(false)
  })

  it('knows where each file is used: fields, repeaters, blocks and their areas, drafts and published', async () => {
    const store = createEntryStore(driver, schema)
    const [a, b] = await Promise.all([1, 2].map(() => library.upload({ body: stream(PNG), filename: 'used.png', createdBy: null })))
    const post = await store.save('posts', { data: {
      title: 'Using media',
      cover: a!.id,
      gallery: [{ photo: b!.id }],
      content: [{ id: 'h1', type: 'Hero', props: { image: a!.id, items: [{ id: 'h2', type: 'Hero', props: { image: b!.id } }] } }],
    }, publish: true })
    expect(await library.usage(a!.id)).toEqual([
      { type: 'posts', id: post.id, field: 'content.0.props.image' },
      { type: 'posts', id: post.id, field: 'cover' },
    ])
    expect((await library.usage(b!.id)).map(u => u.field)).toEqual(['content.0.props.items.0.props.image', 'gallery.0.photo'])

    // a draft without it: still used by what's published
    await store.save('posts', { id: post.id, version: post.version, data: { title: 'Using media', cover: null, gallery: [], content: [] } })
    expect((await library.usage(a!.id)).map(u => u.field)).toEqual(['content.0.props.image', 'cover'])
    await store.delete('posts', post.id)
    expect(await library.usage(a!.id)).toEqual([])
  })

  it('resumes an upload after a dropped connection, finishing byte for byte', async () => {
    const resumable = createMediaLibrary(driver, createLocalDriver(dir), { maxUploadSize: 10 * 1024 * 1024 })
    const file = new Uint8Array(300_000)
    file.set(PNG)
    for (let i = PNG.length; i < file.length; i++)
      file[i] = (i * 7) % 256
    const session = await resumable.startUpload({ filename: 'long.png', size: file.length, createdBy: 'u1' })
    expect(await resumable.appendChunk(session.id, 0, stream(file.slice(0, 100_000)))).toMatchObject({ received: 100_000 })

    // the second chunk's connection drops halfway: nothing of it counts
    let sent = 0
    const dropping = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent >= 50_000)
          return controller.error(new Error('connection reset'))
        controller.enqueue(file.slice(100_000 + sent, 100_000 + sent + 10_000))
        sent += 10_000
      },
    })
    await expect(resumable.appendChunk(session.id, 100_000, dropping)).rejects.toThrow('connection reset')
    expect((await resumable.uploadSession(session.id))!.received).toBe(100_000) // where to resume

    // a chunk at the wrong place says where to continue
    await expect(resumable.appendChunk(session.id, 200_000, stream(file.slice(200_000)))).rejects.toMatchObject({ statusCode: 409, received: 100_000 })
    await resumable.appendChunk(session.id, 100_000, stream(file.slice(100_000, 200_000)))
    await expect(resumable.completeUpload(session.id, 'u1')).rejects.toMatchObject({ statusCode: 409, received: 200_000 })
    await resumable.appendChunk(session.id, 200_000, stream(file.slice(200_000)))

    const item = await resumable.completeUpload(session.id, 'u1')
    expect(item).toMatchObject({ filename: 'long.png', mime: 'image/png', size: file.length })
    expect(new Uint8Array(readFileSync(join(dir, item.key)))).toEqual(file)
    expect(await resumable.uploadSession(session.id)).toBeUndefined()
    expect(existsSync(join(dir, 'uploads', session.id))).toBe(false) // its chunks are gone
  })

  it('refuses uploads past the limit or their announced size, and discards abandoned ones', async () => {
    const resumable = createMediaLibrary(driver, createLocalDriver(dir), { maxUploadSize: 1000 })
    await expect(resumable.startUpload({ filename: 'huge.png', size: 2000, createdBy: null })).rejects.toMatchObject({ statusCode: 413 })
    const session = await resumable.startUpload({ filename: 'small.png', size: 100, createdBy: null })
    await expect(resumable.appendChunk(session.id, 0, stream(new Uint8Array(150)))).rejects.toMatchObject({ statusCode: 413, received: 0 })
    await resumable.appendChunk(session.id, 0, stream(PNG.slice(0, 50)))
    expect(await resumable.discardUploadsBefore(new Date(Date.now() + 1000))).toBeGreaterThanOrEqual(1)
    expect(await resumable.uploadSession(session.id)).toBeUndefined()
    expect(existsSync(join(dir, 'uploads', session.id))).toBe(false)
  })

  it('searches by tag, text and type with the query language, and deletes file and row', async () => {
    const team = await library.upload({ body: stream(PNG), filename: 'ada.png', folder: 'people', createdBy: null })
    const logo = await library.upload({ body: stream(PNG), filename: 'logo.png', createdBy: null })
    await library.update(team.id, { tags: ['team', 'portrait'], alt: { en: 'Ada at her desk' }, focal: { x: 0.8, y: 0.3 } })
    await library.update(logo.id, { tags: ['brand'], title: 'Our logo' })

    const ids = async (filter: Filter) => (await library.list({ filter })).items.map(i => i.id)
    expect(await ids({ tags: { contains: 'team' } })).toEqual([team.id])
    expect(await ids({ title: { contains: 'LOGO' } })).toEqual([logo.id])
    expect(await ids({ folder: { eq: 'people' } })).toEqual([team.id])
    expect((await library.list({ filter: { mime: { eq: 'image/png' } }, limit: 1 })).next).toEqual(expect.any(String))
    expect(await library.get(team.id)).toMatchObject({ alt: { en: 'Ada at her desk' }, focal: { x: 0.8, y: 0.3 } })

    expect(await library.delete(team.id)).toBe(true)
    expect(existsSync(join(dir, team.key))).toBe(false)
    expect(await library.get(team.id)).toBeUndefined()
  })
  it('keeps to a folder (or everything inside it), moves and copies files, and moves folders with their files', async () => {
    const at = (folder: string) => library.upload({ body: stream(PNG), filename: 'f.png', folder, createdBy: null })
    const [top, a, ab, abc, ax] = await Promise.all(['fm', 'fm/a', 'fm/a/b', 'fm/a/b/c', 'fm/ax'].map(at))
    const ids = async (folder: string, deep?: boolean) => (await library.list({ folder, deep, limit: 100 })).items.map(i => i.id).toSorted()
    expect(await ids('fm/a')).toEqual([a!.id])
    // "fm/ax" starts with "fm/a" but isn't inside it
    expect(await ids('fm/a', true)).toEqual([a!.id, ab!.id, abc!.id].toSorted())
    expect(await ids('fm', true)).toHaveLength(5)

    expect(await library.move([top!.id, ax!.id], 'fm/a')).toBe(2)
    expect(await ids('fm/a')).toEqual([a!.id, top!.id, ax!.id].toSorted())

    await library.update(a!.id, { title: 'Ada', tags: ['team'] })
    const [same, other] = [...await library.copy([a!.id], 'fm/a', 'u2'), ...await library.copy([a!.id], 'fm/z', null)]
    expect(same).toMatchObject({ filename: 'f copy.png', folder: 'fm/a', title: 'Ada', tags: ['team'], createdBy: 'u2' })
    expect(other).toMatchObject({ filename: 'f.png', folder: 'fm/z', title: 'Ada' })
    expect(same!.key).not.toBe(a!.key)
    expect(readFileSync(join(dir, same!.key))).toEqual(Buffer.from(PNG))

    // a/b (with a/b/c) into z, then renamed
    expect(await library.moveFolder('fm/a/b', 'fm/z/b')).toBe(2)
    expect(await ids('fm/z/b/c')).toEqual([abc!.id])
    expect(await library.moveFolder('fm/z', 'fm/y')).toBe(3)
    expect(await ids('fm/y/b')).toEqual([ab!.id])
    expect(await ids('fm/z', true)).toEqual([])
    await expect(library.moveFolder('fm/y', 'fm/y/b/q')).rejects.toThrow('not into itself')
  })
})
