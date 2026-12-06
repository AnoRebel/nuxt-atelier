# @nuxt-atelier/editor

## 0.1.3

### Patch Changes

- 1b583fe: Crystal Neuo 4.8. While a collection list loads, screen readers now hear "Loading…" (in the admin's language) instead of nothing.

## 0.1.2

### Patch Changes

- 59c9a16: The pointer now matches what a press does:
  - a hand on everything that acts, checkboxes and radio options included;
  - not-allowed on disabled controls;
  - progress on a busy button;
  - grab, then grabbing, on what can be dragged.
  
  In the media library, a drop that would do nothing (a folder onto itself, a folder inside it or the folder it's in, or files onto the folder they're in) shows the "no drop" cursor and isn't outlined.
- 4e61678: The admin and the editor use crystal-neuo 4.5.0 from npm (`@crystal-neuo/vue`, `@crystal-neuo/css`, `@crystal-neuo/tokens`) instead of a copy inside the package. Controls are a little tighter (30/36/44px), and labels are optically centred.

## 0.1.1

### Patch Changes

- 219a934: A page wider than the editor's preview is scaled down to fit, whole, instead of cut off; the selection outline, its label and comment markers keep their size. The toolbar's controls line up, and the title field under "Reuse this block" is full width.

## 0.1.0

### Minor Changes

- 7b09c1d: First release: sign-in through Better Auth, media storage on S3-compatible services and Vercel Blob, and choosing nuxt-i18n-micro or @nuxtjs/i18n for the site's localized URLs. AI assist on any AI SDK provider: suggestions editors review (rewrite, translate, SEO, alt text), an assistant whose proposed requests the user approves and sends as themselves, exclusions, limits and a usage report. The visual editor: the real page in a frame rendering unsaved edits, selection in sync with the block structure and forms, in-place text editing, undo and redo, keyboard moves. Nuxt DevTools panels for the content schema, migrations (applied, pending, blocked, and applying them), background jobs (and retrying them) and the admin, in development only.
