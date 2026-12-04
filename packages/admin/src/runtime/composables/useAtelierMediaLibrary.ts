// The media library: a page of items with search and filters, uploads (in resumable chunks when large, with
// progress), editing an item's description, where it's used, and deleting it. Browsing is for everyone
// signed in; changing it takes the `media` capability (the server checks).
import type { MediaSummary } from '#atelier/shared/query'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, reactive, ref, watch } from 'vue'
import { refDebounced } from './debounced'
import { atelierFetch } from './useAtelierAdmin'

export interface MediaItem extends MediaSummary {
  size: number
  folder: string
  tags: string[]
  private: boolean
  createdAt: string
  updatedAt: string
}
export interface MediaChanges {
  title?: string | null
  alt?: Record<string, string> | null
  caption?: string | null
  credits?: string | null
  folder?: string
  tags?: string[]
  focal?: { x: number, y: number } | null
  private?: boolean
}
export interface MediaUsage { type: string, id: string, field: string }

export interface MediaListState {
  search: string
  folder: string
  tag: string
  /** `image`, `video`, `audio`, `application/pdf`, or '' for every kind. */
  kind: string
  /** `-_createdAt` (newest first), `_createdAt`, `filename`, `-size`. */
  sort: string
  page: number
  pageSize: number
}

/** Files above this go up in resumable chunks of this size. */
export const CHUNK = 5 * 1024 * 1024

// folders made in this tab that hold no file yet (shared by the library and a file's details)
const made = ref<string[]>([])

