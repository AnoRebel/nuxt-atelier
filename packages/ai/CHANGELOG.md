# @nuxt-atelier/ai

## 0.1.5

### Patch Changes

- Updated dependencies [1b583fe]
- Updated dependencies [f5bc4d2]
- Updated dependencies [2457083]
- Updated dependencies [7fbdcd4]
- Updated dependencies [5c24c9a]
  - @nuxt-atelier/admin@0.4.1
  - nuxt-atelier@0.4.0

## 0.1.4

### Patch Changes

- cf5ac00: When the model answers with nothing, AI assist now reports "The AI provider gave no answer. Try again." It used to show an empty suggestion, and **Use it** would then empty the field. An assistant proposal whose body the model sent as a JSON string is now read as the object it contains; one whose body isn't an object is dropped instead of being sent.
- Updated dependencies [71250be]
- Updated dependencies [0d9a8ee]
- Updated dependencies [59c9a16]
- Updated dependencies [ac60943]
- Updated dependencies [9928ea1]
- Updated dependencies [53776ef]
- Updated dependencies [e02207e]
- Updated dependencies [a11249c]
- Updated dependencies [bb60847]
- Updated dependencies [5a54e17]
- Updated dependencies [d58d196]
- Updated dependencies [53776ef]
- Updated dependencies [df061fb]
- Updated dependencies [d11d976]
- Updated dependencies [4e61678]
- Updated dependencies [d06957c]
- Updated dependencies [eca8838]
- Updated dependencies [090c011]
- Updated dependencies [4b566c0]
- Updated dependencies [8c18ec5]
- Updated dependencies [16f6d88]
  - @nuxt-atelier/admin@0.4.0
  - nuxt-atelier@0.3.0

## 0.1.3

### Patch Changes

- Updated dependencies [5e6abb2]
  - @nuxt-atelier/admin@0.3.0

## 0.1.2

### Patch Changes

- Updated dependencies [1297888]
- Updated dependencies [1297888]
- Updated dependencies [22f8f5f]
- Updated dependencies [ffb4d09]
  - @nuxt-atelier/admin@0.2.0
  - nuxt-atelier@0.2.1

## 0.1.1

### Patch Changes

- Updated dependencies [f23f2a1]
- Updated dependencies [4a54142]
- Updated dependencies [2c1695b]
- Updated dependencies [113eee9]
- Updated dependencies [1e75d87]
- Updated dependencies [c1c08f7]
- Updated dependencies [dd93c0d]
- Updated dependencies [dee31ad]
  - @nuxt-atelier/admin@0.1.2
  - nuxt-atelier@0.2.0

## 0.1.0

### Minor Changes

- 7b09c1d: First release: sign-in through Better Auth, media storage on S3-compatible services and Vercel Blob, and choosing nuxt-i18n-micro or @nuxtjs/i18n for the site's localized URLs. AI assist on any AI SDK provider: suggestions editors review (rewrite, translate, SEO, alt text), an assistant whose proposed requests the user approves and sends as themselves, exclusions, limits and a usage report. The visual editor: the real page in a frame rendering unsaved edits, selection in sync with the block structure and forms, in-place text editing, undo and redo, keyboard moves. Nuxt DevTools panels for the content schema, migrations (applied, pending, blocked, and applying them), background jobs (and retrying them) and the admin, in development only.

### Patch Changes

- Updated dependencies [18200bf]
- Updated dependencies [7b09c1d]
  - @nuxt-atelier/admin@0.1.0
  - nuxt-atelier@0.1.0
