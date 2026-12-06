# @nuxt-atelier/storage-vercel-blob

## 0.2.1

### Patch Changes

- Updated dependencies [aaf6699]
- Updated dependencies [8678ef7]
  - nuxt-atelier@0.4.1

## 0.2.0

### Minor Changes

- 5c24c9a: Scheduled backups. With `backups: { every: 24, keep: 7 }`, a background job writes a gzipped export of the database (as `atelier export` does) to the media storage under `atelier-backups/`, and keeps the newest seven; `backups.exclude` leaves out groups like `logs`, `jobs` or `users`, as `atelier export --exclude` now does. Administrators can start a backup, list backups and download one through `/api/_atelier/backups`, then restore it with `atelier import`. Storage drivers gain an optional `list(prefix)`; the local, S3 and Vercel Blob drivers implement it. The backup docs now list everything an export holds: every table but sessions and rate-limit counters.

### Patch Changes

- Updated dependencies [f5bc4d2]
- Updated dependencies [2457083]
- Updated dependencies [7fbdcd4]
- Updated dependencies [5c24c9a]
  - nuxt-atelier@0.4.0

## 0.1.7

### Patch Changes

- Updated dependencies [677524e]
  - nuxt-atelier@0.3.2

## 0.1.6

### Patch Changes

- afdc492: Media files answer byte-range requests with `206 Partial Content` (and `416` past the end), so videos play on iPhone and Mac Safari and players can seek. Each storage driver reads only the requested bytes, and an open-ended range gets at most 4 MiB, so videos also play on Vercel, whose responses are capped at 4.5 MB. A custom driver's `get` receives the optional range; one that ignores it still serves the whole file.
- Updated dependencies [afdc492]
  - nuxt-atelier@0.3.1

## 0.1.5

### Patch Changes

- Updated dependencies [0d9a8ee]
- Updated dependencies [5a54e17]
- Updated dependencies [d06957c]
- Updated dependencies [eca8838]
- Updated dependencies [090c011]
- Updated dependencies [4b566c0]
- Updated dependencies [8c18ec5]
- Updated dependencies [16f6d88]
  - nuxt-atelier@0.3.0

## 0.1.4

### Patch Changes

- Updated dependencies [0fa9b69]
  - nuxt-atelier@0.2.2

## 0.1.3

### Patch Changes

- Updated dependencies [22f8f5f]
- Updated dependencies [ffb4d09]
  - nuxt-atelier@0.2.1

## 0.1.2

### Patch Changes

- Updated dependencies [2c1695b]
- Updated dependencies [113eee9]
- Updated dependencies [1e75d87]
- Updated dependencies [c1c08f7]
- Updated dependencies [dd93c0d]
- Updated dependencies [dee31ad]
  - nuxt-atelier@0.2.0

## 0.1.1

### Patch Changes

- Updated dependencies [9bb03ca]
- Updated dependencies [6e21e3a]
  - nuxt-atelier@0.1.1

## 0.1.0

### Minor Changes

- 7b09c1d: First release: sign-in through Better Auth, media storage on S3-compatible services and Vercel Blob, and choosing nuxt-i18n-micro or @nuxtjs/i18n for the site's localized URLs. AI assist on any AI SDK provider: suggestions editors review (rewrite, translate, SEO, alt text), an assistant whose proposed requests the user approves and sends as themselves, exclusions, limits and a usage report. The visual editor: the real page in a frame rendering unsaved edits, selection in sync with the block structure and forms, in-place text editing, undo and redo, keyboard moves. Nuxt DevTools panels for the content schema, migrations (applied, pending, blocked, and applying them), background jobs (and retrying them) and the admin, in development only.

### Patch Changes

- Updated dependencies [7b09c1d]
  - nuxt-atelier@0.1.0
