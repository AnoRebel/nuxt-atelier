// The media library:
//   GET     /api/_atelier/media                   ?filter&sort&limit&offset&cursor (the query language on the media fields)
//                                                 &folder=a/b (in that folder, '' the top level)&deep=true (and the folders inside it)
//   POST    /api/_atelier/media?filename=photo.jpg&folder=&private=true&shared=true   the request body is the file (shared: every site's, with sites)
//   GET     /api/_atelier/media/folders           the folders files are in, each with how many: { folders: [{ folder, count }] }
//   POST    /api/_atelier/media/folders/move      { from, to }: moves or renames a folder, and those inside it, with their files
//   POST    /api/_atelier/media/move              { ids, folder }: moves files into a folder ('' the top level)
//   POST    /api/_atelier/media/copy              { ids, folder }: copies files, with their details, into a folder
//   POST    /api/_atelier/media/delete            { ids, force? }: deletes files; 409 `referenced` with `usages` while any is used, unless force
//   GET     /api/_atelier/media/<id>
//   PATCH   /api/_atelier/media/<id>              { title, alt, caption, credits, folder, tags, focal, private }
//   GET     /api/_atelier/media/<id>/usage        the entries using it, and in which field
//   DELETE  /api/_atelier/media/<id>              409 `referenced` with `usages` while it's used, unless ?force=true
//   POST    /api/_atelier/media/uploads           { filename, size, folder?, private? }: starts a resumable upload
//   GET     /api/_atelier/media/uploads/<id>      where it stands: { received, size }
//   PUT     /api/_atelier/media/uploads/<id>?offset=<n>   the next chunk as the body; 409 with `received` at the wrong offset
//   POST    /api/_atelier/media/uploads/<id>/complete      the finished item
//   DELETE  /api/_atelier/media/uploads/<id>      abandons it
// Signed-in users browse it; changing it takes the `media` capability. Files are served at /_atelier/media/<id>/<name>.
import type { Filter } from '../db/query'
import type { MediaItem } from '../media/library'
import * as v from 'valibot'
import { defineEventHandler, getQuery, getRequestHeader } from 'nuxt/server'
import { caller, countWrite, limits, segments } from '../content-access'
import { apiError, readValid, validated } from '../errors'
import { assertMigrated, toHttpError, useAtelierMedia, useAtelierServerConfig } from '../index'
import { ADMIN_ROLE } from '../../shared/policy'
import { forgetCached } from '../cache'
import { imageInfo } from '../media/images'
import { ChunkError, MoveError, UploadError } from '../media/library'

