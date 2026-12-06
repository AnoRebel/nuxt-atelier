---
"nuxt-atelier": patch
---

`useAtelierQuery` and `useAtelierEntry` are keyed by what they ask for, so a page loaded directly hydrates with the server's data. Before, `useFetch`'s automatic key (its call site) differed between the package's server and client builds: every query was fetched again in the browser, and with `lazy: true` the page hydrated as `pending`, with hydration mismatches. Components asking for the same collection query, or the same entry, now share one request; a `key` you pass still wins.
