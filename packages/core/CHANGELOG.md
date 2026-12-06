# nuxt-atelier

## 0.4.1

### Patch Changes

- aaf6699: Images uploaded from server code (`useAtelierMedia().upload()`, as seed and import scripts do) get their width, height and placeholder at once, like admin uploads; before, only the upload endpoint measured them. `<AtelierImage>` and `<AtelierPicture>` no longer render an empty `style=""` on images without a placeholder.
- 8678ef7: `useAtelierQuery` and `useAtelierEntry` are keyed by what they ask for, so a page loaded directly hydrates with the server's data. Before, `useFetch`'s automatic key (its call site) differed between the package's server and client builds: every query was fetched again in the browser, and with `lazy: true` the page hydrated as `pending`, with hydration mismatches. Components asking for the same collection query, or the same entry, now share one request; a `key` you pass still wins.

## 0.4.0

### Minor Changes

- f5bc4d2: `useAtelierQuery`, `useAtelierEntry` and `useAtelierSingleton` take `useFetch`'s options (`lazy`, `server`, `default`, `immediate`, `watch`, `getCachedData`, `dedupe`…), typed as `AtelierFetchOptions`: `useAtelierQuery` as a third argument, the others beside `depth` and `locale`. With `lazy: true` a page renders without waiting for its content, for loading skeletons; with `default`, `data` is never undefined.
- 2457083: Image placeholders: until an image loads, `<AtelierImage>` and `<AtelierPicture>` show its dominant colour with a tiny blurred preview, recorded at upload and sent inline with the page. `media.placeholder` chooses `'blur'` (the default), `'color'` or `false`. A background job fills in images uploaded earlier. **Breaking:** the media table has a new `placeholder` column; run `atelier migrate generate` and apply the migration (see [the upgrade notes](https://nuxt-atelier.anorebel.net/getting-started/upgrading#04-image-placeholders-need-a-migration)).
- 7fbdcd4: Faster navigation on slow connections. `navigation.reuse` (60 seconds by default) lets the browser reuse an entry it loaded moments ago, so going back or forward to a page doesn't wait for the server again. `navigation.prefetch: true` loads a linked entry when its `<NuxtLink>` prefetches. The routing docs also note that a page component needs a single root element, with no comments beside it.
- 5c24c9a: Scheduled backups. With `backups: { every: 24, keep: 7 }`, a background job writes a gzipped export of the database (as `atelier export` does) to the media storage under `atelier-backups/`, and keeps the newest seven; `backups.exclude` leaves out groups like `logs`, `jobs` or `users`, as `atelier export --exclude` now does. Administrators can start a backup, list backups and download one through `/api/_atelier/backups`, then restore it with `atelier import`. Storage drivers gain an optional `list(prefix)`; the local, S3 and Vercel Blob drivers implement it. The backup docs now list everything an export holds: every table but sessions and rate-limit counters.

## 0.3.2

### Patch Changes

- 677524e: `#atelier/server` exports the `Redirect` type, and the routing docs show how server code manages redirects through `useAtelierEntries(site).redirects`.

## 0.3.1

### Patch Changes

- afdc492: Media files answer byte-range requests with `206 Partial Content` (and `416` past the end), so videos play on iPhone and Mac Safari and players can seek. Each storage driver reads only the requested bytes, and an open-ended range gets at most 4 MiB, so videos also play on Vercel, whose responses are capped at 4.5 MB. A custom driver's `get` receives the optional range; one that ignores it still serves the whole file.

## 0.3.0

### Minor Changes

- 0d9a8ee: More of the admin is configurable. In app config, `atelierAdmin.inspector` picks and orders the sections of the entry inspector (status, schedule, seo, comments, history). On a collection, `admin.sort` sets its list's default order until a person picks their own. On the dashboard, **Customize** lets each person hide widgets for themselves; the choice is remembered in their browser.
- 5a54e17: The admin's pager (crystal-neuo's Pagination) has First, Previous, Next and Last buttons along with the page numbers, all labelled in the admin's language. The schema endpoint now sends `maxPageSize`, so the rows-per-page choices stop at the server's limit and a remembered size above it is lowered. The dashboard's **Customize** dialog no longer offers recent activity to people who can't see it. Toolbars use crystal-neuo's `cn-field-row`, so a button lines up with labelled fields again. crystal-neuo is now 4.7.0.
- d06957c: Lists of drafts filter by publish state: `?draft=true&status=draft|published|changed` (never published, published as they are, or changed since), in the content API and its OpenAPI description. The admin's lists of versioned collections have an All / Draft / Published / Changed switch.
- eca8838: The media library works as a file manager.
  
  - **API:** `GET /api/_atelier/media` takes `folder` and `deep=true` to list one folder, or that folder and every folder inside it. New endpoints `POST /media/move`, `/media/copy` and `/media/delete` act on many files in one request, and `POST /media/folders/move` moves or renames a folder along with the folders and files inside it.
  - **Admin, top level:** **Files**, the top level, now shows only the files that aren't in a folder. A search or filter looks in the open folder and every folder inside it, and shows which folder each result is in.
  - **Admin, actions:**
    - Files and folders have right-click menus. A file's menu has details, open in a new tab, copy link, download, select, move, copy, duplicate and delete. A folder's menu has open, upload here, new folder inside, rename, move, and delete (only when it's empty).
    - Dragging files onto a folder, or onto the path at the top, moves them. Holding Ctrl or Alt copies them instead. Folders can be dragged into other folders.
    - Files can be selected with their checkboxes, Ctrl/⌘-click, Shift-click or Ctrl+A. A bar then moves, copies or deletes the selection.
    - The list can be sorted by date, name or size.
- 090c011: Media folders. `GET /api/_atelier/media/folders` lists the folders files are in, with how many files each holds. The admin's media library now browses them: folders show above the files, with a path back up and **New folder**. Files uploaded inside a folder go into it, and the folder field in a file's details suggests the existing folders.
- 8c18ec5: Turso embedded replicas. Add `&replica=<file>` (and optionally `&syncInterval=<seconds>`, 60 by default) to a `libsql:` database URL. Pages then read from a local copy of the database, while saves go to Turso and come straight back into the copy. The copy is brought up to date when the server starts, then every `syncInterval` seconds. The `atelier` command ignores the replica and works on Turso directly.

### Patch Changes

- 4b566c0: When a URL is already taken, the error now names the other entry by its title (`title`, `name`, `label`, else its first text field), as editors know it, instead of its id. Entries that move below a parent are named the same way. The id is still used for an entry without a title.
- 16f6d88: Turso and other libSQL servers are now tested: the storage tests and CI run every engine test against the libSQL server. Database errors no longer show the token in a Turso URL (`?authToken=`): like a password, it's shown as `***`.

## 0.2.2

### Patch Changes

- 0fa9b69: Fixes for Nuxt 5 (Nitro 3), found by testing against its nightly:
  
  - The admin's real-time connection checks its ticket and origin again. Nitro 3 didn't find the route's WebSocket hooks, so it accepted every upgrade without them: no ticket or origin check, and no messages. Nuxt 4 (Nitro 2) was not affected.
  - On Vercel, the job schedule is no longer added twice: Nitro 3 adds its own cron for scheduled tasks, so Nuxt Atelier adds none there.
  - A project whose path contains "nuxt-atelier" builds a server that starts: Nuxt 5 passed the module's name to Nitro 3 as a pattern matching any such path, which bundled native dependencies like libSQL's.

## 0.2.1

### Patch Changes

- 22f8f5f: `nuxt dev` on a fresh clone (no `.nuxt` yet) applies the schema on its first start. The dev migration ran before Nuxt wrote `.nuxt/tsconfig.json`, so with a `tsconfig.json` that extends it, drizzle-kit failed with "File './.nuxt/tsconfig.json' not found" until the next start.
- ffb4d09: `<AtelierRichText>` renders links to the site's own pages with `NuxtLink` again, so they navigate in the app instead of reloading the page. It looked `NuxtLink` up as a global component, which Nuxt's aren't, and fell back to a plain `<a>` with a Vue warning.

## 0.2.0

### Minor Changes

- 113eee9: Node.js 22 is no longer supported or tested: Nuxt Atelier supports Node 24 and 26. (Node 22 is in maintenance until April 2027; with Nuxt 4.7 it fails one of its own internal checks while building an app with the DevTools integration.)
- 1e75d87: A CMS page's layout is now rendered by your app's `<NuxtLayout>`, like any other page, instead of by the catch-all page itself. The type's `route.layout` is set on the route before it renders, so props and attributes you give `<NuxtLayout>` reach it, an explicit `name` (a layout chosen at runtime) wins without wrapping the page twice, and `setPageLayout(name, props)` in a global middleware or plugin applies. The page reads the route the layout middleware already fetched, so there's still one request per page.
  
  Your `app.vue` needs a `<NuxtLayout>` around `<NuxtPage />` for layouts to apply, as it already does for your own pages; Nuxt's default `app.vue` has one. A pass-through layout used to avoid double layouts (`<slot />`) can go.

### Patch Changes

- 2c1695b: A reply saved in the same millisecond as its thread's first comment is listed after it on every database, not in random order.
- c1c08f7: With `auth.passkeys` on, the build stops early and names `@simplewebauthn/server` or `@simplewebauthn/browser` if either isn't installed, instead of failing in the bundler. The installation and authentication docs list both packages.
- dd93c0d: The published types are typed again. `defineBlock` and the field helpers from `#atelier` lost their declarations to a same-named internal shim, so props built from them were untyped. `useAtelierQuery`, `useAtelierEntry`, `useAtelierSingleton`, `useAtelierRouteEntry` and `useAtelierSiteSearch` were declared as returning `any`.
- dee31ad: `@vue/compiler-sfc`, which reads your blocks, is now `^3.5.46` instead of an exact version, so it dedupes with your app's Vue. Tested with Nuxt 4.7.0 and Vue 3.5.46.

## 0.1.1

### Patch Changes

- 9bb03ca: The form editor shows each field's settings only for the types that use them (options for select and radio, a pattern for text…), with help text, and the label in other languages as one input per locale (none on a single-language site) instead of JSON. `newBlock` (a new block with its defaults) moves to the shared blocks helpers.
- 6e21e3a: `<AtelierForm>` sends the CSRF header a signed-in browser needs: people signed in to the admin could not send the site's forms (refused with "the x-atelier-csrf header is missing or wrong").

## 0.1.0

### Minor Changes

- 7b09c1d: First release: content types (collections, singletons, routable pages) defined in TypeScript, block components registered from `defineBlock()`, migrations for SQLite, libSQL, D1, Postgres, MySQL and MariaDB, drafts, history, scheduling and background jobs, media with image variants, the built-in sign-in with passkeys, a typed content API with OpenAPI, server-rendered page metadata and JSON-LD, localized collections, reusable content (shared blocks, patterns, entry templates), several sites from one deployment (by host, with per-site content, media, search, sitemaps, tokens and roles), public forms (the form block, private uploads, spam protection with Turnstile, submissions with export and erasure), editorial collaboration (edit locks, presence, comments, notifications over WebSocket with a polling fallback, email through SMTP, Resend or Postmark), health endpoints, structured logs and security headers.
