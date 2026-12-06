---
"nuxt-atelier": minor
---

Faster navigation on slow connections. `navigation.reuse` (60 seconds by default) lets the browser reuse an entry it loaded moments ago, so going back or forward to a page doesn't wait for the server again. `navigation.prefetch: true` loads a linked entry when its `<NuxtLink>` prefetches. The routing docs also note that a page component needs a single root element, with no comments beside it.