const count = (name: string) => v.optional(v.pipe(v.string(), v.regex(/^\d+$/, `${name}: expected a whole number`), v.transform(Number)))
const ListParams = v.object({
  filter: v.optional(v.pipe(v.string(), v.rawTransform(({ dataset, addIssue, NEVER }) => {
    try {
      return JSON.parse(dataset.value) as Filter
    }
    catch {
      addIssue({ message: 'filter: expected JSON, like {"tags":{"contains":"team"}}' })
      return NEVER
    }
  }))),
  sort: v.optional(v.pipe(v.string(), v.transform(s => s.split(',').map(x => x.trim()).filter(Boolean)))),
  limit: count('limit'),
  offset: count('offset'),
  cursor: v.optional(v.string()),
  folder: v.optional(v.pipe(v.string(), v.regex(/^(?:[\w-]+(?:\/[\w-]+)*)?$/, 'folder: letters, digits, "-" and "_", in levels separated by "/"'))),
  deep: v.optional(v.picklist(['true', 'false'], 'deep: expected true or false')),
})
const UploadParams = v.object({
  filename: v.pipe(v.string('filename: name the file, e.g. ?filename=photo.jpg'), v.trim(), v.nonEmpty('filename: name the file'), v.maxLength(255)),
  folder: v.optional(v.pipe(v.string(), v.regex(/^(?:[\w-]+(?:\/[\w-]+)*)?$/, 'folder: letters, digits, "-" and "_", in levels separated by "/"'), v.maxLength(255))),
  private: v.optional(v.picklist(['true', 'false'], 'private: expected true or false')),
  shared: v.optional(v.picklist(['true', 'false'], 'shared: expected true or false')), // with sites: in every site's library
})
const NewUpload = v.object({
  filename: UploadParams.entries.filename,
  size: v.pipe(v.number('size: the file\'s size in bytes'), v.integer(), v.minValue(1)),
  folder: UploadParams.entries.folder,
  private: v.optional(v.boolean('private: expected true or false')),
})
const Folder = v.pipe(v.string('folder: the folder\'s path, \'\' for the top level'), v.regex(/^(?:[\w-]+(?:\/[\w-]+)*)?$/, 'folder: letters, digits, "-" and "_", in levels separated by "/"'), v.maxLength(255))
const Ids = v.pipe(v.array(v.string(), 'ids: the files\' ids'), v.minLength(1, 'ids: at least one'), v.maxLength(500, 'ids: at most 500 at once'))
const Batch = v.object({ ids: Ids, folder: Folder })
const BatchDelete = v.object({ ids: Ids, force: v.optional(v.boolean('force: expected true or false')) })
const FolderMove = v.object({ from: v.pipe(Folder, v.nonEmpty('from: the folder to move')), to: v.pipe(Folder, v.nonEmpty('to: the folder\'s new path')) })
const Offset = v.object({ offset: v.pipe(v.string('offset: where this chunk starts, in bytes'), v.regex(/^\d+$/, 'offset: a whole number of bytes'), v.transform(Number)) })
const text = (max: number) => v.optional(v.nullable(v.pipe(v.string(), v.maxLength(max))))
const Changes = v.strictObject({
  title: text(255),
  alt: v.optional(v.nullable(v.record(v.pipe(v.string(), v.regex(/^(?:[a-z]{2,3}(?:-[a-z0-9]{2,8})*)?$/i, 'alt: keys are locale codes, or "" for every locale')), v.pipe(v.string(), v.maxLength(1000))))),
  caption: text(2000),
  credits: text(500),
  folder: UploadParams.entries.folder,
  tags: v.optional(v.pipe(v.array(v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(64))), v.maxLength(50), v.transform(tags => [...new Set(tags)]))),
  focal: v.optional(v.nullable(v.object({ x: v.pipe(v.number(), v.minValue(0), v.maxValue(1)), y: v.pipe(v.number(), v.minValue(0), v.maxValue(1)) }))),
  private: v.optional(v.boolean('private: expected true or false')),
})

/** An item as the API shows it: with the URL its file is served at, without the storage key. */
const shown = (item: MediaItem) => ({ ...item, key: undefined, url: `/_atelier/media/${item.id}/${encodeURIComponent(item.filename)}` })

