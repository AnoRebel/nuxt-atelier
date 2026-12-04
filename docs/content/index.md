---
seo:
  title: Nuxt Atelier
  description: A visual CMS for Nuxt that you add to an existing app as a module.
---

::u-page-hero
---
orientation: vertical
---
#headline
:::u-badge{color="warning" variant="subtle" icon="i-lucide-construction"}
Early development: APIs may change until 1.0
:::

#title
A visual CMS for your Nuxt app

#description
Add it as a module: a typed content schema, a block-based visual editor and an admin dashboard, with your pages, layouts and `app.vue` left alone.

#links
:::u-button
---
to: /getting-started/introduction
size: xl
trailing-icon: i-lucide-arrow-right
---
Get started
:::

:::u-button
---
to: https://nuxt-atelier-demo.anorebel.net
target: _blank
size: xl
color: neutral
variant: outline
icon: i-lucide-play
---
Live demo
:::

:::u-button
---
to: https://github.com/AnoRebel/nuxt-atelier
target: _blank
size: xl
color: neutral
variant: subtle
icon: i-simple-icons-github
---
GitHub
:::
::

::u-page-section
---
title: Edit on the page, or in the admin
description: Select a block on the page itself and change it there, or work through forms, lists and the media library in an admin that follows your theme, light or dark, on any screen.
---
![The visual editor: the page in the middle, its blocks listed on the left, the selected gallery's fields on the right](/media/visual-editor.webp)

![The admin's dashboard: drafts, what's scheduled, recent activity and failed jobs](/media/admin-dashboard.webp)
::

::u-page-section
---
title: Everything a content site needs, in your app
---
#features
:::u-page-feature
---
icon: i-lucide-braces
title: Content in code
description: Collections and singletons defined in TypeScript, with typed queries, migrations for SQLite, Postgres, MySQL, MariaDB and Cloudflare D1, and data that never changes shape behind your back.
to: /reference/content-schema
---
:::

:::u-page-feature
---
icon: i-lucide-blocks
title: Your components are the blocks
description: Any Vue component becomes a block. Pages are built from them, nested in areas, rendered with your own styles and UI library.
to: /reference/blocks
---
:::

:::u-page-feature
---
icon: i-lucide-send
title: Drafts, publishing, history
description: Work on drafts the site doesn't see, publish now or on a schedule, share preview links, compare versions block by block and restore any of them.
to: /guides/drafts-and-publishing
---
:::

:::u-page-feature
---
icon: i-lucide-route
title: Pages at their URLs
description: Entries get URL patterns, per locale too, nested under their parents. Renames redirect on their own, and your own pages always come first.
to: /reference/routing
---
:::

:::u-page-feature
---
icon: i-lucide-image
title: Media library
description: A file manager with folders, drag and drop and right-click menus; uploads checked by their content, streamed to disk, S3, R2 or Vercel Blob, with focal points, tags, private files and a record of where each one is used.
to: /reference/media
---
:::

:::u-page-feature
---
icon: i-lucide-plug
title: Built to extend
description: A REST API with roles, API tokens and OpenAPI; lifecycle hooks, signed webhooks, background jobs on any host, and plugins as layers or modules.
to: /reference/content-api
---
:::

:::u-page-feature
---
icon: i-lucide-languages
title: In every language
description: Entries translated field by field, with fields shared across languages, fallbacks, localized URLs, and the admin itself in your editors' language.
to: /guides/translating
---
:::

:::u-page-feature
---
icon: i-lucide-users
title: Working together
description: See who's editing, take over a locked entry, discuss it in comments with mentions, and get notified, all as it happens.
to: /guides/working-together
---
:::

:::u-page-feature
---
icon: i-lucide-copy
title: Reuse, don't repeat
description: Shared blocks edited once and shown everywhere, patterns to insert, and templates to start new entries from.
to: /guides/reusing-content
---
:::

:::u-page-feature
---
icon: i-lucide-layout-dashboard
title: An admin editors like
description: Responsive down to phones, light or dark, with a command palette, guided tours, and drafts previewed at any width or shared with a link.
to: /guides/the-admin
---
:::

:::u-page-feature
---
icon: i-lucide-file-input
title: Forms and search
description: Forms built from blocks with spam checks and stored submissions, and full-text search across your content.
to: /guides/building-forms
---
:::

:::u-page-feature
---
icon: i-lucide-sparkles
title: AI and multi-site
description: Suggested titles, descriptions and alt text from the model you choose, and several sites run from one installation.
to: /reference/ai-assist
---
:::
::
