import type { AsyncData, KeysOf, NuxtError, UseFetchOptions } from 'nuxt/app'
import type { MaybeRefOrGetter } from 'vue'
import type { AtelierSingletons, SingletonEntry } from '../../shared/infer'
import type { CollectionName, CollectionQuery, TypedEntry, TypedEntryList } from '../../shared/query'
import { computed, toValue } from 'vue'
import { useFetch } from '#imports'
import { toSearchParams } from '../../shared/query'

// Return types spelled out: the package's declarations are built without the app's `#imports`, where
// `useFetch` would be untyped, and an inferred return would ship as `any`.
type Fetched<T, D = undefined> = AsyncData<T | D, NuxtError<unknown> | undefined>

/**
 * `useFetch`'s options (`lazy`, `server`, `default`, `immediate`, `watch`, `getCachedData`, `dedupe`, `deep`…),
 * without the ones Atelier sets itself: the request (`query`, `method`, `body`, `baseURL`, `$fetch`) and the
 * data's shape (`transform`, `pick`). With `default`, `data` is never undefined.
 */
export type AtelierFetchOptions<T, D = undefined> = Omit<UseFetchOptions<T, T, KeysOf<T>, D>, 'query' | 'params' | 'method' | 'body' | 'baseURL' | '$fetch' | 'transform' | 'pick'>

/**
 * A page of a collection's entries from the content API, with SSR: `useFetch` under the hood, so it
 * renders on the server (with the visitor's session) and refetches when the query changes. `fetchOptions`
 * go to `useFetch`, e.g. `{ lazy: true }` to render before the data is there (`status` is `pending` until).
 */
export function useAtelierQuery<N extends CollectionName, Q extends CollectionQuery<N> = CollectionQuery<N>, D = undefined>(name: N, query?: MaybeRefOrGetter<Q>, fetchOptions?: AtelierFetchOptions<TypedEntryList<N, Q extends { depth: number } ? true : false>, D>): Fetched<TypedEntryList<N, Q extends { depth: number } ? true : false>, D> {
  const params = computed(() => toSearchParams(toValue(query)))
  return useFetch(`/api/_atelier/collections/${name}`, {
    // keyed by the request: useFetch's own key is its call site, which differs between the package's server
    // and client builds, so the client would never find the server's data. Calls asking the same share it.
    key: () => `atelier:query:${name}:${new URLSearchParams(params.value)}`,
    ...fetchOptions as object,
    query: params,
  }) as never
}

/**
 * One entry from the content API, with SSR. `depth` populates its relations; `locale` reads a localized one's
 * translation. The other options go to `useFetch`, e.g. `lazy: true`.
 */
export function useAtelierEntry<N extends CollectionName, Dp extends number | undefined = undefined, D = undefined>(name: N, id: MaybeRefOrGetter<string>, options?: { depth?: Dp, locale?: MaybeRefOrGetter<string | undefined> } & AtelierFetchOptions<TypedEntry<N, Dp extends number ? true : false>, D>): Fetched<TypedEntry<N, Dp extends number ? true : false>, D> {
  const { depth, locale, ...fetchOptions } = options ?? {}
  const params = computed(() => ({
    ...depth === undefined ? {} : { depth: String(depth) },
    ...toValue(locale) === undefined ? {} : { locale: toValue(locale)! },
  }))
  return useFetch(() => `/api/_atelier/collections/${name}/${encodeURIComponent(toValue(id))}`, {
    key: () => `atelier:entry:${name}:${toValue(id)}:${new URLSearchParams(params.value)}`, // see useAtelierQuery
    ...fetchOptions as object,
    query: params,
  }) as never
}

/** A singleton as the content API answers it: the entry, with the singleton's data. */
export type Singleton<N extends keyof AtelierSingletons & string> = Omit<TypedEntry<CollectionName>, 'data' | 'path' | 'paths'> & { data: SingletonEntry<N> }

/**
 * A singleton from the content API (site settings, a footer), with SSR: one request per page wherever it's
 * used, shared by key (Atelier's own: a `key` option is ignored). `depth` populates its relations; the other
 * options go to `useFetch`.
 */
export function useAtelierSingleton<N extends keyof AtelierSingletons & string, D = undefined>(name: N, options?: { depth?: number } & AtelierFetchOptions<Singleton<N>, D>): Fetched<Singleton<N>, D> {
  const { depth, ...fetchOptions } = options ?? {}
  return useFetch(`/api/_atelier/singletons/${name}`, {
    ...fetchOptions as object,
    key: `atelier:singleton:${name}:${depth ?? 0}`,
    query: depth === undefined ? {} : { depth: String(depth) },
  }) as never
}
