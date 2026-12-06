# @nuxt-atelier/admin

## 0.4.1

### Patch Changes

- 1b583fe: Crystal Neuo 4.8. While a collection list loads, screen readers now hear "Loading…" (in the admin's language) instead of nothing.
- 5c24c9a: Scheduled backups. With `backups: { every: 24, keep: 7 }`, a background job writes a gzipped export of the database (as `atelier export` does) to the media storage under `atelier-backups/`, and keeps the newest seven; `backups.exclude` leaves out groups like `logs`, `jobs` or `users`, as `atelier export --exclude` now does. Administrators can start a backup, list backups and download one through `/api/_atelier/backups`, then restore it with `atelier import`. Storage drivers gain an optional `list(prefix)`; the local, S3 and Vercel Blob drivers implement it. The backup docs now list everything an export holds: every table but sessions and rate-limit counters.
- Updated dependencies [f5bc4d2]
- Updated dependencies [2457083]
- Updated dependencies [7fbdcd4]
- Updated dependencies [5c24c9a]
  - nuxt-atelier@0.4.0

## 0.4.0

### Minor Changes

- 71250be: The Ctrl+K / ⌘K search is a command palette too: "New …" for each collection you may add to, and the account menu's actions (Appearance, Show me around, Passkeys, Sign out). Opened empty, it lists the admin's pages and these actions.
- 0d9a8ee: More of the admin is configurable. In app config, `atelierAdmin.inspector` picks and orders the sections of the entry inspector (status, schedule, seo, comments, history). On a collection, `admin.sort` sets its list's default order until a person picks their own. On the dashboard, **Customize** lets each person hide widgets for themselves; the choice is remembered in their browser.
- ac60943: App config picks the dashboard's widgets and their order (`atelierAdmin.dashboard: ['activity', 'drafts', 'scheduled', 'shortcuts']`) and which navigation groups come first (`atelierAdmin.navigation.groups`).
- 9928ea1: The admin is denser and works better on phones. The entry inspector puts each label beside its control, with smaller controls. The edit header's buttons are smaller, and Save's shortcut moved into its tooltip; on phones the visual editor's link shows only its icon, so the header fits on one row. The tables for users, roles, form submissions and failed jobs become cards on phones. The media library has a single row of filters with a search icon and the same rows-per-page pager as the tables. Form submissions show relative dates, the search engines page shows robots.txt beside its settings, and role editing lays out capabilities and field access in a grid.
- 53776ef: Draft previews. An entry that has a URL now has a **Preview** button, which shows the last saved draft over the admin, as the page will look. You can switch between desktop, tablet and phone widths, reload it, or open it in a new tab. The arrow next to **Preview** opens the new tab directly. From the preview you can also make a shareable preview link that expires after 1, 7 or 30 days, and the link is copied for you. The entry tour has a new step pointing to Preview.
- e02207e: The entry editor is laid out like a design tool's inspector: the form on the left, and on the right a sticky details panel with collapsible Status, Schedule, Search and sharing, Comments and History sections (below the form on narrow screens). Save, Publish and the visual editor stay in the page header, which sticks while you scroll; Save has a Ctrl/⌘+S shortcut. Unpublish, Save as template and Delete move to a ⋯ menu. Each person can hide the details panel; `appearance.inspector` in app config sets the default. On phones, forms with wide fields or blocks no longer overflow the screen.
- a11249c: A collection with a media field can be shown as cards, each entry's image above its title, status and last change; the choice is remembered per collection with the viewer's columns and sort.
- bb60847: Collection lists: on narrow screens each entry is a card (title first, the other columns as labelled lines), the search sits in the toolbar with an icon instead of a separate label, and each viewer's columns and sort are remembered per collection in their browser. Dates in lists and on the dashboard read relative ("3 hours ago", the full date on hover), repeated activity shows once with a count, and the sidebar's account menu is a quiet row with the person's initial and email.
- 5a54e17: The admin's pager (crystal-neuo's Pagination) has First, Previous, Next and Last buttons along with the page numbers, all labelled in the admin's language. The schema endpoint now sends `maxPageSize`, so the rows-per-page choices stop at the server's limit and a remembered size above it is lowered. The dashboard's **Customize** dialog no longer offers recent activity to people who can't see it. Toolbars use crystal-neuo's `cn-field-row`, so a button lines up with labelled fields again. crystal-neuo is now 4.7.0.
- d58d196: Every table pages the same way: "1–25 of 140", rows per page (10, 25, 50, 100; remembered per collection) and the pages, in collection lists, form submissions, users and roles. A **?** button in the top bar plays the current page's tour at any time, or a general one on pages without their own.
- df061fb: Guided tours (driver.js) of the dashboard, a collection's list and the entry editor, in the admin's look and languages. Each starts by itself on a person's first visit to that page, and "Show me around" in the account menu plays it again. App config `atelierAdmin.tours: { auto: false }` keeps them to the menu; `tours: false` turns them off.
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

