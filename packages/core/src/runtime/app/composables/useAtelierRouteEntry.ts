import type { AsyncData, NuxtApp, NuxtError } from 'nuxt/app'
import type { CollectionName, MediaSummary, TypedEntry } from '../../shared/query'
import type { I18nAdapter } from '../../shared/i18n'
import { useAsyncData, useNuxtApp, useRequestFetch, useRoute, useRuntimeConfig } from '#imports'
import { splitLocalePath } from '../../shared/i18n'

/** What `GET /api/_atelier/routes` answers for a path: the entry served there and how to render it. */
export interface AtelierRoute<N extends CollectionName = CollectionName> {
  path: string
  locale: string
  kind: 'collection' | 'singleton'
  name: string
  id: string
  component: string | null
  layout: string | null
  /** The entry's blocks fields, rendered in this order when there's no component. */
  blocks: string[]
  entry: TypedEntry<N>
  /** The media items the entry uses, by id. */
  media?: Record<string, MediaSummary>
  /** A localized entry published in more than one locale: its path in each (without a locale prefix). */
  alternates?: Record<string, string>
  /** Structured data from the type's `route.jsonLd`. */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[]
}

/**
 * The entry served at the current URL, for the app's own layouts and components: the same request the
 * catch-all page makes (one fetch, shared by key), refetched when the route changes. `data` is null on
 * a URL no entry has, or one the visitor can't read; pass the collection's name for typed data.
 *
 * Drafts show with `?_atelier=preview` for editors who can edit the type, and with a shared preview
 * link's `?_atelier_preview=<token>` for anyone, until it expires.
 */
// the return type spelled out: the package's declarations are built without the app's `#imports`
export function useAtelierRouteEntry<N extends CollectionName = CollectionName>(): AsyncData<AtelierRoute<N> | undefined, NuxtError<unknown> | undefined> {
  const route = useRoute()
  const nuxtApp = useNuxtApp()
  const fetch = useRequestFetch() // forwards the visitor's cookies during SSR
  const i18n = (useRuntimeConfig().public.atelier as { i18n?: I18nAdapter | null } | undefined)?.i18n
  return useAsyncData(() => routeKey(routeQuery(route, i18n)), () => {
    const query = routeQuery(route, i18n)
    // the layout middleware asked and was refused (not found, gone): the same answer, not a second request
    const answers = routeAnswers(nuxtApp)
    const answered = answers.get(routeKey(query))
    if (answered && 'error' in answered) {
      answers.delete(routeKey(query)) // once: a refresh asks again
      return Promise.reject(answered.error)
    }
    return fetch<AtelierRoute<N>>('/api/_atelier/routes', { query }).then((data) => {
      rememberRoute(nuxtApp, routeKey(query), data, query)
      return data
    })
  }, {
    // the layout middleware's answer for this navigation, by the page and a layout reading the entry alike;
    // hydrating, the server's; else one the browser got moments ago. A refresh asks again.
    getCachedData: (key, app, context) => {
      if (app.isHydrating)
        return app.payload.data[key]
      if (context.cause === 'refresh:manual' || context.cause === 'refresh:hook')
        return undefined
      // a page seen moments ago (back, forward, a link followed again) or prefetched: see `navigation`
      const answered = routeAnswers(app).get(key)
      return answered && 'data' in answered ? answered.data : recentRoute(app, key) ?? app.static.data[key]
    },
  }) as AsyncData<AtelierRoute<N> | undefined, NuxtError<unknown> | undefined>
}

/** The routes endpoint's query for a route: its path (an i18n module's locale prefix split off), and draft or preview. */
export function routeQuery(route: { path: string, query: Record<string, unknown> }, i18n: I18nAdapter | null | undefined): Record<string, string> {
  const token = route.query._atelier_preview
  return {
    // with an i18n module, `/de/produkte/stuhl` is the German entry at `/produkte/stuhl`
    ...i18n ? splitLocalePath(i18n, route.path) : { path: route.path },
    ...route.query._atelier === 'preview' || route.query._atelier === 'edit' ? { draft: 'true' } : {},
    ...typeof token === 'string' ? { preview: token } : {},
  }
}

export const routeKey = (query: Record<string, string>): string => `atelier:route:${JSON.stringify(query)}`

/** The layout middleware's answers from the routes endpoint, by key, for the page's fetch. Per app (per request on the server). */
export function routeAnswers(nuxtApp: NuxtApp): Map<string, { data: AtelierRoute } | { error: unknown }> {
  const app = nuxtApp as NuxtApp & { _atelierRoutes?: Map<string, { data: AtelierRoute } | { error: unknown }> }
  return app._atelierRoutes ??= new Map()
}

/** Route answers the browser keeps for `navigation.reuse` seconds, by key, newest last. */
const MAX_RECENT = 50
function recent(app: NuxtApp): Map<string, { data: AtelierRoute, at: number }> {
  const owner = app as NuxtApp & { _atelierRecent?: Map<string, { data: AtelierRoute, at: number }> }
  return owner._atelierRecent ??= new Map()
}
const reuseMs = (app: NuxtApp) => ((app.$config.public.atelier as { navigation?: { reuse?: number } } | undefined)?.navigation?.reuse ?? 0) * 1000

/** Keeps a route answer in the browser for `navigation.reuse` seconds: never a draft or a preview, never on the server. */
export function rememberRoute(app: NuxtApp, key: string, data: AtelierRoute, query: Record<string, string>): void {
  if (import.meta.server || !reuseMs(app) || 'draft' in query || 'preview' in query)
    return
  const kept = recent(app)
  kept.delete(key)
  kept.set(key, { data, at: Date.now() })
  if (kept.size > MAX_RECENT)
    kept.delete(kept.keys().next().value!)
}

/** A route answer the browser got less than `navigation.reuse` seconds ago, if any. */
export function recentRoute(app: NuxtApp, key: string): AtelierRoute | undefined {
  const hit = recent(app).get(key)
  return hit && Date.now() - hit.at < reuseMs(app) ? hit.data : undefined
}
