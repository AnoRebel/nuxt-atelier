---
"nuxt-atelier": minor
---

`useAtelierQuery`, `useAtelierEntry` and `useAtelierSingleton` take `useFetch`'s options (`lazy`, `server`, `default`, `immediate`, `watch`, `getCachedData`, `dedupe`…), typed as `AtelierFetchOptions`: `useAtelierQuery` as a third argument, the others beside `depth` and `locale`. With `lazy: true` a page renders without waiting for its content, for loading skeletons; with `default`, `data` is never undefined.
