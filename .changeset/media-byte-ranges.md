---
"nuxt-atelier": patch
"@nuxt-atelier/storage-s3": patch
"@nuxt-atelier/storage-vercel-blob": patch
---

Media files answer byte-range requests with `206 Partial Content` (and `416` past the end), so videos play on iPhone and Mac Safari and players can seek. Each storage driver reads only the requested bytes, and an open-ended range gets at most 4 MiB, so videos also play on Vercel, whose responses are capped at 4.5 MB. A custom driver's `get` receives the optional range; one that ignores it still serves the whole file.
