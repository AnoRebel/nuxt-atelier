// `navigation.prefetch`: when a NuxtLink prefetches a page the catch-all serves (as the link comes into view,
// or on hover or touch, by NuxtLink's own `prefetchOn`), its entry is fetched too, and kept for
// `navigation.reuse` seconds, so following the link doesn't wait for the server.
import type { I18nAdapter } from '../../shared/i18n'
import type { AtelierRoute } from '../composables/useAtelierRouteEntry'
import { defineNuxtPlugin, useRouter } from '#imports'
import { recentRoute, rememberRoute, routeKey, routeQuery } from '../composables/useAtelierRouteEntry'

export default defineNuxtPlugin((nuxtApp) => {
  const atelier = nuxtApp.$config.public.atelier as { navigation?: { prefetch?: boolean, reuse?: number }, i18n?: I18nAdapter | null } | undefined
  if (!atelier?.navigation?.prefetch || !atelier.navigation.reuse)
    return
  const router = useRouter()
  const pending = new Set<string>()
  nuxtApp.hook('link:prefetch', async (link) => {
    const to = router.resolve(link)
    if (to.name !== 'atelier-page')
      return // the app's own page
    const query = routeQuery(to, atelier.i18n)
    const key = routeKey(query)
    if ('draft' in query || 'preview' in query || pending.has(key) || recentRoute(nuxtApp, key))
      return
    pending.add(key)
    // not found and the like: nothing kept, so the navigation asks again and shows its error
    const route = await $fetch<AtelierRoute>('/api/_atelier/routes', { query }).catch(() => undefined)
    pending.delete(key)
    if (route)
      rememberRoute(nuxtApp, key, route, query)
  })
})