export function useAtelierMediaLibrary(initial: Partial<MediaListState> = {}) {
  const client = useQueryClient()
  const state = reactive<MediaListState>({ search: '', folder: '', tag: '', kind: '', sort: '-_createdAt', page: 1, pageSize: 40, ...initial })
  const search = refDebounced(computed(() => state.search.trim()), 250)
  watch(() => [search.value, state.folder, state.tag, state.kind, state.sort], () => state.page = 1)

  const filter = computed(() => {
    const parts = [
      search.value ? { or: ['filename', 'title', 'caption', 'credits'].map(f => ({ [f]: { contains: search.value } })) } : undefined,
      state.tag ? { tags: { contains: state.tag } } : undefined,
      state.kind ? { mime: { contains: state.kind } } : undefined,
    ].filter(Boolean)
    return parts.length > 1 ? { and: parts } : parts[0]
  })
  /** Searching or filtering: the open folder and every folder inside it; otherwise just the open folder's files. */
  const searching = computed(() => !!filter.value)
  const params = computed(() => ({
    limit: state.pageSize,
    offset: (state.page - 1) * state.pageSize,
    folder: state.folder,
    sort: state.sort,
    ...searching.value ? { deep: 'true', filter: JSON.stringify(filter.value) } : {},
  }))
  const list = useQuery({
    queryKey: ['atelier', 'media', 'list', params],
    queryFn: () => atelierFetch<{ items: MediaItem[], total: number }>('/media', { query: params.value }),
    placeholderData: keepPreviousData,
  })
  const refresh = () => client.invalidateQueries({ queryKey: ['atelier', 'media'] })

  // folders: the paths files are in (with each level above them), and those made here that hold no file yet
  const folderList = useQuery({
    queryKey: ['atelier', 'media', 'folders'],
    queryFn: () => atelierFetch<{ folders: { folder: string, count: number }[] }>('/media/folders'),
  })
  /** Every folder, with how many files it and the folders in it hold. */
  const folders = computed(() => folderTree([...(folderList.data.value?.folders ?? []), ...made.value.map(folder => ({ folder, count: 0 }))]))
  /** The folders directly in `state.folder`; searching, those anywhere inside it whose name matches. */
  const subfolders = computed(() => searching.value
    ? search.value ? folders.value.filter(f => f.folder !== state.folder && within(f.folder, state.folder) && f.name.toLowerCase().includes(search.value.toLowerCase())) : []
    : folders.value.filter(f => parentOf(f.folder) === state.folder))
  /** Makes a folder in the current one and opens it: it lasts once a file is in it. */
  function makeFolder(name: string) {
    const path = state.folder ? `${state.folder}/${name}` : name
    made.value = [...new Set([...made.value, path])]
    state.folder = path
  }
  /** Moves (or renames) folder `from` to the path `to`, with what's inside it; the open folder follows. */
  async function moveFolder(from: string, to: string) {
    const renamed = (path: string) => path === from || path.startsWith(`${from}/`) ? to + path.slice(from.length) : path
    if (folders.value.find(f => f.folder === from)?.count)
      await atelierFetch('/media/folders/move', { method: 'POST', body: { from, to } })
    made.value = [...new Set(made.value.map(renamed))]
    state.folder = renamed(state.folder)
    await refresh()
  }
  /** Removes an empty folder (one with files stays, as files hold folders up). */
  function removeFolder(path: string) {
    made.value = made.value.filter(f => !within(f, path))
    if (within(state.folder, path))
      state.folder = parentOf(path)
  }
  /** Moves or copies files into `folder`. */
  async function transfer(action: 'move' | 'copy', ids: string[], folder: string) {
    try {
      return await atelierFetch<{ moved?: number, items?: MediaItem[] }>(`/media/${action}`, { method: 'POST', body: { ids, folder } })
    }
    finally {
      await refresh()
    }
  }
  /** Deletes files; refused (409 `referenced`, with `usages`) while entries use any of them, unless `force`. */
  async function removeMany(ids: string[], force = false) {
    try {
      return await atelierFetch<{ deleted: number }>('/media/delete', { method: 'POST', body: { ids, force } })
    }
    finally {
      await refresh()
    }
  }

  /** Uploads in progress, by file name: the share sent so far, 0 to 1. */
  const progress = ref<Record<string, number>>({})
  async function upload(file: File, options: { folder?: string, private?: boolean } = {}): Promise<MediaItem> {
    const set = (share: number) => progress.value = { ...progress.value, [file.name]: share }
    set(0)
    try {
      if (file.size <= CHUNK) {
        // the body is the file
        const query = { filename: file.name, ...options.folder ? { folder: options.folder } : {}, ...options.private ? { private: 'true' } : {} }
        const item = await atelierFetch<MediaItem>('/media', { method: 'POST', query, body: file })
        set(1)
        return item
      }
      const session = await atelierFetch<{ id: string }>('/media/uploads', { method: 'POST', body: { filename: file.name, size: file.size, ...options } })
      let offset = 0
      while (offset < file.size) {
        try {
          await atelierFetch(`/media/uploads/${session.id}`, { method: 'PUT', query: { offset }, body: file.slice(offset, offset + CHUNK) })
          offset = Math.min(file.size, offset + CHUNK)
        }
        catch (error) {
          // a chunk the server got some of (a dropped connection): carry on from where it stands
          const status = await atelierFetch<{ received: number }>(`/media/uploads/${session.id}`).catch(() => undefined)
          if (!status || status.received === offset)
            throw error
          offset = status.received
        }
        set(offset / file.size)
      }
      return await atelierFetch<MediaItem>(`/media/uploads/${session.id}/complete`, { method: 'POST' })
    }
    finally {
      const { [file.name]: _, ...rest } = progress.value
      progress.value = rest
      await refresh()
    }
  }

  return {
    state,
    items: computed(() => list.data.value?.items ?? []),
    total: computed(() => list.data.value?.total ?? 0),
    pages: computed(() => Math.max(1, Math.ceil((list.data.value?.total ?? 0) / state.pageSize))),
    loading: list.isPending,
    searching,
    folders,
    subfolders,
    makeFolder,
    moveFolder,
    removeFolder,
    transfer,
    removeMany,
    upload,
    progress,
    update: useMutation({
      mutationFn: ({ id, changes }: { id: string, changes: MediaChanges }) => atelierFetch<MediaItem>(`/media/${encodeURIComponent(id)}`, { method: 'PATCH', body: changes }),
      onSuccess: refresh,
    }),
    usage: (id: string) => atelierFetch<MediaUsage[]>(`/media/${encodeURIComponent(id)}/usage`),
    /** Deletes an item; refused (409 `referenced`, with `usages`) while entries use it, unless `force`. */
    remove: useMutation({
      mutationFn: ({ id, force }: { id: string, force?: boolean }) => atelierFetch(`/media/${encodeURIComponent(id)}`, { method: 'DELETE', ...force ? { query: { force: 'true' } } : {} }),
      onSuccess: refresh,
    }),
  }
}

/** One media item, for a media field's preview. */
export function useAtelierMediaItem(id: () => string | null | undefined) {
  return useQuery({
    queryKey: ['atelier', 'media', 'item', computed(() => id() ?? '')],
    queryFn: () => atelierFetch<MediaItem>(`/media/${encodeURIComponent(id()!)}`),
    enabled: computed(() => !!id()),
  })
}

/** Whether `path` is `folder` or inside it ('' holds everything). */
export const within = (path: string, folder: string) => !folder || path === folder || path.startsWith(`${folder}/`)
export const parentOf = (path: string) => path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''

/** Folders with each level above them added (`a/b` brings `a`), and counts that include the folders inside. */
export function folderTree(list: { folder: string, count: number }[]): { folder: string, name: string, count: number }[] {
  const counts = new Map<string, number>()
  for (const { folder, count } of list) {
    for (let path = folder; path; path = parentOf(path))
      counts.set(path, (counts.get(path) ?? 0) + count)
  }
  return [...counts].map(([folder, count]) => ({ folder, name: folder.slice(folder.lastIndexOf('/') + 1), count })).toSorted((a, b) => a.folder.localeCompare(b.folder))
}