export default defineEventHandler(async (event) => {
  const [id, sub, ...more] = segments(event, '/api/_atelier/media')
  const rest = id === 'uploads' ? [sub, ...more].filter((s): s is string => s !== undefined) : more
  const method = event.req.method
  const batch = !sub && ['move', 'copy', 'delete'].includes(id ?? '')
  if (id !== 'uploads' && !(id === 'folders' && sub === 'move' && !rest.length) && (rest.length || (sub !== undefined && sub !== 'usage')))
    throw apiError(404, 'Not found')
  if (method !== 'GET')
    await assertMigrated()
  const who = await caller(event)
  const library = await useAtelierMedia(who.site)
  const manage = () => {
    if (!who.policy.can(who.principal, 'manage', 'media'))
      throw apiError(403, 'Your role can\'t manage media')
  }

  /** An image with its width, height and placeholder recorded, when sharp can read it. */
  async function measured(item: MediaItem): Promise<MediaItem> {
    const info = await imageInfo(library.storage, item)
    return info ? (await library.setMeasured(item.id, info))! : item
  }

  /** Resumable uploads (`/uploads/…`): each belongs to whoever started it. */
  async function uploadRequest() {
    manage()
    const [uploadId, action, ...extra] = rest
    if (extra.length)
      throw apiError(404, 'Not found')
    if (!uploadId && method === 'POST') {
      const body = await readValid(event, NewUpload)
      await countWrite(event, who)
      return library.startUpload({ ...body, createdBy: who.principal.id })
    }
    const session = uploadId ? await library.uploadSession(uploadId) : undefined
    if (!session || (session.createdBy !== who.principal.id && who.principal.role !== ADMIN_ROLE))
      throw apiError(404, `No upload "${uploadId}"`)
    if (!action && method === 'GET')
      return session
    if (!action && method === 'PUT') {
      const { offset } = validated(Offset, getQuery(event))
      if (!event.req.body)
        throw apiError(400, 'Send the chunk as the request body')
      return library.appendChunk(session.id, offset, event.req.body)
    }
    if (action === 'complete' && method === 'POST') {
      await countWrite(event, who)
      return shown(await measured(await library.completeUpload(session.id, who.principal.id)))
    }
    if (!action && method === 'DELETE') {
      await library.discardUpload(session.id)
      return { ok: true }
    }
    throw apiError(405, `${method} isn't allowed here`)
  }

  /** Many files at once (`/move`, `/copy`, `/delete`): one write, as far as the rate limit goes. */
  async function batchRequest(action: 'move' | 'copy' | 'delete') {
    manage()
    if (action === 'delete') {
      const { ids, force } = await readValid(event, BatchDelete)
      const items = await library.getMany(ids)
      const usages = (await Promise.all(items.map(async item => (await library.usage(item.id)).map(use => ({ ...use, media: item.id }))))).flat()
      if (usages.length && !force)
        throw apiError(409, `${new Set(usages.map(u => u.media)).size} of these files ${usages.length === 1 ? 'is' : 'are'} used; delete anyway with force`, { usages }, 'referenced')
      await countWrite(event, who)
      for (const item of items)
        await library.delete(item.id)
      forgetCached()
      return { deleted: items.length }
    }
    const { ids, folder } = await readValid(event, Batch)
    await countWrite(event, who)
    if (action === 'move') {
      const moved = await library.move(ids, folder)
      forgetCached()
      return { moved }
    }
    return { items: (await library.copy(ids, folder, who.principal.id)).map(shown) }
  }

  try {
    if (id === 'uploads')
      return await uploadRequest()
    if (id === 'folders' && !sub && method === 'GET')
      return { folders: await library.folders() }
    if (id === 'folders' && sub === 'move' && method === 'POST') {
      manage()
      const { from, to } = await readValid(event, FolderMove)
      await countWrite(event, who)
      const moved = await library.moveFolder(from, to)
      forgetCached()
      return { moved }
    }
    if (batch && method === 'POST')
      return await batchRequest(id as 'move' | 'copy' | 'delete')
    if (!id && method === 'GET') {
      const { deep, ...query } = validated(ListParams, getQuery(event))
      const page = await library.list({ ...query, deep: deep === 'true', limit: Math.min(query.limit ?? 50, limits().maxPageSize) })
      return { ...page, items: page.items.map(shown) }
    }
    if (!id && method === 'POST') {
      manage()
      const params = validated(UploadParams, getQuery(event))
      const max = (useAtelierServerConfig() as unknown as { limits: { maxUploadSize: number } }).limits.maxUploadSize
      if (Number(getRequestHeader(event, 'content-length') ?? 0) > max)
        throw apiError(413, `The file is larger than the ${Math.round(max / 1024 / 1024 * 10) / 10} MB allowed`)
      if (!event.req.body)
        throw apiError(400, 'Send the file as the request body')
      await countWrite(event, who)
      return shown(await measured(await library.upload({ body: event.req.body, filename: params.filename, folder: params.folder, private: params.private === 'true', shared: params.shared === 'true', createdBy: who.principal.id })))
    }
    const item = id ? await library.get(id) : undefined
    if (!item)
      throw apiError(404, `No media item "${id}"`)
    if (sub === 'usage' && method === 'GET')
      return library.usage(item.id)
    if (sub)
      throw apiError(405, `${method} isn't allowed here`)
    if (method === 'GET')
      return shown(item)
    if (method === 'PATCH') {
      manage()
      const changes = await readValid(event, Changes)
      await countWrite(event, who)
      forgetCached() // pages show its details
      return shown((await library.update(item.id, changes))!)
    }
    if (method === 'DELETE') {
      manage()
      // deleting a file in use leaves those entries without it: say where, and go ahead only when told to
      const usages = await library.usage(item.id)
      if (usages.length && getQuery(event).force !== 'true')
        throw apiError(409, `${item.filename} is used in ${usages.length} place${usages.length === 1 ? '' : 's'}; delete it anyway with ?force=true`, { usages }, 'referenced')
      await countWrite(event, who)
      await library.delete(item.id)
      forgetCached()
      return { ok: true }
    }
    throw apiError(405, `${method} isn't allowed here`)
  }
  catch (error) {
    if (error instanceof ChunkError)
      throw apiError(error.statusCode, error.message, { received: error.received }, error.statusCode === 413 ? 'too_large' : 'conflict')
    if (error instanceof MoveError)
      throw apiError(400, error.message)
    if (error instanceof UploadError)
      throw apiError(error.statusCode, error.message, {}, error.statusCode === 413 ? 'too_large' : 'unsupported_type')
    throw toHttpError(error)
  }
})
