// The same entry types from the app side
import type { CollectionEntry } from '#atelier'

export function appChecks(article: CollectionEntry<'articles'>) {
  const title: string = article.title
  // @ts-expect-error not a field of articles
  void article.summary
  return title
}

export function queryChecks() {
  const { data } = useAtelierQuery('articles', { filter: { title: { contains: 'x' } }, sort: ['title'] })
  const title: string | undefined = data.value?.items[0]?.data.title
  // @ts-expect-error no field "summary"
  useAtelierQuery('articles', { filter: { summary: { eq: 'x' } } })
  const { data: one } = useAtelierEntry('articles', 'id')
  const status: 'draft' | 'published' | undefined = one.value?.data.status
  // useFetch's options pass through; `default` makes data never undefined
  const { data: lazy, status: loading } = useAtelierQuery('articles', {}, { lazy: true, server: false, default: () => ({ items: [], total: 0, next: null }) })
  const count: number = lazy.value.items.length
  const pending: boolean = loading.value === 'pending'
  // @ts-expect-error Atelier sets the request itself
  useAtelierQuery('articles', {}, { method: 'POST' })
  const { data: entry } = useAtelierEntry('articles', 'id', { depth: 1, lazy: true })
  const entryTitle: string | undefined = entry.value?.data.title
  return [title, status, count, pending, entryTitle] as const
}

export function routeEntryChecks() {
  const { data } = useAtelierRouteEntry<'articles'>()
  const title: string | undefined = data.value?.entry.data.title
  const path: string | undefined = data.value?.path
  // @ts-expect-error not a field of articles
  void data.value?.entry.data.summary
  return [title, path] as const
}