### Patch Changes

- 59c9a16: The pointer now matches what a press does:
  - a hand on everything that acts, checkboxes and radio options included;
  - not-allowed on disabled controls;
  - progress on a busy button;
  - grab, then grabbing, on what can be dragged.
  
  In the media library, a drop that would do nothing (a folder onto itself, a folder inside it or the folder it's in, or files onto the folder they're in) shows the "no drop" cursor and isn't outlined.
- 53776ef: The admin's text uses its own typeface again in production builds. In a minified stylesheet, crystal-neuo's `body`, `html` and `:root` rules weren't moved into the admin's shadow root. The admin's text then fell back to the browser's default typeface, usually a serif.
- d11d976: While the AI assistant answers in the command palette, the dialog is titled "Assistant" instead of "Search".
- 4e61678: The admin and the editor use crystal-neuo 4.5.0 from npm (`@crystal-neuo/vue`, `@crystal-neuo/css`, `@crystal-neuo/tokens`) instead of a copy inside the package. Controls are a little tighter (30/36/44px), and labels are optically centred.
- Updated dependencies [0d9a8ee]
- Updated dependencies [5a54e17]
- Updated dependencies [d06957c]
- Updated dependencies [eca8838]
- Updated dependencies [090c011]
- Updated dependencies [4b566c0]
- Updated dependencies [8c18ec5]
- Updated dependencies [16f6d88]
  - nuxt-atelier@0.3.0

## 0.3.0

### Minor Changes

- 5e6abb2: Your own admin pages and the overrides in `app/atelier-admin/` can use their own `<style>`, scoped or not. Vue adds a component's styles to the document's `<head>`, which the admin's shadow root doesn't see, so they didn't apply. The admin now adopts them, and they still never reach your site. Custom pages can also use the admin's page frame as `<AtelierAdminPage>` (title, icon, description, breadcrumb, actions), without importing from the admin's internals.

## 0.2.1

### Patch Changes

- 02e77ed: The admin stays mounted while you move around it. Its route had no page key, so `<NuxtPage>` mounted it again on every navigation: everything was fetched again, and an app with a page transition showed a blank screen in between. The route now keeps one key and skips the app's page and layout transitions. Signing in and out now empties the admin's cached data in place, so views already on screen fetch it again.
- Updated dependencies [0fa9b69]
  - nuxt-atelier@0.2.2

## 0.2.0

### Minor Changes

- 1297888: Passkeys in the account menu: with `auth.passkeys`, signed-in users add a passkey on their device, see their passkeys (with when each was last used) and remove one. Until now the admin could only sign in with a passkey, and adding one meant calling the API.

### Patch Changes

- 1297888: crystal-neuo 4.3.0: inputs take content at their start and end (an icon, a reveal button), and `.cn-field-row` lines up labelled and unlabelled controls in a row of your own admin pages.
- Updated dependencies [22f8f5f]
- Updated dependencies [ffb4d09]
  - nuxt-atelier@0.2.1

## 0.1.2

### Patch Changes

- f23f2a1: The admin page has a single root element, so Nuxt 4.7 no longer warns (`NUXT_E4004`) on every admin load in development.
- 4a54142: In a row with labelled fields, a button or other control without a label now lines up with the fields' inputs, not with the middle of label and input: the Schedule section's button, the comment form's mention row, and any such row.
- Updated dependencies [2c1695b]
- Updated dependencies [113eee9]
- Updated dependencies [1e75d87]
- Updated dependencies [c1c08f7]
- Updated dependencies [dd93c0d]
- Updated dependencies [dee31ad]
  - nuxt-atelier@0.2.0

## 0.1.1

### Patch Changes

- a833ed5: Blocks fields are edited as cards in the entry form (each block's fields, its nested areas, move, remove, and **Add block** with the blocks the list accepts), no longer as JSON. An entry's page is headed by its title, and the dashboard's recent activity says what happened and who did it ("Post published · by Ada") instead of showing event names.
- b8361be: Media fields show their image again (they asked for a width the server doesn't make) and wrap in narrow columns such as the visual editor's panel. Table action buttons line up, and the collapsed sidebar shows the user's initial instead of a cut-off name.
- Updated dependencies [9bb03ca]
- Updated dependencies [6e21e3a]
  - nuxt-atelier@0.1.1

## 0.1.0

### Minor Changes

- 18200bf: First release of the admin: a client-only route in a shadow root, built on crystal-neuo, with first-run setup, sign-in (passkeys and OAuth providers), collection lists with bulk actions, generated edit forms for every field type, users and roles, a dashboard, unsaved-change recovery, edit locks with takeover, presence, comments and notifications, shared block usage, entry templates and form submissions, a site switcher and per-site roles, branding and appearance per viewer, overrides by name and custom pages, on headless composables. The layer installs it with an admin home to make your own.

### Patch Changes

- Updated dependencies [7b09c1d]
  - nuxt-atelier@0.1.0
